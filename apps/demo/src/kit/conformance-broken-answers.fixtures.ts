import { COMPANY_HEADER } from "@/registry/lib/api"
import { CONFORMANCE_PEOPLE } from "@/registry/tools/conformance/conformance-seed"

import {
  instead,
  json,
  refusal,
  withBody,
  withCompany,
  type Breakage,
  type Flaw,
  type Sent,
} from "./conformance-broken.fixtures"

/** Адреси й підмінені відповіді для вад у ролях, правах, людях і запрошеннях. */

/** `PATCH /roles/r1` чи `GET /me`: `*` — будь-який один сегмент. */
export const at = (address: string) => {
  const [method, path = ""] = address.split(" ")
  const pattern = new RegExp(`^${path.replaceAll("*", "[^/]+")}$`)
  return (sent: Sent) => sent.method === method && pattern.test(sent.path)
}

/** Відмову з цим статусом на адресі сервер замінив іншою відповіддю. */
export const swap = (
  address: string,
  status: number,
  reply: () => Response,
  when: (sent: Sent) => boolean = () => true,
): Breakage => {
  const isHere = at(address)
  return instead(
    (sent, response) =>
      response.status === status && isHere(sent) && when(sent),
    reply,
  )
}

export const edit = (
  address: string,
  change: (body: Record<string, unknown>) => Record<string, unknown>,
  when: (sent: Sent) => boolean = () => true,
): Breakage => {
  const isHere = at(address)
  return withBody(
    (sent, response) => response.ok && isHere(sent) && when(sent),
    change,
  )
}

/** Запит до адреси йде від імені іншої компанії. */
export const inCompany = (
  address: string,
  from: string,
  to: string,
): Breakage => {
  const isHere = at(address)
  const change = withCompany(from, to)
  return (sent, next) => (isHere(sent) ? change(sent, next) : next())
}

/** Код біля поля інший: правило сервер має, а застосунок покаже людині не ту причину. */
export const recode = (
  address: string,
  field: string,
  code: string,
  when: (sent: Sent) => boolean = () => true,
): Breakage => {
  const isHere = at(address)
  return withBody(
    (sent, { status }) => status === 422 && isHere(sent) && when(sent),
    ({ fieldErrors, ...body }) => {
      const errors = { ...(fieldErrors as Row) }
      if (field in errors) errors[field] = code
      return { ...body, fieldErrors: errors }
    },
  )
}

/** Сервер поля не перевіряє: хибне значення прийнято, ніби його виправили на `fix`. */
export const accepting = (
  address: string,
  field: string,
  fix: Row | ((body: Row) => Row),
  when: (sent: Sent) => boolean = () => true,
): Breakage => {
  const isHere = at(address)
  return async (sent, next) => {
    const response = await next()
    if (response.status !== 422 || !isHere(sent) || !when(sent)) return response
    const { fieldErrors } = (await response.clone().json()) as {
      fieldErrors?: Row
    }
    if (!fieldErrors || !(field in fieldErrors)) return response
    const fixed = typeof fix === "function" ? fix(sent.body) : fix
    return next({ body: { ...sent.body, ...fixed } })
  }
}

/** Посилання на запис іншої компанії сервер прийняв: у новому записі, а потім у зміні. */
export function anyLink(resource: string, field: string): Flaw[] {
  const accepted = (address: string, value: null | undefined): Flaw => [
    accepting(address, field, { [field]: value }),
    `"${field}": "invalid"`,
    resource,
  ]
  return [
    accepted(`POST /${resource}`, null),
    accepted(`PATCH /${resource}/*`, undefined),
  ]
}

/** Замість відмови з цим статусом — остання вдала відповідь на такій самій адресі: дію виконано ще раз. */
export const repeating = (
  address: string,
  ...refused: readonly number[]
): Breakage => {
  const isHere = at(address)
  let last: { text: string; status: number } | undefined
  return async (sent, next) => {
    const response = await next()
    if (!isHere(sent)) return response
    if (response.ok) {
      last = { text: await response.clone().text(), status: response.status }
      return response
    }
    return last && refused.includes(response.status)
      ? new Response(last.text, { status: last.status })
      : response
  }
}

/** Замість відмови — остання вдала відповідь з адреси `source`: тіло правильне, а правила сервер не має. */
export const answering = (
  address: string,
  source: string,
  refused: readonly number[] = [403],
): Breakage => {
  const isHere = at(address)
  const isSource = at(source)
  let last = ""
  return async (sent, next) => {
    const response = await next()
    if (isSource(sent) && response.ok) last = await response.clone().text()
    return isHere(sent) && refused.includes(response.status)
      ? new Response(last)
      : response
  }
}

/** Сервер питає ширше право замість свого: хто має `held`, той має й `implied`. */
export const implying =
  (held: string, implied: string): Breakage =>
  (sent, next) => {
    const { permissions } = sent.body
    const isWider =
      at("POST /roles")(sent) &&
      Array.isArray(permissions) &&
      permissions.includes(held) &&
      !permissions.includes(implied)
    return isWider
      ? next({
          body: {
            ...sent.body,
            permissions: [...(permissions as string[]), implied],
          },
        })
      : next()
  }

export type Row = Record<string, unknown>
export const rows = (value: unknown) => value as Row[]
export const texts = (value: unknown) => value as string[]

/** Задача каже, що вдалося все: невдачі зникли. */
export const allSucceeded = (job: Row): Row => ({
  ...job,
  succeeded: job.processed,
  failed: 0,
  failures: [],
})

export const failedAs =
  (from: string, to: string) =>
  (job: Row): Row => ({
    ...job,
    failures: rows(job.failures).map((group) =>
      group.code === from ? { ...group, code: to } : group,
    ),
  })

export const done = () => new Response(null, { status: 204 })
export const role = (status: number) => () =>
  json(
    { id: "r1", name: "Роль", system: false, permissions: [], usersCount: 0 },
    status,
  )
export const invitation = (status: number) => () =>
  json(
    {
      id: "i1",
      email: "new@erp-ui.example",
      roles: [],
      invitedBy: "Перевірка",
      createdAt: "2026-12-24T10:00:00.000Z",
      lastSentAt: "2026-12-24T10:00:00.000Z",
      expiresAt: "2026-12-31T10:00:00.000Z",
      status: "pending",
    },
    status,
  )
export const profile = () =>
  json({
    id: "colleague",
    name: "Перевірка Колега",
    email: CONFORMANCE_PEOPLE.colleague.email,
    roles: [],
    permissions: [],
    companies: [],
    companyId: null,
    factors: [],
  })
export const forbidden = () => refusal(403, "forbidden")
export const reauth = () => refusal(403, "reauth_required")
export const signedIn = () => json({ status: "authenticated" })
export const person = () =>
  json({
    id: "stranger",
    version: 1,
    name: "Перевірка Сторонній",
    email: CONFORMANCE_PEOPLE.stranger.email,
    position: "",
    status: "active",
    roles: [],
    twoFactor: false,
    lastSignInAt: null,
  })
export const note = () =>
  json({ id: "n1", version: 2, title: "Запис", amount: 0, comment: null })

export const noNotes = () => json({ data: [], total: 0 })

export const north = ({ headers }: Sent) =>
  headers.get(COMPANY_HEADER) === "north"
