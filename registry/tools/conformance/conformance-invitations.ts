/**
 * Запрошення колег (ADR-0014, ADR-0032, ADR-0040): хто кого й з якими ролями кличе і що бачить інша компанія.
 * Що далі з посиланням із листа — у `conformance-joining`.
 */
import type { Endpoint } from "@/lib/endpoints"
import {
  INVITATION_ENDPOINTS,
  invitationSchema,
  type Invitation,
} from "@/lib/invitations"
import { ROLE_ENDPOINTS } from "@/lib/roles"

import {
  expectError,
  expectFieldError,
  expectRule,
  expectSaved,
  expectStatus,
  type Reply,
} from "./conformance-http"
import { type ConformanceSession, type Scenario } from "./conformance-scenario"
import { CONFORMANCE_COMPANIES, CONFORMANCE_PEOPLE } from "./conformance-seed"
import {
  askTeam,
  changeTeam,
  seededRole,
  withCleanup,
  type TeamCall,
} from "./conformance-team"

export const INVITING: readonly Endpoint[] = [
  ...Object.values(INVITATION_ENDPOINTS),
  ROLE_ENDPOINTS.list,
]
/** Адреса, якої на сервері ще немає. */
export const newAddress = () =>
  `conformance-${crypto.randomUUID()}@erp-ui.example`

export const invite = (
  session: ConformanceSession,
  email: string,
  roles: readonly string[],
  call?: TeamCall,
): Promise<Reply> =>
  changeTeam(session, INVITATION_ENDPOINTS.create, {
    ...call,
    body: { email, roles },
  })

export async function invited(
  session: ConformanceSession,
  email: string,
  roles: readonly string[],
  call?: TeamCall,
): Promise<Invitation> {
  const reply = await invite(session, email, roles, call)
  expectSaved(reply)
  return invitationSchema.parse(reply.body)
}

export async function invitationsOf(
  session: ConformanceSession,
  call?: TeamCall,
) {
  const reply = await askTeam(session, INVITATION_ENDPOINTS.list, call)
  expectStatus(reply, 200)
  return { reply, invitations: reply.body as Invitation[] }
}

/** Відкликати запрошення на адресу: свої наприкінці й ті, що лишив обірваний запуск. */
export async function revokeAll(
  session: ConformanceSession,
  email: string,
): Promise<void> {
  const { invitations } = await invitationsOf(session)
  for (const { id } of invitations.filter((item) => item.email === email))
    expectStatus(
      await changeTeam(session, INVITATION_ENDPOINTS.revoke, {
        params: { id },
      }),
      204,
    )
}

/** Запрошення на час перевірки: надіслати, виконати, відкликати. */
export async function withInvitation(
  session: ConformanceSession,
  { email, roles, call }: { email: string; roles: string[]; call?: TeamCall },
  run: (invitation: Invitation) => Promise<void>,
): Promise<void> {
  await revokeAll(session, email)
  const invitation = await invited(session, email, roles, call)
  await withCleanup(
    session,
    () => run(invitation),
    () => revokeAll(session, email),
  )
}

export const INVITATION_SCENARIOS = [
  {
    id: "invitations.validate",
    title: "хибна адреса, своя людина, повтор і невідома роль — 422 біля поля",
    norm: "RIGHTS-7.1",
    needs: INVITING,
    async run(session) {
      const { id: role } = await seededRole(session, "empty")
      const email = newAddress()
      const refused = async (
        address: string,
        roles: string[],
        [field, code]: [string, string],
      ) => {
        expectFieldError(await invite(session, address, roles), field, code)
      }
      await refused("", [role], ["email", "required"])
      await refused("conformance", [role], ["email", "invalid"])
      const { email: colleague } = CONFORMANCE_PEOPLE.colleague
      await refused(colleague, [role], ["email", "taken"])
      await refused(email, [], ["roles", "required"])
      await refused(email, ["conformance-unknown"], ["roles", "invalid"])
      await withInvitation(session, { email, roles: [role] }, async () => {
        await refused(email, [role], ["email", "invited"])
      })
    },
  },
  {
    id: "invitations.ceiling",
    title:
      "запрошення із сильнішою роллю слабший не надішле, не повторить і не відкличе (403)",
    norm: "RIGHTS-7.2",
    needs: INVITING,
    async run(session) {
      const manager = { person: "manager" } as const
      const { id: role } = await seededRole(session, "owner")
      expectError(
        await askTeam(session, INVITATION_ENDPOINTS.create, {
          ...manager,
          body: { email: newAddress(), roles: [role] },
        }),
        "forbidden",
      )
      const email = newAddress()
      await withInvitation(
        session,
        { email, roles: [role] },
        async ({ id }) => {
          const params = { id }
          for (const endpoint of [
            INVITATION_ENDPOINTS.resend,
            INVITATION_ENDPOINTS.revoke,
          ])
            expectError(
              await askTeam(session, endpoint, { ...manager, params }),
              "forbidden",
            )
        },
      )
    },
  },
  {
    id: "invitations.company",
    title:
      "запрошення — своє в компанії, а людина з іншої компанії запрошується, як нова",
    norm: "RIGHTS-7.3",
    needs: INVITING,
    async run(session) {
      const { email } = CONFORMANCE_PEOPLE.stranger
      const { id: role } = await seededRole(session, "empty")
      const south = { company: "south" } as const
      // Відмова «така людина вже є» розкрила б, що адреса працює в іншій компанії: тут — звичайний успіх.
      await withInvitation(
        session,
        { email, roles: [role] },
        async ({ id }) => {
          const { reply, invitations } = await invitationsOf(session, south)
          expectRule(
            reply,
            !invitations.some((item) => item.id === id),
            `без запрошення «${CONFORMANCE_COMPANIES.north.name}»`,
          )
          const params = { id }
          for (const endpoint of [
            INVITATION_ENDPOINTS.resend,
            INVITATION_ENDPOINTS.revoke,
          ])
            expectError(
              await changeTeam(session, endpoint, { ...south, params }),
              "not_found",
            )
          const own = await invitationsOf(session)
          expectRule(
            own.reply,
            own.invitations.some((item) => item.id === id),
            `запрошення на ${email} у своїй компанії`,
          )
        },
      )
    },
  },
  {
    id: "invitations.resend",
    title: "повтор листа — не частіше ніж раз на хвилину (429)",
    norm: "RIGHTS-7.4",
    needs: INVITING,
    async run(session) {
      const { id: role } = await seededRole(session, "empty")
      const mail = { email: newAddress(), roles: [role] }
      await withInvitation(session, mail, async ({ id }) => {
        const params = { id }
        expectError(
          await changeTeam(session, INVITATION_ENDPOINTS.resend, { params }),
          "rate_limited",
        )
      })
    },
  },
] as const satisfies readonly Scenario[]
