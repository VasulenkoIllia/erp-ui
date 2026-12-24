import {
  DOCUMENT_GROUPS,
  RESOURCE_GROUPS,
  SERVER_GROUPS,
} from "@/registry/tools/conformance/conformance-groups"
import type {
  ConformanceDriver,
  ConformanceFetch,
  ResourceProbe,
} from "@/registry/tools/conformance/conformance-driver"
import {
  ConformanceSession,
  type ResourceScenario,
  type Scenario,
} from "@/registry/tools/conformance/conformance-scenario"

import type { Breakage } from "./conformance-broken.fixtures"
import {
  CONFORMANCE_BASE,
  mockConformanceOptions,
  openMockBrowser,
} from "./conformance.fixtures"

/** Один сценарій набору на моках із вадою між «браузером» і сервером (ADR-0126). */

/** `session.expiry` чекає кілька секунд: зсув кінця сесії менший за його округлення. */
export const SCENARIO_TIMEOUT_MS = 20_000

/** «Браузер», між яким і моками стоїть вада. */
export function openBroken(breakage: Breakage): ConformanceFetch {
  const browser = openMockBrowser()
  return (url, init = {}) => {
    const { pathname, searchParams } = new URL(url)
    const headers = new Headers(init.headers)
    return breakage(
      {
        method: init.method ?? "GET",
        path: pathname.slice(new URL(CONFORMANCE_BASE).pathname.length),
        search: searchParams,
        headers,
        body:
          typeof init.body === "string"
            ? (JSON.parse(init.body) as Record<string, unknown>)
            : {},
      },
      ({ search = searchParams, headers: changed = headers, body } = {}) => {
        const target = new URL(url)
        target.search = search.toString()
        return browser(target.href, {
          ...init,
          headers: changed,
          ...(body ? { body: JSON.stringify(body) } : {}),
        })
      },
    )
  }
}

interface RunnableScenario {
  readonly id: string
  readonly run: (session: ConformanceSession, on?: string) => Promise<void>
}

/** Ресурс, на якому йде сценарій: названий вадою (навіть чужий для нього) або перший, що має все потрібне. */
function probeFor(
  { missing }: ResourceScenario,
  resources: readonly ResourceProbe[],
  on: string | undefined,
): ResourceProbe {
  const probe = resources.find((item) =>
    on === undefined ? !missing?.(item) : item.resource === on,
  )
  if (!probe) throw new Error("conformance.fixtures: no resource for scenario")
  return probe
}

const onResource =
  (isDocument: boolean) =>
  (scenario: ResourceScenario): RunnableScenario => ({
    id: scenario.id,
    run: (session, on) => {
      const resources = session.driver.resources.filter(
        ({ document }) => !isDocument || document !== undefined,
      )
      return scenario.run(session.resource(probeFor(scenario, resources, on)))
    },
  })

export const scenarios: readonly RunnableScenario[] = [
  ...Object.values(SERVER_GROUPS)
    .flat<readonly (readonly Scenario[])[]>()
    .map(({ id, run }: Scenario) => ({
      id,
      run: (session: ConformanceSession) => run(session),
    })),
  ...Object.values(RESOURCE_GROUPS)
    .flat<readonly (readonly ResourceScenario[])[]>()
    .map(onResource(false)),
  ...Object.values(DOCUMENT_GROUPS)
    .flat<readonly (readonly ResourceScenario[])[]>()
    .map(onResource(true)),
]

/** Чим упав сценарій на сервері з цією вадою; `undefined` — не впав. */
export async function failureOf(
  id: string,
  breakage: Breakage,
  { on, ...driver }: Partial<ConformanceDriver> & { readonly on?: string } = {},
): Promise<unknown> {
  const scenario = scenarios.find((item) => item.id === id)
  if (!scenario) throw new Error(`No scenario ${id}`)
  const session = new ConformanceSession({
    ...mockConformanceOptions,
    open: () => openBroken(breakage),
    ...driver,
  })
  try {
    await scenario.run(session, on)
    return undefined
  } catch (error) {
    return error
  }
}
