/**
 * Мок шаблонів листів і готових відповідей (lib/message-templates, ADR-0128): ресурс `message-templates` на
 * `createResourceHandlers` — права, компанія запиту, версія й 409, сценарії, журнал. Тему листа, порожній текст і
 * повтор назви серед шаблонів виду перевіряє мок, як сервер; текст зберігається після `toRichText`.
 */
import type { LocalizedText } from "@/registry/lib/localized-text"
import {
  MESSAGE_TEMPLATES,
  validMessageTemplateSchema,
  type MessageTemplate,
} from "@/registry/lib/message-templates"
import { createResourceHandlers } from "@/registry/lib/mocks"
import { richTextToPlain } from "@/registry/lib/rich-text"

export interface MessageTemplatesMockOptions {
  /** Шаблони засіву; без них перелік порожній. */
  readonly seeds?: () => MessageTemplate[]
  readonly label?: LocalizedText
  readonly baseUrl?: string
}

export const createMessageTemplateMocks = ({
  seeds = () => [],
  label = { uk: "Шаблони листів", en: "Message templates" },
  baseUrl,
}: MessageTemplatesMockOptions = {}) =>
  createResourceHandlers<MessageTemplate>({
    resource: MESSAGE_TEMPLATES,
    schema: validMessageTemplateSchema,
    data: seeds,
    searchFields: ["name", "subject"],
    label,
    fieldLabels: {
      name: { uk: "Назва", en: "Name" },
      kind: { uk: "Вид", en: "Kind" },
      resource: { uk: "Для записів", en: "For records" },
      language: { uk: "Мова листа", en: "Language" },
      subject: { uk: "Тема", en: "Subject" },
      body: { uk: "Текст", en: "Text" },
    },
    auditValue: { body: (body: unknown) => richTextToPlain(body) || null },
    unique: [["kind", "name"]],
    ...(baseUrl === undefined ? {} : { baseUrl }),
  })
