/**
 * Компанія запиту (ADR-0002, ADR-0034, ADR-0036): сервер вірить не заголовку, а членству; записів іншої
 * компанії не показує й не підтверджує; права — тієї компанії, у якій запит.
 */
import { AUTH_ENDPOINTS, meSchema } from "@/lib/auth-core"
import { RESOURCE_ENDPOINTS } from "@/lib/resource-endpoints"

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
  type ResourceScenario,
  type Scenario,
} from "./conformance-scenario"
import { CONFORMANCE_COMPANIES } from "./conformance-seed"

/** `id`, якого сервер сам не дав би. */
const CHOSEN_ID = "chosen-by-client"

/** Службові поля в тілі: сервер їх пропускає або відхиляє тіло цілком (422), але не виконує. */
const isBodyRefused = ({ status }: Reply) => status === 422

export const COMPANY_SCENARIOS = [
  {
    id: "company.permissions",
    title: "права в профілі — компанії запиту, а не першої компанії людини",
    norm: "ADR-0034",
    async run(session) {
      const { client, companyId } = await session.as("viewer")
      const inCompany = async (key: "north" | "south") => {
        const reply = await client.send(AUTH_ENDPOINTS.me, {
          companyId: companyId(key),
        })
        expectStatus(reply, 200)
        return { reply, permissions: meSchema.parse(reply.body).permissions }
      }
      const north = await inCompany("north")
      const south = await inCompany("south")
      const names = session.driver.resources.map(({ resource }) => resource)
      const canWrite = (permission: string) =>
        permission.startsWith("*") ||
        names.some(
          (name) =>
            permission.startsWith(`${name}:`) &&
            !permission.startsWith(`${name}:read`),
        )
      expectRule(
        north.reply,
        !north.permissions.some(canWrite),
        `у «${CONFORMANCE_COMPANIES.north.name}» — лише права перегляду`,
      )
      expectRule(
        south.reply,
        south.permissions.includes("*"),
        `у «${CONFORMANCE_COMPANIES.south.name}» — усі права`,
      )
    },
  },
] as const satisfies readonly Scenario[]

export const COMPANY_RESOURCE_SCENARIOS = [
  {
    id: "company.isolation",
    title: "запису іншої компанії немає ні в списку, ні за адресою (404)",
    norm: "ADR-0036",
    async run(bench) {
      const text = bench.mark()
      const { id, version } = await bench.created(text)
      const south = { company: "south" } as const
      const list = await bench.list(query({ q: text }), south)
      expectStatus(list, 200)
      expectRule(list, listOf(list).total === 0, "порожній список")
      // Добірка за `id` — часто окремий запит, що забуває про компанію.
      const picked = await bench.list(query({ id }), south)
      expectStatus(picked, 200)
      expectRule(picked, listOf(picked).total === 0, "порожню добірку за `id`")
      expectError(await bench.one(id, south), "not_found")
      expectError(await bench.update(id, { version }, south), "not_found")
      // Стара версія дала б 409 із чинним записом чужої компанії.
      expectError(
        await bench.update(id, { version: version + 1 }, south),
        "not_found",
      )
      if (!bench.probe.permanent)
        expectError(await bench.remove(id, south), "not_found")
      expectStatus(await bench.one(id), 200)
    },
  },
  {
    id: "company.membership",
    title: "компанія, у якій людина не працює, — 403, а не її дані",
    norm: "ADR-0036",
    async run(bench) {
      const { companyId } = await bench.session.as("owner")
      const { id, version } = await bench.created(bench.mark())
      const foreign = {
        person: "stranger",
        company: "south",
        companyId: companyId("north"),
      } as const
      expectError(await bench.list("", foreign), "forbidden")
      expectError(
        await bench.create(bench.probe.create(bench.mark()), foreign),
        "forbidden",
      )
      expectError(await bench.one(id, foreign), "forbidden")
      expectError(await bench.update(id, { version }, foreign), "forbidden")
      if (!bench.probe.permanent)
        expectError(await bench.remove(id, foreign), "forbidden")
      expectStatus(await bench.one(id), 200)
    },
  },
  {
    id: "company.default",
    title: "без заголовка компанії — типова компанія людини",
    norm: "ADR-0002",
    async run(bench) {
      const text = bench.mark()
      const { id } = await bench.created(text)
      // Такий самий запис у другій компанії: без нього «усі компанії разом» виглядало б правильно.
      await bench.created(text, {}, { company: "south" })
      const { client } = await bench.session.as("owner")
      const { resource, schema } = bench.probe
      const reply = await client.send(RESOURCE_ENDPOINTS.list, {
        params: { resource },
        query: query({ q: text }),
        record: schema,
      })
      expectStatus(reply, 200)
      expectRule(
        reply,
        listOf(reply).total === 1 && listOf(reply).data[0]?.id === id,
        `лише запис ${id} типової компанії`,
      )
    },
  },
  {
    id: "company.server-fields",
    title: "`id`, `version` і компанію запису ставить сервер, а не тіло запиту",
    norm: "ADR-0036",
    async run(bench) {
      const { companyId } = await bench.session.as("owner")
      const text = bench.mark()
      const foreign = { id: CHOSEN_ID, companyId: companyId("south") }
      const created = await bench.create({
        ...bench.probe.create(text),
        ...foreign,
        version: 99,
      })
      if (!isBodyRefused(created)) {
        expectStatus(created, 201)
        const { id, version } = recordOf(created)
        expectRule(created, id !== CHOSEN_ID, "`id` від сервера")
        expectRule(created, version === 1, "`version: 1`")
      }
      const record = isBodyRefused(created)
        ? await bench.created(text)
        : recordOf(created)
      const inSouth = async (title: string) => {
        const south = await bench.list(query({ q: title }), {
          company: "south",
        })
        expectStatus(south, 200)
        expectRule(
          south,
          listOf(south).total === 0,
          "запису в іншій компанії немає",
        )
      }
      await inSouth(text)
      await inSouth(await bench.changedDespite(record, foreign))
      expectStatus(await bench.one(record.id), 200)
    },
  },
] as const satisfies readonly ResourceScenario[]
