/**
 * Люди компанії (ADR-0031, ADR-0033, ADR-0036): список — лише своєї компанії, ролі в записі — теж, а без
 * права `users:read` кожен бачить тільки довідник: ім'я та адресу.
 */
import type { Endpoint } from "@/lib/endpoints"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"
import { ROLE_ENDPOINTS } from "@/lib/roles"

import type { ConformanceDriver } from "./conformance-driver"
import {
  expectError,
  expectRule,
  expectStatus,
  listOf,
  recordOf,
  type Reply,
} from "./conformance-http"
import {
  query,
  type ConformanceSession,
  type Scenario,
} from "./conformance-scenario"
import {
  CONFORMANCE_PEOPLE,
  type ConformanceCompanyKey,
  type ConformancePersonKey,
} from "./conformance-seed"
import {
  personId,
  readRights,
  ROLE_ADDRESSES,
  seededRole,
  withColleague,
} from "./conformance-team"

const USERS = "users"

const missingPeople = ({ people }: ConformanceDriver) =>
  people
    ? undefined
    : "опису людей у драйвері немає (`people`): дає його модуль A2"

interface PeopleCall {
  readonly person?: ConformancePersonKey
  readonly company?: ConformanceCompanyKey
  readonly id?: string
  readonly query?: string
}

async function askPeople(
  session: ConformanceSession,
  endpoint: Endpoint,
  { person = "owner", company = "north", id, query: search }: PeopleCall,
): Promise<Reply> {
  const { client, companyId } = await session.as(person)
  return client.send(endpoint, {
    companyId: companyId(company),
    params: { resource: USERS, ...(id === undefined ? {} : { id }) },
    query: search,
    // Без права приходить запис довідника: повної схеми він не має, його поля звіряє сценарій.
    record:
      person === "nobody"
        ? session.driver.people?.directorySchema
        : session.driver.people?.schema,
  })
}

export const listPeople = (session: ConformanceSession, call: PeopleCall) =>
  askPeople(session, RESOURCE_ENDPOINTS.list, call)
const onePerson = (session: ConformanceSession, call: PeopleCall) =>
  askPeople(session, RESOURCE_ENDPOINTS.one, call)

/** `id` ролей у записі людини: `{ id, name }`, як у контракті модуля A2. */
const roleIds = (reply: Reply): unknown[] => {
  const { roles } = recordOf(reply)
  return Array.isArray(roles)
    ? roles.map((role: unknown) => (role as { id?: unknown } | null)?.id)
    : []
}

export const PEOPLE_SCENARIOS = [
  {
    id: "people.company",
    title: "серед людей — лише свої, з ролями компанії запиту",
    norm: "RIGHTS-6.2",
    needs: [ROLE_ENDPOINTS.list],
    missing: missingPeople,
    async run(session) {
      const { email } = CONFORMANCE_PEOPLE.stranger
      const id = await personId(session, "stranger")
      for (const search of [query({ q: email }), query({ id })]) {
        const found = await listPeople(session, { query: search })
        expectStatus(found, 200)
        expectRule(
          found,
          listOf(found).total === 0,
          "порожній список: людина працює в іншій компанії",
        )
      }
      expectError(await onePerson(session, { id }), "not_found")
      // «Глядач» працює в обох компаніях з різними ролями.
      const viewer = await personId(session, "viewer")
      const north = await onePerson(session, { id: viewer })
      const south = await onePerson(session, { id: viewer, company: "south" })
      expectStatus(north, 200)
      expectStatus(south, 200)
      const { id: viewing } = await seededRole(session, "viewer")
      const { id: owning } = await seededRole(session, "owner", {
        company: "south",
      })
      for (const [reply, role] of [
        [north, viewing],
        [south, owning],
      ] as const)
        expectRule(
          reply,
          roleIds(reply).length === 1 && roleIds(reply)[0] === role,
          `лише роль ${role} компанії запиту`,
        )
    },
  },
  {
    id: "people.directory",
    title:
      "без права на людей — лише довідник: ім'я й адреса, без ролей, входів і пошуку за ними",
    norm: "RIGHTS-6.1",
    missing: missingPeople,
    async run(session) {
      const { people } = session.driver
      if (!people) return
      const known = new Set(Object.keys(people.directorySchema.shape))
      const nobody = { person: "nobody" } as const
      const id = await personId(session, "viewer")
      const list = await listPeople(session, {
        ...nobody,
        query: query({ id }),
      })
      expectStatus(list, 200)
      const [row] = listOf(list).data
      expectRule(list, row?.id === id, `людину ${id}`)
      const one = await onePerson(session, { ...nobody, id })
      expectStatus(one, 200)
      for (const [reply, record] of [
        [list, row ?? {}],
        [one, recordOf(one)],
      ] as const) {
        const extra = Object.keys(record).filter((field) => !known.has(field))
        expectRule(
          reply,
          extra.length === 0,
          `лише поля довідника, без ${extra.join(", ")}`,
        )
      }
      // Кількість чи порядок рядків видали б те, чого в записі немає.
      const { me } = await session.as("nobody")
      for (const search of [
        query({ status: "blocked" }),
        query({ twoFactor: "true" }),
        query({ roles: me.roles[0] ?? "conformance-unknown" }),
        query({ sort: "-lastSignInAt" }),
      ])
        expectError(
          await listPeople(session, { ...nobody, query: search }),
          "forbidden",
        )
    },
  },
  {
    id: "people.version",
    title: "зміна ролей людини піднімає `version` її запису",
    norm: "RIGHTS-6.3",
    needs: ROLE_ADDRESSES,
    missing: missingPeople,
    async run(session) {
      const id = await personId(session, "colleague")
      const before = await onePerson(session, { id })
      expectStatus(before, 200)
      await withColleague(session, readRights(session), async (role) => {
        const after = await onePerson(session, { id })
        expectStatus(after, 200)
        expectRule(after, roleIds(after).includes(role.id), "нову роль людини")
        expectRule(
          after,
          recordOf(after).version > recordOf(before).version,
          `\`version\` більшу за ${String(recordOf(before).version)}`,
        )
      })
    },
  },
] as const satisfies readonly Scenario[]
