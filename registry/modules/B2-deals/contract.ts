/**
 * Контракт модуля B2 «Ліди й угоди» (SPEC §14, §17; ADR-0002, ADR-0039, ADR-0116).
 *
 * Ресурси (`/api/v1/<ресурс>`, плоскі параметри списку, відповідь `{ data, total }`):
 * - `leads` — ліди: людина чи компанія, що звернулась (ім'я, назва компанії, телефон, email, джерело), стан,
 *   відповідальний, нотатки.
 * - `deals` — угоди: назва, клієнт (`clientId` — запис ресурсу клієнтів проекту, за замовчуванням `organizations`
 *   модуля B1), стадія (`status`), сума (`amount`), очікувана дата закриття (`closeDate`), відповідальний, опис.
 *   Дошка — `GET /deals?status=<стадія>&sumOf=amount` на колонку з `total` і `sums` (ADR-0100).
 * - Закріплення угорі списку — `PUT`/`DELETE /<ресурс>/:id/pin` (ADR-0024); розмір сторінки й згорнуті колонки
 *   дошки — `/me/list-settings/<ресурс>` (ADR-0100).
 * - Права — `<ресурс>:<дія>`: `read`, `create`, `update`, `delete` (ADR-0014), також `:own` — лише свої записи
 *   (ADR-0039): відповідальний — `responsibleId`, `id` людини з довідника `users`.
 *
 * Одна воронка (ADR-0116): стадії — `new`, `negotiation`, `proposal`, `won`, `lost`, розширення додає свої. Закриті —
 * `won` і `lost`. Дозволених переходів немає: стадію змінює `PATCH` з `version` будь-куди, конфлікт — 409 з `current`.
 *
 * Сума угоди — ціле число мінорних одиниць (ADR-0056) у базовій валюті компанії (`baseCurrency` профілю) чи `null`
 * («не вказано»); поля валюти немає. `clientId` — запис ресурсу клієнтів компанії запиту, інакше 422
 * `clientId: invalid`. Дата закриття — календарний день `РРРР-ММ-ДД` (ADR-0112), прострочення — день компанії.
 *
 * Поля, стадії, стани й джерела розширення проекту (ADR-0020) входять у схему через `dealSchemaFor` і
 * `leadSchemaFor`.
 */
import { z } from "zod"

import { moneyAmountSchema, recordBaseSchema } from "@/lib/api"
import { isCalendarDate } from "@/lib/dates"
import {
  extendSchema,
  type ExtensionField,
  type ExtensionValues,
} from "@/lib/extension-fields-core"
import type { LocalizedText } from "@/lib/localized-text"
import { statusSchema, type ExtensionStatusChanges } from "@/lib/statuses-core"

import { DEFAULT_DEALS_CLIENTS, type DealsClients } from "./resources"

export {
  DEALS,
  DEALS_RESOURCES,
  DEFAULT_DEALS_CLIENTS,
  LEADS,
  type DealsClients,
} from "./resources"

/** Стадії угоди — колонки дошки воронки; розширення додає свої (`statuses`). */
export const DEAL_STATUSES = [
  "new",
  "negotiation",
  "proposal",
  "won",
  "lost",
] as const
export type DealStatus = (typeof DEAL_STATUSES)[number]
/** Стадія нової угоди, якщо форма її не передала. */
export const DEFAULT_DEAL_STATUS: DealStatus = "new"
/** Закриті стадії: решта, зокрема стадії розширення, — угода у воронці (прострочення, «Відкриті»). */
export const CLOSED_DEAL_STATUSES: readonly string[] = ["won", "lost"]
export const isOpenDealStatus = (status: string) =>
  !CLOSED_DEAL_STATUSES.includes(status)

/** Стани ліда; розширення додає свої. */
export const LEAD_STATUSES = [
  "new",
  "in_progress",
  "qualified",
  "disqualified",
] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]
export const DEFAULT_LEAD_STATUS: LeadStatus = "new"
/** Закриті стани ліда: решта — лід у роботі («Відкриті»). */
export const CLOSED_LEAD_STATUSES: readonly string[] = [
  "qualified",
  "disqualified",
]
export const isOpenLeadStatus = (status: string) =>
  !CLOSED_LEAD_STATUSES.includes(status)

/** Джерела ліда модуля; розширення додає, ховає чи перейменовує (`sources`). */
export const LEAD_SOURCES = [
  "website",
  "referral",
  "call",
  "email",
  "social",
  "event",
  "other",
] as const
export type LeadSource = (typeof LEAD_SOURCES)[number]

/** Найдовша назва угоди, ім'я ліда чи назва його компанії: довша — 422 `too_long`. */
export const TITLE_MAX_LENGTH = 200
/** Найдовший опис угоди чи нотатки ліда. */
export const DESCRIPTION_MAX_LENGTH = 10_000
/** Найдовший email (RFC 5321). */
export const EMAIL_MAX_LENGTH = 254
/** Найдовший телефон: E.164 — до 15 цифр і «+». */
export const PHONE_MAX_LENGTH = 16

