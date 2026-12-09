/**
 * Цілі модуля A4 (ADR-0050): що можна імпортувати й експортувати. Це дані: ресурс, підписи мовами, поля.
 * Модулі кіта ставляться окремо, тож файл не імпортує B1 чи A6, а лише знає їхні ресурси й поля. Ціль
 * без модуля в проекті ховає розширення (`targets.hide`), свої цілі воно додає (`targets.add`).
 *
 * Умови оплати A6 тут немає: частини оплати не лягають на один рядок таблиці. Контакт приходить без
 * організації, зв'язок ставить людина чи проект своїм полем.
 */
import type { RaRecord } from "@/lib/ra-core"

import { localizedText, type LocalizedText } from "@/lib/localized-text"
import type { ExportColumn } from "@/lib/exports"
import {
  cellText,
  type ImportField,
  type ImportFieldType,
  type ImportParsed,
  type ImportTarget,
} from "@/lib/import-rows"
import { normalizePhone, validatePhone } from "@/lib/phone"
import type { SpreadsheetCell } from "@/lib/spreadsheet"

export interface TargetFieldDefinition {
  /** Поле запису. */
  readonly key: string
  readonly label: LocalizedText
  readonly required?: boolean
  /** Типово `text`. */
  readonly type?: ImportFieldType
  readonly options?: readonly {
    readonly value: string
    readonly label: LocalizedText
  }[]
  /** Інші назви колонки, які зіставляються з полем самі. */
  readonly aliases?: readonly string[]
  /** Приклад для шаблону файла. */
  readonly example?: LocalizedText | number | boolean
  /** `phone`: у файлі будь-який запис номера, на сервер іде E.164. */
  readonly format?: "phone"
}

export interface ImportExportTargetDefinition {
  /** Ресурс API: `contacts`. */
  readonly id: string
  readonly label: LocalizedText
  readonly fields: readonly TargetFieldDefinition[]
  /** Поле, за яким шукається наявний запис. Без нього кожен рядок — новий запис. */
  readonly matchField?: string
}

const NAME = { uk: "Назва", en: "Name", ru: "Название", de: "Name" }
const PHONE = { uk: "Телефон", en: "Phone", ru: "Телефон", de: "Telefon" }
const EMAIL = { uk: "Email", en: "Email", ru: "Email", de: "E-Mail" }

const CONTACT_METHODS = [
  {
    key: "phone",
    label: PHONE,
    format: "phone",
    aliases: ["мобільний", "mobile", "tel"],
    example: "+380671234567",
  },
  {
    key: "email",
    label: EMAIL,
    aliases: ["пошта", "mail"],
  },
] as const satisfies readonly TargetFieldDefinition[]

export const CONTACTS_TARGET: ImportExportTargetDefinition = {
  id: "contacts",
  label: { uk: "Контакти", en: "Contacts", ru: "Контакты", de: "Kontakte" },
  matchField: "email",
  fields: [
    {
      key: "name",
      label: { uk: "Ім'я", en: "Name", ru: "Имя", de: "Name" },
      required: true,
      aliases: ["ПІБ", "контакт", "full name", "contact"],
      example: {
        uk: "Олена Коваль",
        en: "Olena Koval",
        ru: "Елена Коваль",
        de: "Olena Koval",
      },
    },
    {
      key: "position",
      label: { uk: "Посада", en: "Position", ru: "Должность", de: "Position" },
      aliases: ["title", "job title"],
      example: {
        uk: "Бухгалтерка",
        en: "Accountant",
        ru: "Бухгалтер",
        de: "Buchhalterin",
      },
    },
    ...CONTACT_METHODS,
  ],
}

