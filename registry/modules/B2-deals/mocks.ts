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
 * не перевіряє (клієнти — інший модуль): бекенд відповідає 422 `clientId: invalid` на клієнта не своєї компанії. З
 * опцією `trash` (`createTrashMocks` з lib/mock-trash, ADR-0095) видалена угода чи лід іде в кошик.
 */
import {
  extensionAuditOptions,
  withMockValues,
  type ExtensionField,
} from "@/lib/extension-fields"
import type { MockDeniedRule } from "@/lib/mock-scope"
import type { MockTrashBin, MockTrashSeed } from "@/lib/mock-trash"
import { createResourceHandlers, mockRecordTitle } from "@/lib/mocks"
import { withStatusSamples } from "@/lib/statuses-core"

import {
  clientExtensionField,
  DEALS,
  DEALS_RESOURCES,
  dealSchemaFor,
  LEADS,
  leadSchemaFor,
  responsibleExtensionField,
  RESPONSIBLE_ID,
  type Deal,
  type DealsClients,
  type Lead,
} from "./contract"
import type { DealsMockExtension } from "./extension"
import {
  createDealsFixtures,
  type DealsFixtureOptions,
  type DealsFixtures,
} from "./fixtures"

export interface DealsMocksOptions extends DealsFixtureOptions {
  /** Поля, стадії, стани й джерела розширення проекту — дані без компонентів. */
  readonly extension?: DealsMockExtension
  /** Початок адрес API, як у `createResourceHandlers` (за замовчуванням `/api/v1`). */
  readonly baseUrl?: string
  /** Ресурс клієнтів, як у фабриці модуля: назва клієнта в журналі змін. */
  readonly clients?: DealsClients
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
}

const labelOf = (name: string) =>
  DEALS_RESOURCES.find((resource) => resource.name === name)?.label

export function createDealsMocks({
  extension,
  baseUrl,
  clients,
  deniedActions,
  trash,
  ...fixtureOptions
}: DealsMocksOptions = {}) {
  // Свіжі фікстури на кожне скидання моків: записи змінюються на місці (PATCH, закріплення).
  const fixtures = (): DealsFixtures => createDealsFixtures(fixtureOptions)
  const locale = fixtureOptions.locale ?? "uk"
  const responsible = responsibleExtensionField({
    uk: "Відповідальний",
    en: "Responsible",
  })
  // Поля-записи й поля розширення в журналі — підписом, значенням зі списку й назвою запису, а не ключем.
  const auditOf = (fields: readonly ExtensionField[]) =>
    extensionAuditOptions(locale, fields, mockRecordTitle)
  const dealAudit = auditOf([
    responsible,
    clientExtensionField({ uk: "Клієнт", en: "Client" }, clients),
    ...(extension?.deals?.fields ?? []),
  ])
  const leadAudit = auditOf([responsible, ...(extension?.leads?.fields ?? [])])

  const deals = createResourceHandlers({
    resource: DEALS,
    baseUrl,
    schema: dealSchemaFor(extension?.deals),
    data: () =>
      withMockValues(
        withStatusSamples(fixtures().deals, extension?.deals?.statuses),
        extension?.deals?.fields,
      ),
    searchFields: ["title"],
    label: labelOf(DEALS),
    fieldLabels: {
      ...dealAudit.fieldLabels,
      title: { uk: "Назва", en: "Title" },
      status: { uk: "Стадія", en: "Stage" },
      amount: { uk: "Сума", en: "Amount" },
      closeDate: { uk: "Очікуване закриття", en: "Expected close" },
      description: { uk: "Опис", en: "Description" },
    },
    auditValue: dealAudit.auditValue,
    pins: true,
    responsibleField: RESPONSIBLE_ID,
    deniedActions: deniedActions?.deals,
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
    fieldLabels: {
      ...leadAudit.fieldLabels,
      name: { uk: "Ім'я", en: "Name" },
      organizationName: { uk: "Компанія", en: "Company" },
      phone: { uk: "Телефон", en: "Phone" },
      email: { uk: "Email", en: "Email" },
      source: { uk: "Джерело", en: "Source" },
      status: { uk: "Стан", en: "Status" },
      description: { uk: "Нотатки", en: "Notes" },
    },
    auditValue: leadAudit.auditValue,
    pins: true,
    responsibleField: RESPONSIBLE_ID,
    deniedActions: deniedActions?.leads,
    ...(trash
      ? { trash: { bin: trash.bin, deleted: trash.deleted?.leads } }
      : {}),
  })

  return {
    handlers: [...deals.handlers, ...leads.handlers],
    db: { deals: deals.db, leads: leads.db },
  }
}
