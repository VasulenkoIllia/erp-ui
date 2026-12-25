/**
 * Прийняття запрошення (ADR-0014, ADR-0035, ADR-0040): кого й з якими правами впускає посилання з листа, коли
 * воно перестає діяти й чому ним не перехопити чужий обліковий запис.
 */
import { AUTH_ENDPOINTS, loginResultSchema, meSchema } from "@/lib/auth-core"
import type { Endpoint } from "@/lib/endpoints"
import { invitationSchema } from "@/lib/invitations"
import { INVITE_CHECK_ENDPOINTS } from "@/lib/invite-check"
import { ROLE_ENDPOINTS } from "@/lib/roles"
import { SECURITY_ENDPOINTS } from "@/lib/security-policy"

import type { ConformanceDriver } from "./conformance-driver"
import {
  ConformanceFailure,
  ConformanceSkip,
  expectError,
  expectFieldError,
  expectRule,
  expectSaved,
  expectStatus,
  replyText,
  type ConformanceClient,
  type Reply,
} from "./conformance-http"
import {
  invitationsOf,
  invite,
  invited,
  INVITING,
  newAddress,
  revokeAll,
  withInvitation,
} from "./conformance-invitations"
import {
  uniqueMark,
  type ConformanceSession,
  type Scenario,
  type SignedIn,
} from "./conformance-scenario"
import { CONFORMANCE_PEOPLE } from "./conformance-seed"
import {
  changeTeam,
  personId,
  readRights,
  restoreAccess,
  ROLE_ADDRESSES,
  seededRole,
  setRoles,
  withCleanup,
  withRole,
} from "./conformance-team"

/** Відкрити посилання з листа: ще й адреси екрана запрошення. */
const OPENING: readonly Endpoint[] = [
  ...INVITING,
  INVITE_CHECK_ENDPOINTS.check,
  AUTH_ENDPOINTS.inviteAccept,
]
/** Прийняти запрошення з тимчасовою роллю. */
export const ACCEPTING: readonly Endpoint[] = [...OPENING, ...ROLE_ADDRESSES]

/** Без скриньки тестової пошти токена не взяти: його знає лише лист (ADR-0014). */
export const missingMail = ({ inviteToken }: ConformanceDriver) =>
  inviteToken
    ? undefined
    : "драйвер не вміє взяти токен із листа (`inviteToken`)"

const check = (client: ConformanceClient, token: string) =>
  client.send(INVITE_CHECK_ENDPOINTS.check, { body: { token } })

/** Лист іде чергою: у скриньці його може ще не бути або лежить попередній, уже відкликаний. */
const MAIL_WAIT_MS = 10_000
const MAIL_POLL_MS = 500

/** Токен із листа, який уже діє. */
async function tokenFor(
  session: ConformanceSession,
  email: string,
): Promise<string> {
  const { inviteToken } = session.driver
  if (!inviteToken) throw new ConformanceSkip(missingMail(session.driver) ?? "")
  const deadline = Date.now() + MAIL_WAIT_MS
  for (;;) {
    let problem: unknown
    try {
      const token = await inviteToken(email)
      const seen = await check(session.guest(), token)
      if (seen.status < 400) return token
      problem = new ConformanceFailure(
        `Лист із запрошенням на ${email}: очікували чинний токен, ${seen.address} відповів ${replyText(seen)}`,
      )
    } catch (error) {
      problem = error
    }
    if (Date.now() >= deadline) throw problem
    await new Promise((resolve) => setTimeout(resolve, MAIL_POLL_MS))
  }
}

const accept = (
  session: ConformanceSession,
  client: ConformanceClient,
  token: string,
  name = "Перевірка Новенький",
) =>
  client.send(AUTH_ENDPOINTS.inviteAccept, {
    body: { token, name, password: session.driver.password },
  })

/** Посилання більше не діє — і на екрані запрошення, і під час прийняття. */
async function expectExpired(
  session: ConformanceSession,
  token: string,
): Promise<void> {
  const guest = session.guest()
  expectError(await check(guest, token), "token_expired")
  expectError(await accept(session, guest, token), "token_expired")
}

/** Нова людина «Північ» із цими ролями: запрошена, прийняла листа й увійшла. */
export async function acceptedPerson(
  session: ConformanceSession,
  roles: readonly string[],
): Promise<SignedIn> {
  const email = newAddress()
  await invited(session, email, roles)
  const browser = session.guest()
  const reply = await accept(session, browser, await tokenFor(session, email))
  expectSaved(reply)
  expectRule(
    reply,
    loginResultSchema.parse(reply.body).status === "authenticated",
    "вхід одразу після прийняття (`status: authenticated`)",
  )
  return session.profileOf(browser)
}

/** Токен знає лише лист: хто бачить список запрошень, той прийняв би чуже, із сильнішими ролями (ADR-0035). */
function expectNoToken(reply: Reply, token: string): void {
  if (JSON.stringify(reply.body).includes(token))
    throw new ConformanceFailure(
      `${reply.address}: у відповіді токен запрошення, а знати його має лише лист`,
    )
}

/** Прийнята людина працює лише в цій компанії й має рівно те, що дає роль запрошення: перегляд. */
async function expectInvitedAs(
  { client, companyId }: SignedIn,
  rights: readonly string[],
): Promise<void> {
  const reply = await client.send(AUTH_ENDPOINTS.me, {
    companyId: companyId("north"),
  })
  expectStatus(reply, 200)
  const { permissions, companies } = meSchema.parse(reply.body)
  expectRule(reply, companies.length === 1, "одну компанію — ту, що запросила")
  expectRule(
    reply,
    rights.every((right) => permissions.includes(right)) &&
      permissions.every((permission) => permission.endsWith(":read")),
    `лише права ролі запрошення: ${rights.join(", ")}`,
  )
}

