/**
 * Лист людині поза застосунком (UI12, ADR-0128): адреси, межі й тіло запиту надсилання. Без React: ті самі
 * правила беруть форма листа й сервер на TypeScript.
 *
 * - Лист надсилає сервер проекту. Адреси, тему й текст браузер лише пропонує: сервер перевіряє їх цією схемою,
 *   очищає `body` (`toRichText`, ADR-0052) і сам будує HTML листа (`lib/email-html`).
 * - Тема — один рядок: перенос у ній дописав би в лист свій заголовок (`Bcc`).
 * - `requestId` — ключ повтору (ADR-0111): загублена відповідь не надсилає листа двічі.
 */
import { z } from "zod"

import { FIELD_ERROR_CODES } from "@/registry/lib/api-errors"
import { LANGUAGES } from "@/registry/lib/i18n-core"
import { isRichTextEmpty, richTextSchema } from "@/registry/lib/rich-text"

export const EMAIL_SUBJECT_MAX_LENGTH = 200
/** Разом у «Кому», «Копія» й «Прихована копія»: лист людині, а не розсилка. */
export const EMAIL_MAX_RECIPIENTS = 50
/** RFC 5321: довшої адреси пошта не доставляє. */
const EMAIL_ADDRESS_MAX_LENGTH = 254

const CONTROL_CHARS = /\p{Cc}/u

const addressSchema = z.email().max(EMAIL_ADDRESS_MAX_LENGTH)

export const isEmailAddress = (value: string): boolean =>
  addressSchema.safeParse(value).success

/** Та сама скринька в іншому регістрі — не другий отримувач. */
export const sameEmailAddress = (left: string, right: string): boolean =>
  left.toLowerCase() === right.toLowerCase()

export interface ParsedAddresses {
  readonly addresses: readonly string[]
  /** Шматки, що адресами не є: лишаються в полі, а не зникають. */
  readonly rejected: readonly string[]
}

/** «Олена <olena@zoria.example>» → `olena@zoria.example`. */
function addressOf(part: string): string {
  const [, bracketed] = /<([^<>]*)>\s*$/.exec(part) ?? []
  return (bracketed ?? part).trim()
}

/**
 * Адреси з набраного чи вставленого тексту: через кому, крапку з комою, перенос рядка чи пробіл між самими
 * адресами. Кома в імені в лапках («"Коваль, Олена" <olena@…>») адресу не ділить.
 */
export function parseEmailAddresses(text: string): ParsedAddresses {
  const parts = (text.match(/(?:"[^"]*"|[^,;\r\n"]|")+/g) ?? [])
    // «Олена <olena@…> Петро <petro@…>»: після дужки починається наступна людина.
    .flatMap((part) => part.split(/(?<=>)\s+/))
    .flatMap((part) => {
      const words = part.trim().split(/\s+/)
      return words.length > 1 && words.every(isEmailAddress) ? words : [part]
    })
    .map((part) => part.trim())
    .filter(Boolean)
  const addresses: string[] = []
  const rejected: string[] = []
  for (const part of parts) {
    const address = addressOf(part)
    if (!isEmailAddress(address)) rejected.push(part)
    else if (!addresses.some((known) => sameEmailAddress(known, address)))
      addresses.push(address)
  }
  return { addresses, rejected }
}

/** Отримувачі, поки лист пишуть: готові адреси й недописане (чи хибне) поруч. */
export interface EmailRecipientsValue {
  readonly addresses: readonly string[]
  readonly draft: string
}

/** Додати адреси з тексту без повторів; те, що адресою не є, лишається недописаним. */
export function withParsedAddresses(
  value: EmailRecipientsValue,
  text: string,
): EmailRecipientsValue {
  const { addresses, rejected } = parseEmailAddresses(text)
  const added = addresses.filter(
    (address) =>
      !value.addresses.some((known) => sameEmailAddress(known, address)),
  )
  return {
    addresses: [...value.addresses, ...added],
    draft: rejected.join(", "),
  }
}

/** Тема листа й шаблону: один рядок без керівних символів. */
export const emailSubjectSchema = z
  .string()
  .trim()
  .max(EMAIL_SUBJECT_MAX_LENGTH, { error: FIELD_ERROR_CODES.tooLong })
  .refine((subject) => !CONTROL_CHARS.test(subject), {
    error: FIELD_ERROR_CODES.invalid,
  })

const recipientsSchema = z
  .array(addressSchema)
  // Довший список не розбираємо; суму трьох полів рахує `emailInputSchema`.
  .max(EMAIL_MAX_RECIPIENTS, { error: FIELD_ERROR_CODES.tooMany })

const letterSchema = z.object({
  requestId: z.string().min(1),
  to: recipientsSchema.min(1, { error: FIELD_ERROR_CODES.required }),
  cc: recipientsSchema,
  bcc: recipientsSchema,
  subject: emailSubjectSchema.min(1, { error: FIELD_ERROR_CODES.required }),
  /** Готовий текст: значення змінних уже підставлено, підпис дописано. */
  body: richTextSchema.refine((body) => !isRichTextEmpty(body), {
    error: FIELD_ERROR_CODES.required,
  }),
  /** Мова листа: оформлення (`lang`, рядки підвалу) і скрінрідер отримувача. */
  language: z.enum(LANGUAGES),
})

/**
 * Тіло запиту «надіслати лист»: адресу надсилання дає модуль, що показує форму листа. Межа адрес — на всі три поля
 * разом. Свої поля модуля додає `safeExtend`: перевірка межі лишається.
 */
export const emailInputSchema = letterSchema.superRefine(
  ({ to, cc, bcc }, context) => {
    if (to.length + cc.length + bcc.length > EMAIL_MAX_RECIPIENTS)
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: FIELD_ERROR_CODES.tooMany,
      })
  },
)
export type EmailInput = z.output<typeof emailInputSchema>
