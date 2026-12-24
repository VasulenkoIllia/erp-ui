/**
 * Моки модуля B2 на MSW (ADR-0002, ADR-0003, ADR-0116): угоди й ліди з закріпленням, «своїми» записами на правах
 * `:own` (ADR-0039), версією запису (409 з `current`) і сумами колонок дошки (`sumOf=amount`). Сценарії `success`,
 * `error`, `empty`, `slow`, `conflict`, `forbidden`, `offline` — для кожного ресурсу окремо (`lib/mock-scenarios`,
 * панель розробника), права — `<ресурс>:<дія>` поточного користувача моків.
 *
 *   const deals = createDealsMocks({ extension: dealsMockExtension, trash: { bin: trash.bin } })
 *   setupWorker(...platform, ...deals.handlers)
 *
 * Поля, стадії, стани й джерела розширення проекту (`DealsMockExtension`) — у схемі й у фікстурах. Клієнта угоди мок
 * перевіряє з опцією `clientRecords` (клієнти — інший модуль): клієнт не своєї компанії — 422 `clientId: invalid`. З
 * опцією `trash` (`createTrashMocks` з lib/mock-trash, ADR-0095) видалена угода чи лід іде в кошик.
 *
 * ADR-0117: угода в «Програно» потребує причини (з `reasons` — ще й виду `lostReasonKind`, активної, з коментарем,
 * коли причина його вимагає); прогноз `GET /deals/forecast` — завжди; конвертація ліда — з опцією `conversion` (цілі
 * контактів і клієнтів, `leadConversionTarget`), пропозиція з угоди — з опцією `quotes` (`mockCreatedDocument` зі
 * сховищем пропозицій модуля B3).
 */
import {
  extensionAuditOptions,
  withMockValues,
  type ExtensionField,
} from "@/lib/extension-fields"
import type { MockDeniedRule } from "@/lib/mock-scope"
import type { MockTrashBin, MockTrashSeed } from "@/lib/mock-trash"
import { mockCompanyToday } from "@/lib/mock-company"
import {
  mockLinkErrors,
  mockListFields,
  type MockLinkTarget,
} from "@/lib/mock-records"
import type { MockCreatedDocument } from "@/lib/mock-transitions"
import type { CalendarDate } from "@/lib/dates"
import {
  createResourceHandlers,
  mockRecordTitle,
  type MockResourceDb,
} from "@/lib/mocks"
import {
  RECORD_DENIAL_REASONS,
  type RecordDeniedActions,
} from "@/lib/record-access"
import { withStatusSamples } from "@/lib/statuses-core"

import {
  CLIENT_ID,
  clientExtensionField,
  DEAL_SERVER_FIELDS,
  DEALS,
  DEALS_RESOURCES,
  dealSchemaFor,
  DEFAULT_LOST_REASON_KIND,
  LEAD_SERVER_FIELDS,
  LEADS,
  leadSchemaFor,
  responsibleExtensionField,
  RESPONSIBLE_ID,
  CONVERT_LEAD,
  type Deal,
  type DealsClients,
  type Lead,
} from "./contract"
import type { DealsMockExtension } from "./extension"
import {
  createDealsFixtures,
  type DealsFixtureOptions,
  type DealsFixtures,
  type FixtureLocale,
} from "./fixtures"
import { stageProbabilities } from "./forecast-rules"
import {
  createLeadConversionHandler,
  type LeadConversionMocks,
} from "./mock-conversion"
import {
  clearStaleLostReason,
  createDealQuoteHandler,
  dealQuoteDenials,
  lostReasonErrors,
  type DealsMockReasons,
} from "./mock-deal-rules"
import { createForecastHandler } from "./mock-forecast"

export {
  leadConversionTarget,
  type LeadConversionContext,
  type LeadConversionMocks,
  type LeadConversionTarget,
} from "./mock-conversion"
export type { DealsMockReason, DealsMockReasons } from "./mock-deal-rules"

