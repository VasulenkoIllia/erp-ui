/**
 * Сценарії за групами звіту (ADR-0126). Без Vitest: проект з іншим засобом тестів обходить групи сам
 * (`scenario.run(session)`, `scenario.run(session.resource(probe))`).
 */
import { ACCESS_SCENARIOS } from "./conformance-access"
import { ADMIN_SCENARIOS } from "./conformance-admin"
import { BULK_SCENARIOS } from "./conformance-bulk"
import { CEILING_SCENARIOS } from "./conformance-ceiling"
import {
  COMPANY_RESOURCE_SCENARIOS,
  COMPANY_SCENARIOS,
} from "./conformance-company"
import { CONCURRENT_SCENARIOS } from "./conformance-concurrent"
import { COOKIE_SCENARIOS } from "./conformance-cookies"
import { CREATE_SCENARIOS } from "./conformance-creates"
import { CREDIT_SCENARIOS } from "./conformance-credits"
import { DOCUMENT_SCENARIOS } from "./conformance-documents"
import { EXCHANGE_SCENARIOS } from "./conformance-exchange"
import { INTEGRATION_SCENARIOS } from "./conformance-integrations"
import { IMPERSONATION_SCENARIOS } from "./conformance-impersonation"
import { INVITATION_SCENARIOS } from "./conformance-invitations"
import { JOINING_SCENARIOS } from "./conformance-joining"
import { AUDIT_SCENARIOS } from "./conformance-journal"
import { LINK_SCENARIOS, RESOURCE_LINK_SCENARIOS } from "./conformance-links"
import { LIST_SCENARIOS } from "./conformance-lists"
import { MESSAGE_SCENARIOS } from "./conformance-messages"
import { NUMBERING_SCENARIOS } from "./conformance-numbering"
import { OWNER_SCENARIOS } from "./conformance-owner"
import { PEOPLE_SCENARIOS } from "./conformance-people"
import { DOCUMENT_PERIOD_SCENARIOS } from "./conformance-locked-documents"
import { PERIOD_SCENARIOS } from "./conformance-periods"
import { PIN_SCENARIOS } from "./conformance-pins"
import { PLATFORM_SCENARIOS } from "./conformance-platform"
import { PROFILE_SCENARIOS } from "./conformance-profile"
import { RATE_SCENARIOS } from "./conformance-rates"
import { RECORD_SCENARIOS } from "./conformance-records"
import { RIGHT_SCENARIOS } from "./conformance-rights"
import { ROLE_SCENARIOS } from "./conformance-roles"
import type { ResourceScenario, Scenario } from "./conformance-scenario"
import { SESSION_SCENARIOS } from "./conformance-session"
import { SETTLEMENT_SCENARIOS } from "./conformance-settlements"
import { TOKEN_SCENARIOS } from "./conformance-tokens"
import { TOTAL_SCENARIOS } from "./conformance-totals"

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
  "Останній власник": OWNER_SCENARIOS,
  "«Увійти як…»": IMPERSONATION_SCENARIOS,
  Вебхуки: INTEGRATION_SCENARIOS,
  "Токени API": TOKEN_SCENARIOS,
  "Валюти й курси": RATE_SCENARIOS,
  "Закритий період": PERIOD_SCENARIOS,
} as const satisfies Record<string, readonly Scenario[]>

/** Сценарії, що йдуть для кожного ресурсу драйвера. */
export const RESOURCE_GROUPS = {
  "Компанія запису": COMPANY_RESOURCE_SCENARIOS,
  Список: LIST_SCENARIOS,
  Запис: RECORD_SCENARIOS,
  "Права на запис": RIGHT_SCENARIOS,
  "Посилання на інші записи": RESOURCE_LINK_SCENARIOS,
  Журнал: AUDIT_SCENARIOS,
  "Масові дії": BULK_SCENARIOS,
  Закріплення: PIN_SCENARIOS,
  "Листи й шаблони": MESSAGE_SCENARIOS,
} as const satisfies Record<string, readonly ResourceScenario[]>

/** Сценарії документа: лише для ресурсів з `document` в описі. */
export const DOCUMENT_GROUPS = {
  "Дії документа": DOCUMENT_SCENARIOS,
  "Одночасні дії документа": CONCURRENT_SCENARIOS,
  "Документ на підставі": CREATE_SCENARIOS,
  "Зв'язки документа": LINK_SCENARIOS,
  "Номери документа": NUMBERING_SCENARIOS,
  "Суми документа": TOTAL_SCENARIOS,
  "Документ у валюті": EXCHANGE_SCENARIOS,
  "Документ у закритому періоді": DOCUMENT_PERIOD_SCENARIOS,
  Оплати: SETTLEMENT_SCENARIOS,
  "Кредит-ноти": CREDIT_SCENARIOS,
} as const satisfies Record<string, readonly ResourceScenario[]>

type ScenarioIn<Groups extends Record<string, readonly { id: string }[]>> =
  Groups[keyof Groups][number]["id"]
/** Назви сценаріїв для `skip` драйвера. */
export type ScenarioId =
  | ScenarioIn<typeof SERVER_GROUPS>
  | ScenarioIn<typeof RESOURCE_GROUPS>
  | ScenarioIn<typeof DOCUMENT_GROUPS>
