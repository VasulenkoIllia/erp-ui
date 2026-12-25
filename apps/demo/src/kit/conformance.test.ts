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

const session = describeConformance(
  mockConformanceOptions,
  "Моки кіта за контрактом",
)

const { calls, notes } = session

/** Скільки адрес звірено зі схемою успішної відповіді: нова частина набору число піднімає, жодна не зменшує. */
const CHECKED_ENDPOINTS = 72
/** Скільки адрес із тілом прийняли тіло набору: мок звірив його зі схемою запису в обидва боки. */
const CHECKED_BODIES = 22
/**
 * Скільки разів пройшов якийсь сценарій на якомусь ресурсі. Опис, з якого зникло поле (`links`, `bulk`), мовчки
 * забирає перевірки лише на своєму ресурсі: сценарій лишається зеленим на інших.
 */
const PASSED_RUNS = 591
/** Скільки адрес відмовили під «Увійти як…»: адреса без `impersonation_forbidden` у записі випала б з перевірки мовчки. */
const CLOSED_ADDRESSES = 52
/** Відмови, яких у записі адреси не пишемо: вони можливі всюди. */
const COMMON_CODES = new Set(["unauthenticated", "rate_limited", "server"])

/** Сценарії, що не йдуть жодного разу: такий, що почав пропускатись на всіх ресурсах, має бути тут названий свідомо. */
const KNOWN_SKIPS = [
  "session.cookie",
  "session.cross-site",
  "session.logout-revokes",
]

describe("перелік адрес і самоперевірка", () => {
  it("пропущено лише названі сценарії, інших зауважень немає", () => {
    expect(session.unchecked()).toEqual(KNOWN_SKIPS)
    // Зайві адреси ресурсів: 404 гостеві там, де в ресурсу такої дії немає.
    expect(
      [...notes].filter((note) => !note.startsWith("Без сесії 404")),
    ).toEqual([])
  })

  it("звірених адрес не менше, ніж було", () => {
    expect(checkedEndpoints(calls).length).toBeGreaterThanOrEqual(
      CHECKED_ENDPOINTS,
    )
  })

  it("сценаріїв на ресурсах пройшло не менше, ніж було", () => {
    const runs = [...session.passed.values()].map(({ size }) => size || 1)
    expect(runs.reduce((sum, size) => sum + size, 0)).toBeGreaterThanOrEqual(
      PASSED_RUNS,
    )
  })

  it("звірених тіл запитів не менше, ніж було", () => {
    const withBody = checkedEndpoints(calls).filter(({ request }) => request)
    expect(withBody.length).toBeGreaterThanOrEqual(CHECKED_BODIES)
  })

  it("закритих під «Увійти як…» адрес не менше, ніж було", () => {
    const closed = [...calls.values()].filter(({ errorCodes }) =>
      errorCodes.has("impersonation_forbidden"),
    )
    expect(closed.length).toBeGreaterThanOrEqual(CLOSED_ADDRESSES)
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