export interface DealsMocksOptions extends DealsFixtureOptions {
  /** Поля, стадії, стани й джерела розширення проекту — дані без компонентів. */
  readonly extension?: DealsMockExtension
  /** Початок адрес API, як у `createResourceHandlers` (за замовчуванням `/api/v1`). */
  readonly baseUrl?: string
  /** Ресурс клієнтів, як у фабриці модуля: назва клієнта в журналі змін. */
  readonly clients?: DealsClients
  /**
   * Клієнти застосунку (`contacts.db.organizations` моків B1): угода з клієнтом іншої компанії — 422
   * `clientId: invalid`. Без них мок клієнта не перевіряє.
   */
  readonly clientRecords?: MockLinkTarget
  /** Свої заборони проекту на записі (`deniedActions`, ADR-0037): код зі своєю причиною. */
  readonly deniedActions?: {
    readonly deals?: MockDeniedRule<Deal>
    readonly leads?: MockDeniedRule<Lead>
  }
  /**
   * Кошик застосунку (`createTrashMocks(...).bin`): видалена угода чи лід — у кошик; `deleted` — записи засіву, що
   * лежать у кошику з першого запиту (демо).
   */
  readonly trash?: {
    readonly bin: MockTrashBin
    readonly deleted?: {
      readonly deals?: readonly MockTrashSeed[]
      readonly leads?: readonly MockTrashSeed[]
    }
  }
  /** Вид причин програшу, як у фабриці модуля; за замовчуванням `reject`. */
  readonly lostReasonKind?: string
  /** Довідник причин A6 (демо — `dictionaries.db.reasons`): без нього мок перевіряє лише, що причина є. */
  readonly reasons?: DealsMockReasons
  /** Цілі конвертації ліда (ADR-0117): контакти й клієнти; без опції `POST /leads/conversions` немає. */
  readonly conversion?: LeadConversionMocks
  /** Пропозиція з угоди (ADR-0117): `mockCreatedDocument` зі сховищем пропозицій B3; без опції адреси немає. */
  readonly quotes?: MockCreatedDocument<Deal>
}

const labelOf = (name: string) =>
  DEALS_RESOURCES.find((resource) => resource.name === name)?.label

/** Поля модуля в журналі змін — підписом, а не ключем. */
const DEAL_FIELD_LABELS = {
  title: { uk: "Назва", en: "Title" },
  status: { uk: "Стадія", en: "Stage" },
  amount: { uk: "Сума", en: "Amount" },
  closeDate: { uk: "Очікуване закриття", en: "Expected close" },
  description: { uk: "Опис", en: "Description" },
  lostReasonId: { uk: "Причина програшу", en: "Loss reason" },
  lostComment: { uk: "Коментар до причини", en: "Reason comment" },
}
const LEAD_FIELD_LABELS = {
  name: { uk: "Ім'я", en: "Name" },
  organizationName: { uk: "Компанія", en: "Company" },
  phone: { uk: "Телефон", en: "Phone" },
  email: { uk: "Email", en: "Email" },
  source: { uk: "Джерело", en: "Source" },
  status: { uk: "Стан", en: "Status" },
  description: { uk: "Нотатки", en: "Notes" },
}

/** Позначки модуля разом зі своїми заборонами проекту; порожньо — `undefined`. */
function withDenials(
  module: RecordDeniedActions,
  project: RecordDeniedActions | undefined,
): RecordDeniedActions | undefined {
  const denied = { ...module, ...project }
  return Object.keys(denied).length ? denied : undefined
}

/** Поля-записи й поля розширення в журналі — підписом, значенням зі списку й назвою запису, а не ключем. */
function auditsOf(
  locale: FixtureLocale,
  clients: DealsClients | undefined,
  extension: DealsMockExtension | undefined,
) {
  const responsible = responsibleExtensionField({
    uk: "Відповідальний",
    en: "Responsible",
  })
  const auditOf = (fields: readonly ExtensionField[]) =>
    extensionAuditOptions(locale, fields, mockRecordTitle)
  return {
    deals: auditOf([
      responsible,
      clientExtensionField({ uk: "Клієнт", en: "Client" }, clients),
      ...(extension?.deals?.fields ?? []),
    ]),
    leads: auditOf([responsible, ...(extension?.leads?.fields ?? [])]),
  }
}

/**
 * Свої адреси модуля (ADR-0117) — перед загальними: `/deals/forecast` інакше взяв би обробник запису `/deals/:id`.
 * Прогноз — завжди, пропозиція — з `quotes`, конвертація — з `conversion`.
 */
