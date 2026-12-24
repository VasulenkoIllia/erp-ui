/**
 * Перевірка бекенду за контрактом кіта (ADR-0126): ті самі сценарії кіт ганяє на своїх моках у CI, а
 * проект — на своєму сервері. Файли ставить елемент `tools/conformance` у `src/conformance/erp-ui/`: у
 * проекті їх не правте, свій драйвер — поруч.
 *
 *   // src/conformance/backend.conformance.ts
 *   describeConformance({
 *     baseUrl: process.env.CONFORMANCE_URL ?? "http://localhost:3000/api/v1",
 *     password: process.env.CONFORMANCE_PASSWORD ?? "",
 *     resources: contactsConformance,
 *   })
 *
 * Сервер — лише з тестовою базою, засіяною `conformanceSeed(…)`: перевірка створює й видаляє записи.
 */
import { afterAll, beforeAll, describe, it } from "vitest"

import { API_ENDPOINTS } from "@/lib/api-endpoints"
import type { EndpointMap } from "@/lib/endpoints"

import type { ConformanceDriver } from "./conformance-driver"
import {
  RESOURCE_GROUPS,
  SERVER_GROUPS,
  type ScenarioId,
} from "./conformance-groups"
import {
  checkedEndpoints,
  ConformanceFailure,
  ConformanceSkip,
} from "./conformance-http"
import {
  ConformanceSession,
  type ResourceScenario,
  type Scenario,
} from "./conformance-scenario"
import { absentAddresses } from "./conformance-session"

/** Драйвер із перевіреними назвами в `skip`: помилка в назві — помилка компіляції. */
export interface ConformanceOptions extends Omit<ConformanceDriver, "skip"> {
  readonly skip?: Readonly<Partial<Record<ScenarioId, string>>>
}

const ENDPOINT_TOTAL = Object.values<EndpointMap>(API_ENDPOINTS).reduce(
  (total, endpoints) => total + Object.keys(endpoints).length,
  0,
)
/** Вхід людини перед сценаріями: сервер, що щойно запустився, відповідає довше. */
const SIGN_IN_TIMEOUT_MS = 30_000
/** Найдовший сценарій — близько сотні запитів пачками. */
const SCENARIO_TIMEOUT_MS = 120_000

/** Підсумок у консолі: що перевірено, чого проект не має і що пропущено з причиною. */
function summary({ driver, calls, notes }: ConformanceSession): string {
  const checked = checkedEndpoints(calls).length
  return [
    `Перевірка бекенду: успішну відповідь звірено на ${String(checked)} із ${String(ENDPOINT_TOTAL)} адрес кіта.`,
    ...(driver.resources.length
      ? []
      : ["Ресурсів у драйвері немає: списків і записів не перевірено."]),
    ...(driver.without?.length
      ? [`Адрес у проекті немає: ${driver.without.join(", ")}.`]
      : []),
    ...notes,
  ].join("\n")
}

/** Реєструє сценарії в Vitest і повертає сеанс: журнал адрес для своїх перевірок. */
export function describeConformance(
  driver: ConformanceOptions,
  name = "Бекенд за контрактом кіта",
): ConformanceSession {
  const session = new ConformanceSession(driver)
  const register = (
    { id, title, norm }: Pick<Scenario, "id" | "title" | "norm">,
    run: () => Promise<void>,
    missing?: string,
    resource?: string,
  ) => {
    const reason = (driver.skip as Record<string, string> | undefined)?.[id]
    it(
      `${title} [${id}, ${norm}]`,
      { timeout: SCENARIO_TIMEOUT_MS },
      async ({ skip }) => {
        const skipped = (note: string) => {
          const where = resource && !reason ? ` (${resource})` : ""
          session.notes.add(`Пропущено ${id}${where}: ${note}`)
          skip(note)
        }
        const known = reason ?? missing
        if (known) skipped(known)
        try {
          await run()
        } catch (error) {
          if (!(error instanceof ConformanceSkip)) throw error
          skipped(error.message)
        }
      },
    )
  }

  describe(name, () => {
    // Без людей із засіву кожен сценарій упав би своїм текстом: одна причина — одна помилка.
    beforeAll(async () => {
      if (!driver.password)
        throw new ConformanceFailure(
          "Драйвер без пароля: задайте змінну середовища, з якою засіяно людей",
        )
      const owner = await session.as("owner")
      owner.companyId("north")
      owner.companyId("south")
    }, SIGN_IN_TIMEOUT_MS)
    afterAll(() => {
      console.info(summary(session))
    })

    for (const [title, scenarios] of Object.entries(SERVER_GROUPS))
      describe(title, () => {
        for (const scenario of scenarios as readonly Scenario[])
          register(
            scenario,
            () => scenario.run(session),
            absentAddresses(driver, scenario.needs) ??
              scenario.missing?.(driver),
          )
      })
    for (const probe of driver.resources)
      for (const [title, scenarios] of Object.entries(RESOURCE_GROUPS))
        describe(`${title}: ${probe.resource}`, () => {
          for (const scenario of scenarios as readonly ResourceScenario[])
            register(
              scenario,
              () => scenario.run(session.resource(probe)),
              absentAddresses(driver, scenario.needs) ??
                scenario.missing?.(probe),
              probe.resource,
            )
        })
  })
  return session
}
