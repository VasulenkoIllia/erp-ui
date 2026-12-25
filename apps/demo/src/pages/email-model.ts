import type { EmailContact } from "@/registry/erp/email-recipients"
import { ApiError } from "@/registry/lib/api"
import type { SystemLetter } from "@/registry/lib/email-letters"
import { formatDate, formatMoney } from "@/registry/lib/format-core"
import { LOCALES, type Language } from "@/registry/lib/i18n-core"
import type { LetterVariableGroup } from "@/registry/lib/letter-variables"

import { DEMO_TIME_ZONE } from "@/fixtures"

/** Дані сторінки «Листи» (UI12, PF08, ADR-0128): змінні рахунку, контакти клієнта, приклади службових листів. */

export const LETTER_CONTACTS: readonly EmailContact[] = [
  { name: "Марина Зоря", email: "maryna@zoria.example" },
  { name: "Бухгалтерія «Зоря»", email: "accounting@zoria.example" },
  { name: "Степан Лановий", email: "stepan@zoria.example" },
]

/** Підписи змінних мовою інтерфейсу. */
export type VariableLabel = (
  key:
    | "document"
    | "number"
    | "date"
    | "total"
    | "dueDate"
    | "contract"
    | "customer"
    | "customerName"
    | "customerContact"
    | "company"
    | "companyName"
    | "companyIban",
) => string

/** Змінні рахунку: підписи — мовою інтерфейсу, значення — мовою листа. Договір у записі ще не вказано. */
export const invoiceVariables =
  (label: VariableLabel) =>
  (language: Language): readonly LetterVariableGroup[] => {
    const locale = LOCALES[language]
    return [
      {
        id: "document",
        label: label("document"),
        variables: [
          { key: "number", label: label("number"), value: "РФ-2026-0042" },
          {
            key: "date",
            label: label("date"),
            value: formatDate("2026-11-14", "long", locale),
          },
          {
            key: "total",
            label: label("total"),
            value: formatMoney({ amount: 8_340_000, currency: "UAH" }, locale),
          },
          {
            key: "dueDate",
            label: label("dueDate"),
            value: formatDate("2026-11-28", "long", locale),
          },
          { key: "contract", label: label("contract"), value: "" },
        ],
      },
      {
        id: "customer",
        label: label("customer"),
        variables: [
          {
            key: "customer.name",
            label: label("customerName"),
            value: "ТОВ «Зоря»",
          },
          {
            key: "customer.contact",
            label: label("customerContact"),
            value: "Марино",
          },
        ],
      },
      {
        id: "company",
        label: label("company"),
        variables: [
          {
            key: "company.name",
            label: label("companyName"),
            value: "ТОВ «Зоряна логістика»",
          },
          {
            key: "company.iban",
            label: label("companyIban"),
            value: "UA213223130000026007233566001",
          },
        ],
      },
    ]
  }

const LINK = "https://erp-ui.example"
const HOUR = { value: 1, unit: "hour" } as const

/** По одному листу кожного виду: усі дані вигадані. */
export const SAMPLE_LETTERS: {
  readonly [K in SystemLetter["kind"]]: Extract<
    SystemLetter,
    { readonly kind: K }
  >
} = {
  login: {
    kind: "login",
    code: "482 913",
    link: `${LINK}/login/link`,
    expires: { value: 10, unit: "minute" },
  },
  reset: { kind: "reset", link: `${LINK}/reset`, expires: HOUR },
  invite: {
    kind: "invite",
    company: "ТОВ «Зоряна логістика»",
    inviter: "Олена Коваль",
    message: "Вітаю в команді! Почни з розділу «Задачі».",
    link: `${LINK}/invite`,
    expires: { value: 7, unit: "day" },
  },
  verify: { kind: "verify", code: "120 554", expires: HOUR },
  notice: { kind: "notice", newEmail: "o•••@zoriana.example" },
  export: {
    kind: "export",
    link: `${LINK}/export`,
    expires: { value: 3, unit: "day" },
  },
  new_sign_in: {
    kind: "new_sign_in",
    device: "Chrome, macOS",
    at: "2026-11-14T08:20:00Z",
    timeZone: DEMO_TIME_ZONE,
    link: `${LINK}/settings/security`,
  },
  recovery: { kind: "recovery" },
  factors_reset: {
    kind: "factors_reset",
    admin: "Андрій Мельник",
    link: `${LINK}/login`,
  },
}

/** Скільки «летить» лист демо: стан надсилання видно. */
const SEND_DELAY_MS = 600

/** Поштовий сервер демо: приймає лист або відмовляє. */
export const sendDemoLetter = (isRefused: boolean) =>
  new Promise<void>((resolve, reject) => {
    setTimeout(() => {
      if (isRefused)
        reject(new ApiError(500, { code: "server", message: "Mail" }))
      else resolve()
    }, SEND_DELAY_MS)
  })
