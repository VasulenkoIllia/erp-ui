/**
 * Сценарії за групами звіту (ADR-0126). Без Vitest: проект з іншим засобом тестів обходить групи сам
 * (`scenario.run(session)`, `scenario.run(session.resource(probe))`).
 */
import { ACCESS_SCENARIOS } from "./conformance-access"
import { ADMIN_SCENARIOS } from "./conformance-admin"
import { CEILING_SCENARIOS } from "./conformance-ceiling"
import {
  COMPANY_RESOURCE_SCENARIOS,
  COMPANY_SCENARIOS,
} from "./conformance-company"
import { COOKIE_SCENARIOS } from "./conformance-cookies"
import { INVITATION_SCENARIOS } from "./conformance-invitations"
import { JOINING_SCENARIOS } from "./conformance-joining"
import { LIST_SCENARIOS } from "./conformance-lists"
import { PEOPLE_SCENARIOS } from "./conformance-people"
import { PLATFORM_SCENARIOS } from "./conformance-platform"
import { PROFILE_SCENARIOS } from "./conformance-profile"
import { RECORD_SCENARIOS } from "./conformance-records"
import { RIGHT_SCENARIOS } from "./conformance-rights"
import { ROLE_SCENARIOS } from "./conformance-roles"
import type { ResourceScenario, Scenario } from "./conformance-scenario"
import { SESSION_SCENARIOS } from "./conformance-session"

/** Сценарії, що йдуть раз на сервер. */
export const SERVER_GROUPS = {
  "Вхід і сесія": SESSION_SCENARIOS,
  "Cookie й чужий сайт": COOKIE_SCENARIOS,
  "Службові адреси": PLATFORM_SCENARIOS,
  "Компанія запиту": COMPANY_SCENARIOS,
  "Налаштування компанії": PROFILE_SCENARIOS,
  "Адреси керування": ADMIN_SCENARIOS,
  Ролі: ROLE_SCENARIOS,
  "«Стеля» ролей": CEILING_SCENARIOS,
  "Люди компанії": PEOPLE_SCENARIOS,
  "Доступ людини": ACCESS_SCENARIOS,
  Запрошення: INVITATION_SCENARIOS,
  "Прийняття запрошення": JOINING_SCENARIOS,
} as const satisfies Record<string, readonly Scenario[]>

/** Сценарії, що йдуть для кожного ресурсу драйвера. */
export const RESOURCE_GROUPS = {
  "Компанія запису": COMPANY_RESOURCE_SCENARIOS,
  Список: LIST_SCENARIOS,
  Запис: RECORD_SCENARIOS,
  "Права на запис": RIGHT_SCENARIOS,
} as const satisfies Record<string, readonly ResourceScenario[]>

type ScenarioIn<Groups extends Record<string, readonly { id: string }[]>> =
  Groups[keyof Groups][number]["id"]
/** Назви сценаріїв для `skip` драйвера. */
export type ScenarioId =
  ScenarioIn<typeof SERVER_GROUPS> | ScenarioIn<typeof RESOURCE_GROUPS>