/** Ключ поля відповідального: той самий у колонці, фільтрі, шапці картки й формі. */
export const RESPONSIBLE_ID = "responsibleId" as const
/** Ключ поля клієнта угоди. */
export const CLIENT_ID = "clientId" as const
/** Ключ джерела ліда. */
export const SOURCE = "source" as const

/** Поле відповідального — запис із довідника `users`, як поле-запис розширення (ADR-0030). */
export const responsibleExtensionField = (label: LocalizedText) =>
  ({
    id: RESPONSIBLE_ID,
    type: "record",
    label,
    resource: "users",
    labelField: "name",
    descriptionField: "email",
  }) satisfies ExtensionField

/** Поле клієнта угоди — запис із ресурсу клієнтів. */
export const clientExtensionField = (
  label: LocalizedText,
  clients: DealsClients = DEFAULT_DEALS_CLIENTS,
) =>
  ({
    id: CLIENT_ID,
    type: "record",
    label,
    resource: clients.resource,
    labelField: clients.labelField,
    ...(clients.descriptionField
      ? { descriptionField: clients.descriptionField }
      : {}),
  }) satisfies ExtensionField

const calendarDay = z.string().refine(isCalendarDate)

/** Поля, що є в кожному записі ресурсу: компанія, закріплення читачем, відповідальний, опис. */
const commonShape = {
  companyId: z.string().nullable().optional(),
  pinned: z.boolean().optional(),
  [RESPONSIBLE_ID]: z.string().nullable().optional(),
  description: z.string().max(DESCRIPTION_MAX_LENGTH).default(""),
}

const dealShape = recordBaseSchema.extend({
  ...commonShape,
  title: z.string().trim().min(1).max(TITLE_MAX_LENGTH),
  /** Клієнт угоди; `null` — ще не вибрано. */
  [CLIENT_ID]: z.string().min(1).nullable().default(null),
  /** Сума в мінорних одиницях базової валюти компанії; `null` — не вказано. */
  amount: moneyAmountSchema.nonnegative().nullable().default(null),
  /** Очікувана дата закриття — календарний день; `null` — не вказано. */
  closeDate: calendarDay.nullable().default(null),
})

const leadShape = recordBaseSchema.extend({
  ...commonShape,
  name: z.string().trim().min(1).max(TITLE_MAX_LENGTH),
  /** Назва компанії, від якої звернення; порожня — приватна особа чи не вказано. */
  organizationName: z.string().max(TITLE_MAX_LENGTH).default(""),
  /** E.164: +380…; порожній — не вказано. */
  phone: z.string().max(PHONE_MAX_LENGTH).default(""),
  email: z.string().max(EMAIL_MAX_LENGTH).default(""),
})

/** Те, що схема угоди бере з розширення проекту: нові поля й стадії. */
export interface DealsSchemaExtension {
  readonly fields?: readonly ExtensionField[]
  readonly statuses?: ExtensionStatusChanges<DealStatus>
}

/** Те, що схема ліда бере з розширення проекту: нові поля, стани й джерела. */
export interface LeadsSchemaExtension {
  readonly fields?: readonly ExtensionField[]
  readonly statuses?: ExtensionStatusChanges<LeadStatus>
  readonly sources?: ExtensionStatusChanges<LeadSource>
}

/** Схема угоди зі стадіями й полями розширення; стадія за замовчуванням — `new`. */
export function dealSchemaFor(extension?: DealsSchemaExtension) {
  return extendSchema(
    dealShape.extend({
      status: statusSchema(DEAL_STATUSES, extension?.statuses).default(
        DEFAULT_DEAL_STATUS,
      ),
    }),
    extension?.fields,
  )
}

/** Схема ліда зі станами, джерелами й полями розширення; стан за замовчуванням — `new`. */
export function leadSchemaFor(extension?: LeadsSchemaExtension) {
  return extendSchema(
    leadShape.extend({
      status: statusSchema(LEAD_STATUSES, extension?.statuses).default(
        DEFAULT_LEAD_STATUS,
      ),
      /** Джерело — ключ модуля чи розширення; `null` — не вказано. */
      [SOURCE]: statusSchema(LEAD_SOURCES, extension?.sources)
        .nullable()
        .default(null),
    }),
    extension?.fields,
  )
}

/** Угода в списку, на дошці й у картці; `status` — стадія модуля чи розширення. */
export type Deal = z.output<typeof dealShape> & {
  status: string
} & ExtensionValues
/** Лід у списку й картці; `status` і `source` — ключі модуля чи розширення. */
export type Lead = z.output<typeof leadShape> & {
  status: string
  source: string | null
} & ExtensionValues
