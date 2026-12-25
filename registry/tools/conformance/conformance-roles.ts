/**
 * Ролі (ADR-0014, ADR-0033, ADR-0040): роль — з каталогу прав і своя в кожній компанії, нові права діють одразу,
 * а призначити їх можна лише з паролем ще раз. Що кому дозволено давати — у `conformance-ceiling`.
 */
import { AUTH_ENDPOINTS, meSchema } from "@/lib/auth-core"
import { INVITATION_ENDPOINTS } from "@/lib/invitations"
import { ROLE_ENDPOINTS } from "@/lib/roles"

import {
  expectError,
  expectFieldError,
  expectRule,
  expectSaved,
  expectStatus,
} from "./conformance-http"
import { newAddress } from "./conformance-invitations"
import {
  uniqueMark,
  type ConformanceSession,
  type Scenario,
} from "./conformance-scenario"
import { CONFORMANCE_ROLE_NAMES } from "./conformance-seed"
import { projectEndpoints } from "./conformance-session"
import {
  askTeam,
  changeTeam,
  createdRole,
  personId,
  readRights,
  removeRole,
  ROLE_ADDRESSES,
  roleById,
  rolesOf,
  seededRole,
  setRoles,
  triedRole,
  withCleanup,
  withColleague,
  withRole,
} from "./conformance-team"

/** Право дії, для якої каталог не дає вибору «Свої / Усі». */
async function rightWithoutOwn(
  session: ConformanceSession,
): Promise<string | undefined> {
  const { resources } = await rolesOf(session)
  for (const { id, actions } of resources)
    for (const action of actions)
      if (!action.own) return `${id}:${action.id}:own`
  return undefined
}

