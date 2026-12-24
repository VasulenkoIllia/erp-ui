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

const { calls } = describeConformance(
  mockConformanceOptions,
  "Моки кіта за контрактом",
)

/** Скільки адрес звірено зі схемою успішної відповіді: нова частина набору число піднімає, жодна не зменшує. */
const CHECKED_ENDPOINTS = 34
/** Відмови, яких у записі адреси не пишемо: вони можливі всюди. */
const COMMON_CODES = new Set(["unauthenticated", "rate_limited", "server"])

describe("перелік адрес і самоперевірка", () => {
  it("звірених адрес не менше, ніж було", () => {
    expect(checkedEndpoints(calls).length).toBeGreaterThanOrEqual(
      CHECKED_ENDPOINTS,
    )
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
