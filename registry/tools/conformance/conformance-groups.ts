/**
 * Сценарії за групами звіту (ADR-0126). Без Vitest: проект з іншим засобом тестів обходить групи сам
 * (`scenario.run(session)`, `scenario.run(session.resource(probe))`).
 */
import {
  COMPANY_RESOURCE_SCENARIOS,
  COMPANY_SCENARIOS,
} from "./conformance-company"
import { COOKIE_SCENARIOS } from "./conformance-cookies"
import { LIST_SCENARIOS } from "./conformance-lists"
import { PLATFORM_SCENARIOS } from "./conformance-platform"
import { RECORD_SCENARIOS } from "./conformance-records"
import type { ResourceScenario, Scenario } from "./conformance-scenario"
import { SESSION_SCENARIOS } from "./conformance-session"

/** Сценарії, що йдуть раз на сервер. */
export const SERVER_GROUPS = {
  "Вхід і сесія": SESSION_SCENARIOS,
  "Cookie й чужий сайт": COOKIE_SCENARIOS,
  "Службові адреси": PLATFORM_SCENARIOS,
  "Компанія запиту": COMPANY_SCENARIOS,
} as const satisfies Record<string, readonly Scenario[]>

/** Сценарії, що йдуть для кожного ресурсу драйвера. */
export const RESOURCE_GROUPS = {
  "Компанія запису": COMPANY_RESOURCE_SCENARIOS,
  Список: LIST_SCENARIOS,
  Запис: RECORD_SCENARIOS,
} as const satisfies Record<string, readonly ResourceScenario[]>

type ScenarioIn<Groups extends Record<string, readonly { id: string }[]>> =
  Groups[keyof Groups][number]["id"]
/** Назви сценаріїв для `skip` драйвера. */
export type ScenarioId =
  ScenarioIn<typeof SERVER_GROUPS> | ScenarioIn<typeof RESOURCE_GROUPS>