export const ROLE_SCENARIOS = [
  {
    id: "roles.validate",
    title:
      "назва ролі обов'язкова й одна на компанію, права — лише з каталогу (422)",
    norm: "RIGHTS-5.2",
    needs: ROLE_ADDRESSES,
    async run(session) {
      const create = (body: { name: string; permissions: string[] }) =>
        triedRole(session, body)
      const taken = CONFORMANCE_ROLE_NAMES.viewer
      expectFieldError(
        await create({ name: "", permissions: [] }),
        "name",
        "required",
      )
      expectFieldError(
        await create({ name: taken, permissions: [] }),
        "name",
        "taken",
      )
      const withoutOwn = await rightWithoutOwn(session)
      const unknown = [
        "conformance-unknown:read",
        ...(withoutOwn ? [withoutOwn] : []),
      ]
      for (const permission of unknown)
        expectFieldError(
          await create({ name: uniqueMark(), permissions: [permission] }),
          "permissions",
          "invalid",
        )
      await withRole(session, readRights(session), async ({ id }) => {
        const params = { id }
        const update = (body: Record<string, unknown>) =>
          askTeam(session, ROLE_ENDPOINTS.update, { params, body })
        expectFieldError(await update({ name: taken }), "name", "taken")
        expectFieldError(
          await update({ permissions: unknown }),
          "permissions",
          "invalid",
        )
      })
    },
  },
  {
    id: "roles.company",
    title:
      "роль — своя в кожній компанії: чужу не видно, не змінити й не призначити",
    norm: "RIGHTS-5.1",
    needs: ROLE_ADDRESSES,
    async run(session) {
      const south = { company: "south" } as const
      const foreign = await createdRole(session, readRights(session), south)
      await withCleanup(
        session,
        async () => {
          const { reply, role } = await roleById(session, foreign.id)
          expectRule(reply, !role, "список без ролі іншої компанії")
          const params = { id: foreign.id }
          expectError(
            await changeTeam(session, ROLE_ENDPOINTS.update, {
              params,
              body: { name: uniqueMark() },
            }),
            "not_found",
          )
          expectError(
            await changeTeam(session, ROLE_ENDPOINTS.remove, { params }),
            "not_found",
          )
          const colleague = await personId(session, "colleague")
          expectFieldError(
            await setRoles(session, colleague, [foreign.id]),
            "roles",
            "invalid",
          )
          // Людина іншої компанії — «не знайдено», а не «заборонено»: відповідь не каже, що вона є.
          const stranger = await personId(session, "stranger")
          const { id: empty } = await seededRole(session, "empty")
          expectError(await setRoles(session, stranger, [empty]), "not_found")
          const [invite] = projectEndpoints(
            session.driver,
            (endpoint) => endpoint === INVITATION_ENDPOINTS.create,
          )
          if (!invite) return
          const body = { email: newAddress(), roles: [foreign.id] }
          expectFieldError(
            await changeTeam(session, invite, { body }),
            "roles",
            "invalid",
          )
        },
        () => removeRole(session, foreign, south),
      )
    },
  },
  {
    id: "roles.assigned",
    title: "призначену роль не видалити (409), а `usersCount` рахує її людей",
    norm: "RIGHTS-5.5",
    needs: ROLE_ADDRESSES,
    async run(session) {
      await withColleague(session, readRights(session), async ({ id }) => {
        const { reply, role } = await roleById(session, id)
        expectRule(reply, role?.usersCount === 1, "`usersCount: 1` у ролі")
        expectError(
          await changeTeam(session, ROLE_ENDPOINTS.remove, { params: { id } }),
          "conflict",
        )
      })
    },
  },
  {
    id: "roles.effect",
    title: "нові права ролі діють одразу, без нового входу людини",
    norm: "RIGHTS-1.3",
    needs: ROLE_ADDRESSES,
    missing: ({ resources }) =>
      resources.length ? undefined : "ресурсів у драйвері немає",
    async run(session) {
      const [probe] = session.driver.resources
      if (!probe) return
      const { client, companyId } = await session.as("colleague")
      const rights = readRights(session)
      const listNow = () =>
        session.resource(probe).list("", { person: "colleague" })
      const rightsNow = async () => {
        const reply = await client.send(AUTH_ENDPOINTS.me, {
          companyId: companyId("north"),
        })
        expectStatus(reply, 200)
        const { permissions } = meSchema.parse(reply.body)
        return { reply, held: rights.filter((r) => permissions.includes(r)) }
      }
      await withColleague(session, rights, async ({ id }) => {
        const given = await rightsNow()
        expectRule(
          given.reply,
          given.held.length === rights.length,
          `права нової ролі: ${rights.join(", ")}`,
        )
        expectStatus(await listNow(), 200)
        const params = { id }
        const body = { permissions: [] }
        expectSaved(
          await changeTeam(session, ROLE_ENDPOINTS.update, { params, body }),
        )
        const taken = await rightsNow()
        expectRule(
          taken.reply,
          taken.held.length === 0,
          "жодного права після того, як роль спорожніла",
        )
        expectError(await listNow(), "forbidden")
      })
    },
  },
  {
    id: "roles.self",
    title: "своїх ролей не змінити, а без жодної ролі людину не лишити (422)",
    norm: "RIGHTS-5.6",
    needs: ROLE_ADDRESSES,
    async run(session) {
      // Та сама роль, що вже є: сервер із вадою нічого б не зіпсував.
      const own = await seededRole(session, "manager")
      const { me } = await session.as("manager")
      expectFieldError(
        await setRoles(session, me.id, [own.id], { person: "manager" }),
        "userId",
        "invalid",
      )
      expectFieldError(
        await setRoles(session, await personId(session, "colleague"), []),
        "roles",
        "required",
      )
    },
  },
  {
    id: "roles.reauth",
    title:
      "призначити роль чи змінити її права — лише з паролем ще раз; назву — без нього",
    norm: "RIGHTS-4.3",
    needs: ROLE_ADDRESSES,
    async run(session) {
      const colleague = await personId(session, "colleague")
      const empty = await seededRole(session, "empty")
      await withRole(session, readRights(session), async ({ id }) => {
        // Новий вхід: підтвердження з інших сценаріїв діє лише в тій сесії.
        const actor = await session.signIn("owner")
        const update = (body: Record<string, unknown>) =>
          askTeam(session, ROLE_ENDPOINTS.update, {
            actor,
            params: { id },
            body,
          })
        const assign = () =>
          askTeam(session, ROLE_ENDPOINTS.setUserRoles, {
            actor,
            params: { id: colleague },
            body: { roles: [empty.id] },
          })
        expectSaved(await update({ name: uniqueMark() }))
        expectError(await assign(), "reauth_required")
        expectError(await update({ permissions: [] }), "reauth_required")
        await actor.confirm()
        expectStatus(await assign(), 204)
        await actor.confirm()
        expectSaved(await update({ permissions: [] }))
      })
    },
  },
] as const satisfies readonly Scenario[]
