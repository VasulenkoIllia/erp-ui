/**
 * Тип розширення модуля B2 — публічний API модуля (ADR-0020, ADR-0025): несумісна зміна — мажорна версія кіта й
 * розділ «Як оновити розширення» в CHANGELOG.
 *
 * Розширення лежить у файлі проекту `src/extensions/B2-deals.ts(x)` і передається у фабрику
 * `createDealsModule({ extension })`; моки беруть лише дані без компонентів (`fields`, `statuses`, `sources`) —
 * `createDealsMocks({ extension })`. Ключі модуля в `hide`, `move` і `place` — типи нижче: модуль перейменує ключ —
 * TypeScript покаже місце у файлі розширення.
 */
import type {
  ExtensionColumn,
  ExtensionColumnChange,
  ExtensionField,
  ExtensionFilter,
  ExtensionTab,
} from "@/lib/extension-fields"
import type { ExtensionFormChanges } from "@/lib/extension-form"
import type { Keyed, KeyedChanges } from "@/lib/extensions"
import type { ModuleStrings } from "@/lib/i18n-namespaces"
import type { ExtensionStatusChanges } from "@/lib/statuses"
import type {
  ExtensionAction,
  ExtensionAside,
  ExtensionSection,
} from "@/components/templates/object-page"

import type { Deal, DealStatus, Lead, LeadSource, LeadStatus } from "./contract"
import type ukMessages from "./i18n/uk.json"

export type DealColumnId =
  | "pin"
  | "title"
  | "status"
  | "clientId"
  | "amount"
  | "responsibleId"
  | "closeDate"
export type DealFilterId = "clientId" | "responsibleId"
/** Вкладки списку угод: «Відкриті», «Мої», «Виграні», «Програні», «Усі». */
export type DealTabId = "open" | "mine" | "won" | "lost" | "all"
/** Ключові поля шапки картки угоди; `lostReasonId` — причина програшу, лише в програної (ADR-0117). */
export type DealFieldId =
  "clientId" | "amount" | "closeDate" | "responsibleId" | "lostReasonId"
export type DealSectionId = "description"
/** Дії шапки картки угоди; `quote` — «Створити пропозицію», коли фабрика має `quotes` (ADR-0117). */
export type DealActionId = "edit" | "pin" | "delete" | "quote"
/** Поля форми угоди (ключ — ім'я поля запису). */
export type DealFormFieldId =
  | "title"
  | "clientId"
  | "status"
  | "amount"
  | "closeDate"
  | "lostReasonId"
  | "lostComment"
  | "description"
  | "responsibleId"

export type LeadColumnId =
  "pin" | "name" | "organizationName" | "status" | "source" | "responsibleId"
export type LeadFilterId = "source" | "responsibleId"
/** Вкладки списку лідів: «Відкриті», «Мої», «Кваліфіковані», «Відхилені», «Усі». */
export type LeadTabId = "open" | "mine" | "qualified" | "disqualified" | "all"
export type LeadFieldId =
  "organizationName" | "phone" | "email" | "source" | "responsibleId"
/** Секції картки ліда; `conversion` — «Конвертовано» з посиланнями, лише в конвертованого (ADR-0117). */
export type LeadSectionId = "conversion" | "description"
/** Дії шапки картки ліда; `convert` — «Конвертувати» (ADR-0117). */
export type LeadActionId = "edit" | "pin" | "delete" | "convert"
export type LeadFormFieldId =
  | "name"
  | "organizationName"
  | "phone"
  | "email"
  | "source"
  | "status"
  | "description"
  | "responsibleId"

/** Ключі списку сутності. */
interface ListKeys {
  column: string
  filter: string
  tab: string
}

/** Ключі картки й форми сутності. */
interface CardKeys {
  field: string
  section: string
  action: string
  formField: string
}