function ownHandlers({
  baseUrl,
  deals,
  leads,
  dealSchema,
  probabilities,
  today,
  quotes,
  conversion,
}: {
  readonly baseUrl: string | undefined
  readonly deals: MockResourceDb<Deal>
  readonly leads: MockResourceDb<Lead>
  readonly dealSchema: ReturnType<typeof dealSchemaFor>
  readonly probabilities: Readonly<Record<string, number>> | undefined
  readonly today: (companyId: string | null) => CalendarDate
  readonly quotes: MockCreatedDocument<Deal> | undefined
  readonly conversion: LeadConversionMocks | undefined
}) {
  return [
    createForecastHandler({
      baseUrl,
      db: deals,
      fields: mockListFields(dealSchema),
      probabilities: stageProbabilities(probabilities),
      today,
    }),
    ...(quotes ? [createDealQuoteHandler({ baseUrl, db: deals, quotes })] : []),
    ...(conversion
      ? [
          createLeadConversionHandler({
            baseUrl,
            leads,
            deals,
            targets: conversion,
          }),
        ]
      : []),
  ]
}

export function createDealsMocks({
  extension,
  baseUrl,
  clients,
  clientRecords,
  deniedActions,
  trash,
  lostReasonKind = DEFAULT_LOST_REASON_KIND,
  reasons,
  conversion,
  quotes,
  ...fixtureOptions
}: DealsMocksOptions = {}) {
  // Свіжі фікстури на кожне скидання моків: записи змінюються на місці (PATCH, закріплення).
  const fixtures = (): DealsFixtures => createDealsFixtures(fixtureOptions)
  const audits = auditsOf(fixtureOptions.locale ?? "uk", clients, extension)

  const dealSchema = dealSchemaFor(extension?.deals)
  const deals = createResourceHandlers({
    resource: DEALS,
    baseUrl,
    schema: dealSchema,
    data: () =>
      withMockValues(
        withStatusSamples(fixtures().deals, extension?.deals?.statuses),
        extension?.deals?.fields,
      ),
    searchFields: ["title"],
    label: labelOf(DEALS),
    fieldLabels: { ...audits.deals.fieldLabels, ...DEAL_FIELD_LABELS },
    auditValue: audits.deals.auditValue,
    pins: true,
    responsibleField: RESPONSIBLE_ID,
    serverFields: DEAL_SERVER_FIELDS,
    deniedActions: (actor, deal) =>
      withDenials(
        dealQuoteDenials(deal) ?? {},
        deniedActions?.deals?.(actor, deal),
      ),
    validateWrite: (next, write) =>
      (clientRecords
        ? mockLinkErrors(CLIENT_ID, clientRecords, next, write)
        : undefined) ??
      lostReasonErrors(next, write, { kind: lostReasonKind, reasons }),
    afterWrite: (deal) => {
      clearStaleLostReason(deals.db, deal)
    },
    ...(trash
      ? { trash: { bin: trash.bin, deleted: trash.deleted?.deals } }
      : {}),
  })

  const leads = createResourceHandlers({
    resource: LEADS,
    baseUrl,
    schema: leadSchemaFor(extension?.leads),
    data: () =>
      withMockValues(
        withStatusSamples(fixtures().leads, extension?.leads?.statuses),
        extension?.leads?.fields,
      ),
    searchFields: ["name", "organizationName"],
    label: labelOf(LEADS),
    fieldLabels: { ...audits.leads.fieldLabels, ...LEAD_FIELD_LABELS },
    auditValue: audits.leads.auditValue,
    pins: true,
    responsibleField: RESPONSIBLE_ID,
    serverFields: LEAD_SERVER_FIELDS,
    // Конвертований лід удруге не конвертують (ADR-0117).
    deniedActions: (actor, lead) =>
      withDenials(
        lead.convertedAt
          ? { [CONVERT_LEAD]: RECORD_DENIAL_REASONS.linked }
          : {},
        deniedActions?.leads?.(actor, lead),
      ),
    ...(trash
      ? { trash: { bin: trash.bin, deleted: trash.deleted?.leads } }
      : {}),
  })

  const own = ownHandlers({
    baseUrl,
    deals: deals.db,
    leads: leads.db,
    dealSchema,
    probabilities: extension?.deals?.probabilities,
    today: (companyId) => fixtureOptions.today ?? mockCompanyToday(companyId),
    quotes,
    conversion,
  })

  return {
    handlers: [...own, ...deals.handlers, ...leads.handlers],
    db: { deals: deals.db, leads: leads.db },
  }
}
