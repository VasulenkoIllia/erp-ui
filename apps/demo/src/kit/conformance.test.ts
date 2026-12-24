import { setupServer } from "msw/node"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { describeConformance } from "@/registry/tools/conformance/conformance"
import { checkedEndpoints } from "@/registry/tools/conformance/conformance-http"

import {
  conformanceHandlers,
  mockConformanceOptions,
  seedConformanceRoles,
} from "./conformance.fixtures"

/** Набір перевірки бекенду (ADR-0126) на моках кіта: кожен сценарій зелений або пропущений із причиною. */
const server = setupServer(...conformanceHandlers())

beforeAll(() => {
  server.listen()
  seedConformanceRoles()
})
// Сховище моків чиститься після кожного тесту (src/test/setup.ts).
beforeEach(seedConformanceRoles)
afterAll(() => {
  server.close()
})

const { calls, notes } = describeConformance(
  mockConformanceOptions,
  "Моки кіта за контрактом",
)

/** Скільки адрес звірено зі схемою успішної відповіді: нова частина набору число піднімає, жодна не зменшує. */
const CHECKED_ENDPOINTS = 52
/** Скільки адрес із тілом прийняли тіло набору: мок звірив його зі схемою запису в обидва боки. */
const CHECKED_BODIES = 14
/** Відмови, яких у записі адреси не пишемо: вони можливі всюди. */
const COMMON_CODES = new Set(["unauthenticated", "rate_limited", "server"])

/** Чого моки чи ресурси не мають: сценарій, що почав пропускатись, має бути тут названий свідомо. */
const KNOWN_SKIPS = [
  "lists.range",
  "lists.sort-empty",
  "lists.sums",
  "records.delete",
  "records.permanent",
  "rights.own-change",
  "rights.own-read",
  "rights.own-transfer",
  "session.cookie",
  "session.cross-site",
  "session.logout-revokes",
]

describe("перелік адрес і самоперевірка", () => {
  it("пропущено лише названі сценарії, інших зауважень немає", () => {
    const names = [...notes]
      // Зайві адреси ресурсів: 404 гостеві там, де в ресурсу такої дії немає.
      .filter((note) => !note.startsWith("Без сесії 404"))
      .map((note) => /^Пропущено ([\w.-]+)/.exec(note)?.[1] ?? note)
    expect([...new Set(names)].sort()).toEqual(KNOWN_SKIPS)
  })

  it("звірених адрес не менше, ніж було", () => {
    expect(checkedEndpoints(calls).length).toBeGreaterThanOrEqual(
      CHECKED_ENDPOINTS,
    )
  })

  it("звірених тіл запитів не менше, ніж було", () => {
    const withBody = checkedEndpoints(calls).filter(({ request }) => request)
    expect(withBody.length).toBeGreaterThanOrEqual(CHECKED_BODIES)
  })

  it("кожна відмова моків названа в `errors` адреси", () => {
    expect([...calls.values()].some(({ errorCodes }) => errorCodes.size)).toBe(
      true,
    )
    const unnamed = [...calls.values()].flatMap(({ endpoint, errorCodes }) => {
      const named = new Set<string>(endpoint.errors)
      return [...errorCodes]
        .filter((code) => !COMMON_CODES.has(code) && !named.has(code))
        .map((code) => `${endpoint.method} ${endpoint.path}: ${code}`)
    })
    expect(unnamed).toEqual([])
  })
})
