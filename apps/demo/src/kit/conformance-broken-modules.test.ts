import { setupServer } from "msw/node"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { PERIOD_LOCK_ENDPOINTS } from "@/registry/lib/period-lock"
import type { ResourceProbe } from "@/registry/tools/conformance/conformance-driver"
import {
  DOCUMENT_GROUPS,
  RESOURCE_GROUPS,
} from "@/registry/tools/conformance/conformance-groups"
import {
  ConformanceFailure,
  ConformanceSkip,
} from "@/registry/tools/conformance/conformance-http"
import {
  LOCKED_THROUGH,
  lockNow,
  unlockLeftover,
} from "@/registry/tools/conformance/conformance-periods"
import {
  ConformanceSession,
  type ResourceScenario,
} from "@/registry/tools/conformance/conformance-scenario"
import { askTeam } from "@/registry/tools/conformance/conformance-team"

import { swap } from "./conformance-broken-answers.fixtures"
import { refusal, type Flaws } from "./conformance-broken.fixtures"
import { MODULE_FLAWS } from "./conformance-broken-modules.fixtures"
import {
  failureOf,
  openBroken,
  SCENARIO_TIMEOUT_MS,
} from "./conformance-broken-run.fixtures"
import {
  conformanceHandlers,
  mockConformanceOptions,
  seedConformanceRoles,
} from "./conformance.fixtures"

/** Те саме, що `conformance-broken.test.ts`, для документів і модулів: сценарій падає саме на своїй ваді. */
const server = setupServer(...conformanceHandlers())
beforeAll(() => {
  server.listen()
})
beforeEach(seedConformanceRoles)
afterAll(() => {
  server.close()
})

const flaws = Object.entries<Flaws>(MODULE_FLAWS)

describe("сценарій документів і модулів падає на сервері, що порушує його правило", () => {
  // Контроль — на кожному ресурсі, на якому стоїть вада: падіння нижче від неї, а не від чогось спільного.
  it.each(
    flaws.flatMap(([id, list]) =>
      [...new Set(list.map(([, , on]) => on))].map((on) => ({ id, on })),
    ),
  )(
    "$id: без вади не падає ($on)",
    { timeout: SCENARIO_TIMEOUT_MS },
    async ({ id, on }) => {
      const failure = await failureOf(
        id,
        (_sent, next) => next(),
        on ? { on } : {},
      )
      expect(failure).toBeUndefined()
    },
  )

  it.each(
    flaws.flatMap(([id, list]) =>
      list.map(([breakage, says, on]) => ({ id, says, breakage, on })),
    ),
  )(
    "$id: $says",
    { timeout: SCENARIO_TIMEOUT_MS },
    async ({ id, says, breakage, on }) => {
      const failure = await failureOf(id, breakage, on ? { on } : {})
      expect(failure).toBeInstanceOf(ConformanceFailure)
      expect(String(failure)).toContain(says)
    },
  )

  it("дату закриття, яку лишив обірваний запуск, знімає наступний", async () => {
    const session = new ConformanceSession(mockConformanceOptions)
    const lock = (lockedThrough: string, version: number) =>
      askTeam(session, PERIOD_LOCK_ENDPOINTS.update, {
        body: { lockedThrough, version, reason: "Перевірка" },
      })
    const { version } = await lockNow(session)
    expect((await lock(LOCKED_THROUGH, version)).status).toBe(200)
    await unlockLeftover(session)
    const unlocked = await lockNow(session)
    expect(unlocked.lockedThrough).toBeNull()

    // Своя дата компанії — не слід перевірки.
    const own = "1999-12-31"
    expect((await lock(own, unlocked.version)).status).toBe(200)
    await unlockLeftover(session)
    expect((await lockNow(session)).lockedThrough).toBe(own)
  })

  it("дати, якої зняти не вдалося, підсумок не ховає", async () => {
    const session = new ConformanceSession({
      ...mockConformanceOptions,
      open: () =>
        openBroken(
          swap("PATCH /period-lock/current", 200, () =>
            refusal(422, "validation"),
          ),
        ),
    })
    const { version } = await lockNow(session)
    await askTeam(session, PERIOD_LOCK_ENDPOINTS.update, {
      body: { lockedThrough: LOCKED_THROUGH, version, reason: "Перевірка" },
    })
    await unlockLeftover(session)
    expect([...session.notes].join()).toContain("зняти не вдалося")
    await unlockLeftover(new ConformanceSession(mockConformanceOptions))
  })
})

/** Дії, які проект ховає у файлі розширення (`hide`): сценарії про них пропущено, а решта не падає. */
const HIDDEN = new Set(["cancel", "creditNote"])

function withoutHidden(probe: ResourceProbe): ResourceProbe {
  const { document } = probe
  if (!document) return probe
  const { pays } = document
  return {
    ...probe,
    document: {
      ...document,
      transitions: document.transitions.filter(({ id }) => !HIDDEN.has(id)),
      ...(pays ? { pays: withoutHidden(pays) } : {}),
    },
  }
}

describe("граф без скасування й кредит-нот — правильний", () => {
  const session = new ConformanceSession({
    ...mockConformanceOptions,
    resources: mockConformanceOptions.resources.map(withoutHidden),
  })
  const documents = session.driver.resources.filter(({ document }) => document)
  const cases = documents.flatMap((probe) =>
    [
      ...Object.values(RESOURCE_GROUPS).flat<
        readonly (readonly ResourceScenario[])[]
      >(),
      ...Object.values(DOCUMENT_GROUPS).flat<
        readonly (readonly ResourceScenario[])[]
      >(),
    ]
      .filter(({ missing }) => !missing?.(probe))
      .map((scenario) => ({
        id: scenario.id,
        resource: probe.resource,
        run: () => scenario.run(session.resource(probe)),
      })),
  )

  it.each(cases)(
    "$resource: $id",
    { timeout: SCENARIO_TIMEOUT_MS },
    async ({ run }) => {
      const failure: unknown = await run().then(
        () => undefined,
        (error: unknown) => error,
      )
      if (!(failure instanceof ConformanceSkip)) expect(failure).toBeUndefined()
    },
  )

  it("виправлена копія зникає разом зі скасуванням, проведення й сторно лишаються", () => {
    const invoice = documents.find(
      ({ resource }) => resource === "sales-invoices",
    )
    const actions = invoice?.document?.transitions.map(({ id }) => id)
    expect(actions).not.toContain("amend")
    expect(actions).toEqual(expect.arrayContaining(["submit", "reverse"]))
    expect(invoice?.bulk).toEqual(["submit", "delete"])
  })
})