export const ORGANIZATIONS_TARGET: ImportExportTargetDefinition = {
  id: "organizations",
  label: {
    uk: "Організації",
    en: "Organizations",
    ru: "Организации",
    de: "Organisationen",
  },
  matchField: "code",
  fields: [
    {
      key: "name",
      label: NAME,
      required: true,
      aliases: ["організація", "компанія", "organization", "company"],
      example: {
        uk: "ТОВ Зоря",
        en: "Zoria LLC",
        ru: "ООО Заря",
        de: "Zoria GmbH",
      },
    },
    {
      key: "type",
      label: { uk: "Тип", en: "Type", ru: "Тип", de: "Typ" },
      required: true,
      type: "enum",
      options: [
        {
          value: "legal",
          label: {
            uk: "Юрособа",
            en: "Legal entity",
            ru: "Юрлицо",
            de: "Juristische Person",
          },
        },
        {
          value: "fop",
          label: {
            uk: "ФОП",
            en: "Sole proprietor",
            ru: "ФЛП",
            de: "Einzelunternehmer (FOP)",
          },
        },
      ],
      example: {
        uk: "Юрособа",
        en: "Legal entity",
        ru: "Юрлицо",
        de: "Juristische Person",
      },
    },
    {
      key: "code",
      label: { uk: "Код", en: "Code", ru: "Код", de: "Code" },
      aliases: ["ЄДРПОУ", "РНОКПП", "ІПН", "tax id"],
      example: "00000000",
    },
    ...CONTACT_METHODS,
    {
      key: "city",
      label: { uk: "Місто", en: "City", ru: "Город", de: "Ort" },
      example: { uk: "Київ", en: "Kyiv", ru: "Киев", de: "Kyjiw" },
    },
  ],
}

export const TAXES_TARGET: ImportExportTargetDefinition = {
  id: "taxes",
  label: { uk: "Податки", en: "Taxes", ru: "Налоги", de: "Steuern" },
  matchField: "name",
  fields: [
    {
      key: "name",
      label: NAME,
      required: true,
      example: { uk: "ПДВ 20%", en: "VAT 20%", ru: "НДС 20%", de: "USt. 20 %" },
    },
    {
      key: "rate",
      label: { uk: "Ставка", en: "Rate", ru: "Ставка", de: "Steuersatz" },
      required: true,
      type: "number",
      example: 20,
    },
    {
      key: "included",
      label: {
        uk: "Уже в ціні",
        en: "Included in price",
        ru: "Уже в цене",
        de: "Im Preis enthalten",
      },
      type: "boolean",
      example: false,
    },
  ],
}

export const UNITS_TARGET: ImportExportTargetDefinition = {
  id: "units",
  label: {
    uk: "Одиниці виміру",
    en: "Units",
    ru: "Единицы измерения",
    de: "Maßeinheiten",
  },
  matchField: "name",
  fields: [
    {
      key: "name",
      label: NAME,
      required: true,
      example: {
        uk: "Кілограм",
        en: "Kilogram",
        ru: "Килограмм",
        de: "Kilogramm",
      },
    },
    {
      key: "shortName",
      label: {
        uk: "Скорочення",
        en: "Short name",
        ru: "Сокращение",
        de: "Kürzel",
      },
      required: true,
      example: { uk: "кг", en: "kg", ru: "кг", de: "kg" },
    },
    {
      key: "decimals",
      label: {
        uk: "Знаків після коми",
        en: "Decimal places",
        ru: "Знаков после запятой",
        de: "Nachkommastellen",
      },
      required: true,
      type: "integer",
      example: 3,
    },
  ],
}

export const TAGS_TARGET: ImportExportTargetDefinition = {
  id: "tags",
  label: { uk: "Теги", en: "Tags", ru: "Теги", de: "Labels" },
  matchField: "name",
  fields: [
    {
      key: "name",
      label: NAME,
      required: true,
      example: "VIP",
    },
    {
      key: "tone",
      label: { uk: "Колір", en: "Colour", ru: "Цвет", de: "Farbe" },
      required: true,
      type: "enum",
      options: [
        {
          value: "neutral",
          label: { uk: "Сірий", en: "Grey", ru: "Серый", de: "Grau" },
        },
        {
          value: "info",
          label: { uk: "Синій", en: "Blue", ru: "Синий", de: "Blau" },
        },
        {
          value: "success",
          label: { uk: "Зелений", en: "Green", ru: "Зелёный", de: "Grün" },
        },
        {
          value: "warning",
          label: { uk: "Жовтий", en: "Yellow", ru: "Жёлтый", de: "Gelb" },
        },
        {
          value: "destructive",
          label: { uk: "Червоний", en: "Red", ru: "Красный", de: "Rot" },
        },
      ],
      example: { uk: "Зелений", en: "Green", ru: "Зелёный", de: "Grün" },
    },
  ],
}

