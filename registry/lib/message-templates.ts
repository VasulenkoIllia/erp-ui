/**
 * Шаблони листів і готові відповіді (UI12, ADR-0128): спільні заготовки компанії, які людина підставляє в лист.
 *
 * Контракт (під `/api/v1`, компанія запиту — `X-Company-Id`): ресурс `message-templates` на звичайних адресах
 * ресурсу (ADR-0002).
 * - Права `message-templates:read`, `:create`, `:update`, `:delete`; відповідального в шаблона немає, тож вибору
 *   «Свої / Усі» ці права не мають. Лист із шаблону пише той, хто має `read`.
 * - `kind`: `email` — лист із темою, `reply` — готова відповідь, шматок тексту без теми.
 * - `name` не повторюється серед шаблонів свого виду в компанії: 422 `name: duplicate`.
 * - `resource` — для яких записів шаблон (`invoices`); `null` — для будь-яких. Від нього залежить, які змінні можна
 *   вставити; `language` — мова листа, `null` — мова компанії.
 * - Перелік приймає фільтр `kind`: форма листа й екран шаблонів просять лише свій вид.
 * - `subject` листа обов'язкова, один рядок до 200 символів; у готової відповіді порожня. Після `PATCH` сервер звіряє
 *   запис цілком (`validMessageTemplateSchema`). `body` — документ
 *   `lib/rich-text`, не порожній; сервер зберігає його після `toRichText`: небезпечного посилання чи вузла в
 *   збереженому шаблоні немає.
 * - Мітки `{customer.name}` (`lib/letter-variables`) сервер зберігає як є: перелік змінних знає застосунок. Лист
 *   за шаблоном, який сервер шле сам, із міткою без значення не йде.
 */
import { z } from "zod"

import { listResultSchema, recordBaseSchema } from "@/registry/lib/api"
import { FIELD_ERROR_CODES } from "@/registry/lib/api-errors"
import { emailSubjectSchema } from "@/registry/lib/email"
import type { EndpointMap } from "@/registry/lib/endpoints"
import { LANGUAGES } from "@/registry/lib/i18n-core"
import { isRichTextEmpty, richTextSchema } from "@/registry/lib/rich-text"

export const MESSAGE_TEMPLATES = "message-templates"

export const MESSAGE_TEMPLATE_KINDS = ["email", "reply"] as const
export type MessageTemplateKind = (typeof MESSAGE_TEMPLATE_KINDS)[number]

export const MESSAGE_TEMPLATE_NAME_MAX_LENGTH = 100

export const messageTemplateSchema = recordBaseSchema.extend({
  companyId: z.string().nullable().optional(),
  kind: z.enum(MESSAGE_TEMPLATE_KINDS),
  name: z
    .string()
    .trim()
    .min(1, { error: FIELD_ERROR_CODES.required })
    .max(MESSAGE_TEMPLATE_NAME_MAX_LENGTH, {
      error: FIELD_ERROR_CODES.tooLong,
    }),
  /** Ресурс записів, для яких шаблон: `invoices`; `null` — для будь-яких. */
  resource: z.string().min(1).nullable(),
  /** Мова листа; `null` — мова компанії. */
  language: z.enum(LANGUAGES).nullable(),
  subject: emailSubjectSchema,
  body: richTextSchema.refine((body) => !isRichTextEmpty(body), {
    error: FIELD_ERROR_CODES.required,
  }),
})
export type MessageTemplate = z.output<typeof messageTemplateSchema>

type TemplateSubject = Pick<MessageTemplate, "kind" | "subject">

/** Лист має тему, готова відповідь — ні. */
function checkSubject(
  { kind, subject }: TemplateSubject,
  context: z.core.$RefinementCtx,
) {
  if (Boolean(subject) !== (kind === "email"))
    context.addIssue({
      code: "custom",
      path: ["subject"],
      message: subject ? FIELD_ERROR_CODES.invalid : FIELD_ERROR_CODES.required,
    })
}

/**
 * Те, що перевіряє сервер (моки) перед збереженням: запис цілком, бо `PATCH` теми не каже, лист це чи відповідь.
 */
export const validMessageTemplateSchema =
  messageTemplateSchema.superRefine(checkSubject)

/** Шаблон підходить запису: свій для ресурсу чи для будь-яких. */
export const isTemplateFor = (
  template: Pick<MessageTemplate, "resource">,
  resource: string | null | undefined,
): boolean => template.resource === null || template.resource === resource

const TEMPLATES = `/${MESSAGE_TEMPLATES}`
const TEMPLATES_NORM = "ADR-0128"

/**
 * Адреси шаблонів (перелік — ADR-0109). Екран ходить сюди загальними адресами ресурсу (`createDataProvider`);
 * записи називають схеми тіла й відповіді.
 */
export const MESSAGE_TEMPLATE_ENDPOINTS = {
  list: {
    method: "GET",
    path: TEMPLATES,
    response: listResultSchema(messageTemplateSchema),
    norm: TEMPLATES_NORM,
    errors: ["forbidden", "validation"],
  },
  one: {
    method: "GET",
    path: `${TEMPLATES}/:id`,
    response: messageTemplateSchema,
    norm: TEMPLATES_NORM,
    errors: ["forbidden", "not_found"],
  },
  create: {
    method: "POST",
    path: TEMPLATES,
    request: messageTemplateSchema
      .omit({ id: true, version: true, companyId: true })
      .superRefine(checkSubject),
    response: messageTemplateSchema,
    norm: TEMPLATES_NORM,
    errors: ["forbidden", "validation"],
  },
  update: {
    method: "PATCH",
    path: `${TEMPLATES}/:id`,
    request: messageTemplateSchema
      .omit({ id: true, version: true, companyId: true })
      .partial()
      .extend({ version: z.number().int().min(1) }),
    response: messageTemplateSchema,
    norm: TEMPLATES_NORM,
    errors: ["forbidden", "not_found", "conflict", "validation"],
  },
  remove: {
    method: "DELETE",
    path: `${TEMPLATES}/:id`,
    norm: TEMPLATES_NORM,
    errors: ["forbidden", "not_found"],
  },
} as const satisfies EndpointMap