/** Зміни списку: нові поля, колонки, фільтри панелі й вкладки. */
export interface DealsListChanges<K extends ListKeys> {
  /** Нові поля запису: схема, підписи, значення для моків (`lib/extension-fields`). */
  readonly fields?: readonly ExtensionField[]
  /** Колонки таблиці; нова — з поля розширення, `change` — назва, ширина чи пріоритет колонки модуля. */
  readonly columns?: KeyedChanges<
    ExtensionColumn,
    K["column"],
    ExtensionColumnChange
  >
  /** Фільтри панелі; новий — з поля розширення (список, так/ні, дата). */
  readonly filters?: KeyedChanges<ExtensionFilter, K["filter"]>
  /** Вкладки списку з фільтром даними. */
  readonly tabs?: KeyedChanges<ExtensionTab, K["tab"]>
}

/** Зміни картки й форми: шапка, секції, дії, стрічка, журнал, блокування. */
export interface DealsCardChanges<T, K extends CardKeys> {
  /** Ключові поля шапки; нове — з поля розширення. */
  readonly recordFields?: KeyedChanges<Keyed, K["field"]>
  /** Секції картки — компоненти проекту в слотах. */
  readonly sections?: KeyedChanges<ExtensionSection<T>, K["section"]>
  /** Дії в шапці — компоненти проекту з правом `access`. */
  readonly actions?: KeyedChanges<ExtensionAction<T>, K["action"]>
  /**
   * Стрічка картки замість «Історії»: `timelineModule.aside` модуля N1 чи свій компонент (ADR-0054).
   * Без неї картка не робить запитів стрічки.
   */
  readonly aside?: ExtensionAside<T>
  /** `false` — картка без журналу «Історія»: бекенд не веде журналу змін. */
  readonly history?: boolean
  /** `false` — картка без «Редагує …» (ADR-0051). */
  readonly editLock?: boolean
  /**
   * Форма створення й зміни (`lib/extension-form`): `add` — поле розширення з `fields`, `hide` і `move` — поля
   * модуля, `change` — підпис і підказка поля модуля.
   */
  readonly form?: ExtensionFormChanges<K["formField"]>
}

export interface DealIds {
  column: DealColumnId
  filter: DealFilterId
  tab: DealTabId
  field: DealFieldId
  section: DealSectionId
  action: DealActionId
  formField: DealFormFieldId
}

export interface LeadIds {
  column: LeadColumnId
  filter: LeadFilterId
  tab: LeadTabId
  field: LeadFieldId
  section: LeadSectionId
  action: LeadActionId
  formField: LeadFormFieldId
}

export interface DealListExtension
  extends DealsListChanges<DealIds>, DealsCardChanges<Deal, DealIds> {
  /**
   * Стадії угоди (колонки дошки): додати, сховати з вибору; `change` — підпис, тон чи іконка стадії модуля без
   * заміни. Колонки «Виграно» й «Програно» згорнуті, поки людина не вибрала свого.
   */
  readonly statuses?: ExtensionStatusChanges<DealStatus>
  /**
   * Ймовірність закриття стадії для прогнозу, відсотки 0–100 (ADR-0117): поверх `new` 10, `negotiation` 30,
   * `proposal` 60; стадія без числа — 0, число поза 0–100 зводиться до межі. Сервер проекту рахує прогноз тими самими
   * числами.
   */
  readonly probabilities?: Readonly<Record<string, number>>
}

export interface LeadListExtension
  extends DealsListChanges<LeadIds>, DealsCardChanges<Lead, LeadIds> {
  /** Стани ліда; стан, крім «Кваліфікований» і «Відхилений», вважається відкритим. */
  readonly statuses?: ExtensionStatusChanges<LeadStatus>
  /** Джерела ліда: додати, сховати з вибору, перейменувати (`change`). */
  readonly sources?: ExtensionStatusChanges<LeadSource>
}

/** Рядки модуля (простір імен `B2-deals`, `i18n/uk.json`). */
export type DealsMessages = typeof ukMessages

export interface DealsExtension {
  readonly deals?: DealListExtension
  readonly leads?: LeadListExtension
  /** Перевизначення рядків модуля за ключами `i18n/*.json`, кожною мовою окремо. */
  readonly strings?: ModuleStrings<DealsMessages>
}

/** Те, що беруть моки: дані без компонентів. */
export interface DealsMockExtension {
  readonly deals?: Pick<
    DealListExtension,
    "fields" | "statuses" | "probabilities"
  >
  readonly leads?: Pick<LeadListExtension, "fields" | "statuses" | "sources">
}