/** Без поля збігу: назва причини не повторюється лише в межах виду, тож одне поле запису не знаходить. */
export const REASONS_TARGET: ImportExportTargetDefinition = {
  id: "reasons",
  label: { uk: "Причини", en: "Reasons", ru: "Причины", de: "Gründe" },
  fields: [
    {
      key: "name",
      label: NAME,
      required: true,
      example: {
        uk: "Клієнт передумав",
        en: "Customer changed their mind",
        ru: "Клиент передумал",
        de: "Kunde hat es sich anders überlegt",
      },
    },
    {
      key: "kind",
      label: {
        uk: "Де застосовується",
        en: "Used for",
        ru: "Где применяется",
        de: "Verwendet für",
      },
      required: true,
      type: "enum",
      options: [
        {
          value: "cancel",
          label: {
            uk: "Скасування",
            en: "Cancellation",
            ru: "Отмена",
            de: "Stornierung",
          },
        },
        {
          value: "reject",
          label: {
            uk: "Відмова",
            en: "Rejection",
            ru: "Отказ",
            de: "Ablehnung",
          },
        },
        {
          value: "return",
          label: {
            uk: "Повернення",
            en: "Return",
            ru: "Возврат",
            de: "Rückgabe",
          },
        },
        {
          value: "other",
          label: { uk: "Інше", en: "Other", ru: "Другое", de: "Sonstiges" },
        },
      ],
      example: {
        uk: "Скасування",
        en: "Cancellation",
        ru: "Отмена",
        de: "Stornierung",
      },
    },
    {
      key: "commentRequired",
      label: {
        uk: "Потрібен коментар",
        en: "Comment required",
        ru: "Нужен комментарий",
        de: "Kommentar erforderlich",
      },
      type: "boolean",
      example: false,
    },
  ],
}

/** Цілі модуля в порядку на сторінці. */
export const MODULE_TARGETS = [
  CONTACTS_TARGET,
  ORGANIZATIONS_TARGET,
  TAXES_TARGET,
  UNITS_TARGET,
  TAGS_TARGET,
  REASONS_TARGET,
] as const

function parsePhone(raw: SpreadsheetCell): ImportParsed {
  const value = normalizePhone(cellText(raw))
  return !value || validatePhone(value) ? { code: "invalid" } : { value }
}

/** Ціль мовою інтерфейсу: те, що бере `ImportWizard`. */
export function localizeTarget(
  { id, label, matchField, fields }: ImportExportTargetDefinition,
  language: string,
): ImportTarget {
  const text = (value: LocalizedText) => localizedText(value, language) ?? ""
  return {
    resource: id,
    label: text(label),
    matchField,
    fields: fields.map(
      ({ format, label: fieldLabel, options, example, ...field }) => ({
        ...field,
        label: text(fieldLabel),
        options: options?.map((option) => ({
          value: option.value,
          label: text(option.label),
        })),
        example:
          typeof example === "string" || typeof example === "object"
            ? text(example)
            : example,
        parse: format === "phone" ? parsePhone : undefined,
      }),
    ),
  }
}

function exportValue(field: ImportField, value: unknown): SpreadsheetCell {
  if (typeof value === "number" || typeof value === "boolean") return value
  if (typeof value !== "string" || value === "") return null
  if (field.type === "date") return new Date(value)
  return field.options?.find((item) => item.value === value)?.label ?? value
}

/** Колонки файла експорту: ті самі назви, що в шаблоні імпорту, тож файл можна завантажити назад. */
export const targetColumns = ({
  fields,
}: ImportTarget): ExportColumn<RaRecord>[] =>
  fields.map((field) => ({
    id: field.key,
    label: field.label,
    value: (record) => exportValue(field, record[field.key]),
  }))
