/**
 * Люди й ролі для сценаріїв прав (ADR-0126): запити до адрес команди, тимчасова роль для «Колеги» й
 * прибирання за собою. Сценарії лежать у `conformance-roles`, `-access`, `-invitations` і `-people`.
 */
import { apiErrorSchema } from "@/lib/api"
import type { Endpoint } from "@/lib/endpoints"
import { ROLE_ENDPOINTS, roleSchema, type Role, type Roles } from "@/lib/roles"
import { SECURITY_ENDPOINTS, userAccessSchema } from "@/lib/security-policy"

import type { ConformanceDriver } from "./conformance-driver"
import {
  expectRule,
  expectSaved,
  expectStatus,
  type Reply,
  type SendOptions,
} from "./conformance-http"
import {
  uniqueMark,
  type ConformanceSession,
  type SignedIn,
} from "./conformance-scenario"
import {
  CONFORMANCE_ROLE_NAMES,
  type ConformanceCompanyKey,
  type ConformancePersonKey,
  type ConformanceRoleKey,
} from "./conformance-seed"

/** Адреси ролей: без них сценарій не знайде засіяної ролі й не створить своєї. */
export const ROLE_ADDRESSES: readonly Endpoint[] = Object.values(ROLE_ENDPOINTS)

/** Від кого й де запит: типово — власник у «Північ»; `actor` — людина поза засівом чи інший її вхід. */
export interface TeamCall extends SendOptions {
  readonly person?: ConformancePersonKey
  readonly company?: ConformanceCompanyKey
  readonly actor?: SignedIn
}

const actorOf = (
  session: ConformanceSession,
  { actor, person = "owner" }: TeamCall,
): Promise<SignedIn> => (actor ? Promise.resolve(actor) : session.as(person))

/** Запит як є: 403 `reauth_required` — теж відповідь, яку бачить сценарій. */
export async function askTeam(
  session: ConformanceSession,
  endpoint: Endpoint,
  call: TeamCall = {},
): Promise<Reply> {
  const { client, companyId } = await actorOf(session, call)
  const { company = "north", params, query, body, headers } = call
  return client.send(endpoint, {
    params,
    query,
    body,
    headers,
    companyId: call.companyId ?? companyId(company),
  })
}

const isReauthAsked = ({ status, body }: Reply): boolean =>
  status === 403 &&
  apiErrorSchema.safeParse(body).data?.code === "reauth_required"

/** Запит, перед яким сервер може попросити пароль ще раз (ADR-0010): підтверджуємо й повторюємо. */
export async function changeTeam(
  session: ConformanceSession,
  endpoint: Endpoint,
  call: TeamCall = {},
): Promise<Reply> {
  const reply = await askTeam(session, endpoint, call)
  if (!isReauthAsked(reply)) return reply
  const { confirm } = await actorOf(session, call)
  await confirm()
  return askTeam(session, endpoint, call)
}

/**
 * Чи просить сервер пароль у новій сесії, доводить `admin.reauth`. Проект його пропустив (наприклад, щойно зроблений вхід
 * сервер вважає підтвердженням) — сценарії, що на це спираються, теж не йдуть.
 */
export const missingReauth = ({ skip }: ConformanceDriver) =>
  skip?.["admin.reauth"]
    ? "чи просить сервер пароль у новій сесії, не доведено: `admin.reauth` у `skip`"
    : undefined

/** Прибрати за собою й після вади: збій прибирання не затуляє її, а йде рядком у підсумок. */
export async function withCleanup(
  session: ConformanceSession,
  run: () => Promise<void> | void,
  cleanup: () => Promise<void>,
): Promise<void> {
  try {
    await run()
  } catch (error) {
    await cleanup().catch((reason: unknown) => {
      const text = reason instanceof Error ? reason.message : String(reason)
      session.notes.add(
        `Після вади не вдалося повернути засів, засійте дані ще раз: ${text}`,
      )
    })
    throw error
  }
  await cleanup()
}

/* ----------------------------------- Ролі ----------------------------------- */

/** Право на перегляд ресурсів драйвера: його мають і «Керівник», і «Глядач». */
export const readRights = ({ driver }: ConformanceSession): string[] =>
  driver.resources.map(({ resource }) => `${resource}:read`)

/** Ролі й каталог прав компанії: форму відповіді вже звірено зі схемою адреси. */
export async function rolesOf(
  session: ConformanceSession,
  call?: TeamCall,
): Promise<Roles & { readonly reply: Reply }> {
  const reply = await askTeam(session, ROLE_ENDPOINTS.list, call)
  expectStatus(reply, 200)
  return { ...(reply.body as Roles), reply }
}

