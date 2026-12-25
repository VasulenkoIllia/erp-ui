/**
 * Останній власник компанії (ADR-0127): дія, після якої в компанії не лишиться людини з усіма правами, — 409
 * `last_owner`. Засів має в «Північ» рівно одного власника, тож кожен сценарій спершу доводить, що сервер просить
 * пароль на таку саму дію в новій сесії: сервер із вадою не видалить власника, а лише попросить пароль.
 */
import { AUTH_ENDPOINTS } from "@/lib/auth-core"
import { ROLE_ENDPOINTS } from "@/lib/roles"
import { SECURITY_ENDPOINTS } from "@/lib/security-policy"

import type { ConformanceDriver } from "./conformance-driver"
import { ConformanceSkip, expectError, expectStatus } from "./conformance-http"
import { ACCEPTING, acceptedPerson, missingMail } from "./conformance-joining"
import {
  uniqueMark,
  type ConformanceSession,
  type Scenario,
  type SignedIn,
} from "./conformance-scenario"
import {
  askTeam,
  changeTeam,
  missingReauth,
  personId,
  readRights,
  restoreAccess,
  ROLE_ADDRESSES,
  seededRole,
  setRoles,
  withCleanup,
  withColleague,
  withRole,
} from "./conformance-team"

const { deleteAccount } = AUTH_ENDPOINTS
const { blockUser, unblockUser, userAccess } = SECURITY_ENDPOINTS

/** Нова людина підтверджує себе паролем: свій спосіб проекту (`reauth`) знає лише людей із засіву. */
const missingPassword = (driver: ConformanceDriver) =>
  missingMail(driver) ??
  missingReauth(driver) ??
  (driver.reauth
    ? "нова людина підтверджує себе паролем, а драйвер має свій спосіб (`reauth`)"
    : undefined)

/**
 * Новий вхід «Власника», у якому пароля ще не вводили. Доводимо це на чужій ролі: в іншій сесії «Власник» пароль щойно
 * ввів, а забрати права сервер однаково просить підтвердити. Без цього сценарій на сервері з вадою справді забрав би їх
 * у власника, і повернути було б нікому.
 */
async function unconfirmedOwner(
  session: ConformanceSession,
): Promise<SignedIn> {
  const { confirm } = await session.as("owner")
  const actor = await session.signIn("owner")
  await withRole(session, readRights(session), async ({ id }) => {
    await confirm()
    expectError(
      await askTeam(session, ROLE_ENDPOINTS.update, {
        actor,
        params: { id },
        body: { permissions: [] },
      }),
      "reauth_required",
    )
  })
  return actor
}

export const OWNER_SCENARIOS = [
  {
    id: "owner.account",
    title:
      "власник видаляє свій акаунт, лише доки в кожній його компанії є ще один: останньому — 409 `last_owner` без запиту пароля",
    norm: "RIGHTS-9.1",
    needs: [...ACCEPTING, deleteAccount],
    missing: missingPassword,
    async run(session) {
      const owner = await seededRole(session, "owner")
      const empty = await seededRole(session, "empty")
      const actor = await unconfirmedOwner(session)
      // Повні права — вже під прибиранням: другий власник, що лишився, сховав би останнього від наступних запусків.
      const second = await acceptedPerson(session, [empty.id])
      const { id } = second.me
      await withCleanup(
        session,
        async () => {
          expectStatus(await setRoles(session, id, [owner.id]), 204)
          const remove = { actor: second }
          // Власників двоє: піти можна, лишився тільки пароль.
          expectError(
            await askTeam(session, deleteAccount, remove),
            "reauth_required",
          )
          expectStatus(await changeTeam(session, deleteAccount, remove), 204)
          expectError(
            await second.client.send(AUTH_ENDPOINTS.me),
            "unauthenticated",
          )
          // У «Південь» власники ще є, у «Північ» — ні: рахується кожна компанія людини, а не лише компанія запиту.
          for (const company of ["north", "south"] as const)
            expectError(
              await askTeam(session, deleteAccount, { actor, company }),
              "last_owner",
            )
        },
        async () => {
          // Видаленої людини вже немає; лишилась — повних прав у неї бути не має.
          const reply = await setRoles(session, id, [empty.id])
          if (reply.status !== 404) expectStatus(reply, 204)
        },
      )
    },
  },
  {
    id: "owner.role",
    title:
      "прав ролі не забрати, коли без них у компанії не лишиться власника: 409 `last_owner`; заблокований за власника не рахується",
    norm: "RIGHTS-9.1",
    needs: [...ROLE_ADDRESSES, userAccess, blockUser, unblockUser],
    missing: missingReauth,
    async run(session) {
      const role = await seededRole(session, "owner")
      const actor = await unconfirmedOwner(session)
      const weaken = () =>
        askTeam(session, ROLE_ENDPOINTS.update, {
          actor,
          params: { id: role.id },
          body: { permissions: readRights(session) },
        })
      if (role.system) {
        expectError(await weaken(), "forbidden")
        throw new ConformanceSkip(
          "роль власника вбудована: її прав не змінити зовсім",
        )
      }
      expectError(await weaken(), "last_owner")
      const id = await personId(session, "colleague")
      await withColleague(session, ["*"], async () => {
        // Другий власник є: лишився тільки пароль.
        expectError(await weaken(), "reauth_required")
        await withCleanup(
          session,
          async () => {
            expectStatus(
              await changeTeam(session, blockUser, {
                params: { id },
                body: { reason: uniqueMark() },
              }),
              204,
            )
            expectError(await weaken(), "last_owner")
          },
          () => restoreAccess(session, "colleague", id),
        )
      })
    },
  },
] as const satisfies readonly Scenario[]