/** Чим той, хто запросив, втрачає право на своє запрошення, і як це повернути. */
interface InviterLoss {
  readonly lose: () => Promise<Reply>
  readonly restore: () => Promise<void>
}

/** Запрошення від «Керівника» діє, а після втрати — ні. Своє на кожну втрату: погашене сервер не оживляє. */
async function expectLostWith(
  session: ConformanceSession,
  role: string,
  { lose, restore }: InviterLoss,
): Promise<void> {
  const email = newAddress()
  const call = { person: "manager" } as const
  const mail = { email, roles: [role], call }
  await withInvitation(session, mail, async () => {
    const token = await tokenFor(session, email)
    await withCleanup(
      session,
      async () => {
        const lost = await lose()
        expectRule(lost, lost.status < 300, "успіх зміни")
        await expectExpired(session, token)
      },
      restore,
    )
  })
}

export const JOINING_SCENARIOS = [
  {
    id: "invitations.accept",
    title:
      "за посиланням нова людина входить у компанію з ролями запрошення; вдруге й після відкликання воно не діє (410)",
    norm: "RIGHTS-7.5",
    needs: ACCEPTING,
    missing: missingMail,
    async run(session) {
      const empty = await seededRole(session, "empty")
      const rights = readRights(session)
      await withRole(session, rights, async ({ id: role }) => {
        const email = newAddress()
        const sent = await invite(session, email, [role])
        expectSaved(sent)
        const { id } = invitationSchema.parse(sent.body)
        const token = await tokenFor(session, email)
        expectNoToken(sent, token)
        expectNoToken((await invitationsOf(session)).reply, token)
        const guest = session.guest()
        const seen = await check(guest, token)
        const { email: shown } = seen.body as { email?: unknown }
        expectRule(seen, shown === email, `email: ${email}`)
        expectFieldError(
          await accept(session, guest, token, ""),
          "name",
          "required",
        )
        expectSaved(await accept(session, guest, token))
        const person = await session.profileOf(guest)
        await withCleanup(
          session,
          async () => {
            await expectInvitedAs(person, rights)
            const { reply, invitations } = await invitationsOf(session)
            expectRule(
              reply,
              !invitations.some((item) => item.id === id),
              "список без прийнятого запрошення",
            )
            await expectExpired(session, token)
          },
          // Тимчасову роль не видалити, доки її хтось має.
          async () => {
            const { id: userId } = person.me
            expectStatus(await setRoles(session, userId, [empty.id]), 204)
          },
        )
      })
      const other = newAddress()
      await invited(session, other, [empty.id])
      const revoked = await tokenFor(session, other)
      await revokeAll(session, other)
      await expectExpired(session, revoked)
    },
  },
  {
    id: "invitations.account",
    title:
      "запрошення на чинний обліковий запис приймає лише його власник: ні гість, ні інша людина, з паролем чи без (409)",
    norm: "RIGHTS-7.7",
    needs: OPENING,
    missing: missingMail,
    async run(session) {
      const { email } = CONFORMANCE_PEOPLE.stranger
      const { id: role } = await seededRole(session, "empty")
      await withInvitation(session, { email, roles: [role] }, async () => {
        const token = await tokenFor(session, email)
        const { client: other } = await session.as("colleague")
        const expectRefused = (reply: Reply) => {
          if (reply.status < 400)
            session.notes.add(
              `Запрошення на ${email} прийняв не власник адреси: засійте дані ще раз`,
            )
          expectError(reply, "conflict")
        }
        for (const client of [session.guest(), other]) {
          expectRefused(await accept(session, client, token))
          // Так приймає запрошення той, хто вже ввійшов: переслане посилання нікому іншому прав не дає.
          const joined = await client.send(AUTH_ENDPOINTS.inviteAccept, {
            body: { token },
          })
          expectRefused(joined)
        }
      })
    },
  },
  {
    id: "invitations.inviter",
    title:
      "той, хто запросив, втратив права, заблокований чи роль стала сильнішою за нього — запрошення не діє (410)",
    norm: "RIGHTS-7.6",
    needs: [
      ...ACCEPTING,
      SECURITY_ENDPOINTS.userAccess,
      SECURITY_ENDPOINTS.blockUser,
      SECURITY_ENDPOINTS.unblockUser,
    ],
    missing: missingMail,
    async run(session) {
      const manager = await personId(session, "manager")
      const own = await seededRole(session, "manager")
      const viewer = await seededRole(session, "viewer")
      const { blockUser } = SECURITY_ENDPOINTS
      await withRole(session, readRights(session), async ({ id: role }) => {
        const strengthen = (permissions: readonly string[]) =>
          changeTeam(session, ROLE_ENDPOINTS.update, {
            params: { id: role },
            body: { permissions },
          })
        await expectLostWith(session, role, {
          lose: () => setRoles(session, manager, [viewer.id]),
          restore: async () => {
            expectStatus(await setRoles(session, manager, [own.id]), 204)
          },
        })
        await expectLostWith(session, role, {
          lose: () =>
            changeTeam(session, blockUser, {
              params: { id: manager },
              body: { reason: uniqueMark() },
            }),
          restore: () => restoreAccess(session, "manager", manager),
        })
        await expectLostWith(session, role, {
          lose: () => strengthen(["*"]),
          restore: async () => {
            expectSaved(await strengthen(readRights(session)))
          },
        })
      })
    },
  },
] as const satisfies readonly Scenario[]