/** Роль за `id` серед ролей «Північ»; немає — `undefined`. */
export async function roleById(session: ConformanceSession, id: string) {
  const { roles, reply } = await rolesOf(session)
  return { reply, role: roles.find((item) => item.id === id) }
}

/** Роль із засіву: `id` дає сервер, тож шукаємо за назвою. */
export async function seededRole(
  session: ConformanceSession,
  key: ConformanceRoleKey,
  call?: TeamCall,
): Promise<Role> {
  const { roles, reply } = await rolesOf(session, call)
  const name = CONFORMANCE_ROLE_NAMES[key]
  const role = roles.find((item) => item.name === name)
  expectRule(reply, role !== undefined, `роль «${name}» із conformance-seed`)
  return role as Role
}

export async function createdRole(
  session: ConformanceSession,
  permissions: readonly string[],
  call?: TeamCall,
): Promise<Role> {
  const reply = await changeTeam(session, ROLE_ENDPOINTS.create, {
    ...call,
    body: { name: uniqueMark(), permissions },
  })
  expectSaved(reply)
  return roleSchema.parse(reply.body)
}

export async function removeRole(
  session: ConformanceSession,
  { id }: Role,
  call?: TeamCall,
): Promise<void> {
  expectStatus(
    await changeTeam(session, ROLE_ENDPOINTS.remove, {
      ...call,
      params: { id },
    }),
    204,
  )
}

/**
 * Спроба створити роль, яку сервер має відхилити. Прийняту з вади прибираємо: дубль назви засіяної ролі збив би
 * і наступний запуск, уже на виправленому сервері.
 */
export async function triedRole(
  session: ConformanceSession,
  body: { readonly name: string; readonly permissions: readonly string[] },
  call?: TeamCall,
): Promise<Reply> {
  const reply = await askTeam(session, ROLE_ENDPOINTS.create, { ...call, body })
  const created = roleSchema.safeParse(reply.body)
  if (reply.status < 400 && created.success)
    await removeRole(session, created.data).catch(() => {
      session.notes.add(
        `Роль «${body.name}», яку сервер мав відхилити, лишилась у засіві: видаліть її`,
      )
    })
  return reply
}

export const setRoles = (
  session: ConformanceSession,
  userId: string,
  roles: readonly string[],
  call?: TeamCall,
): Promise<Reply> =>
  changeTeam(session, ROLE_ENDPOINTS.setUserRoles, {
    ...call,
    params: { id: userId },
    body: { roles },
  })

export const personId = async (
  session: ConformanceSession,
  key: ConformancePersonKey,
): Promise<string> => (await session.as(key)).me.id

/** Тимчасова роль на час перевірки: створити, виконати, видалити. */
export async function withRole(
  session: ConformanceSession,
  permissions: readonly string[],
  run: (role: Role) => Promise<void>,
): Promise<void> {
  const role = await createdRole(session, permissions)
  await withCleanup(
    session,
    () => run(role),
    () => removeRole(session, role),
  )
}

/** «Колега» з тимчасовою роллю; наприкінці знову без прав, а ролі немає. */
export async function withColleague(
  session: ConformanceSession,
  permissions: readonly string[],
  run: (role: Role) => Promise<void>,
): Promise<void> {
  const id = await personId(session, "colleague")
  const empty = await seededRole(session, "empty")
  await withRole(session, permissions, (role) =>
    withCleanup(
      session,
      async () => {
        expectStatus(await setRoles(session, id, [role.id]), 204)
        await run(role)
      },
      async () => {
        expectStatus(await setRoles(session, id, [empty.id]), 204)
      },
    ),
  )
}

/* ---------------------------------- Доступ ---------------------------------- */

/** Стан доступу людини очима того, хто питає. */
export async function accessOf(
  session: ConformanceSession,
  id: string,
  call?: TeamCall,
) {
  const reply = await askTeam(session, SECURITY_ENDPOINTS.userAccess, {
    ...call,
    params: { id },
  })
  expectStatus(reply, 200)
  return { reply, access: userAccessSchema.parse(reply.body) }
}

/**
 * Людина із засіву знову входить: розблокувати, якщо сценарій (чи вада сервера) лишив її заблокованою. Її
 * сесії могли закінчитись, тож наступний сценарій увійде заново.
 */
export async function restoreAccess(
  session: ConformanceSession,
  key: ConformancePersonKey,
  id: string,
  call?: TeamCall,
): Promise<void> {
  session.forget(key)
  const { access } = await accessOf(session, id, call)
  if (access.status !== "blocked") return
  const reply = await changeTeam(session, SECURITY_ENDPOINTS.unblockUser, {
    ...call,
    params: { id },
  })
  expectStatus(reply, 204)
}
