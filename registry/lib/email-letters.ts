/**
 * Службові листи застосунку (PF08, ADR-0128): код входу, відновлення пароля, запрошення й решта листів, які за
 * контрактом кіта надсилає сервер. Тексти — мовами кіта (`lib/email-letter-texts`), вигляд — бренд компанії:
 *
 *   const letter = systemLetter({ kind: "reset", link, expires: { value: 1, unit: "hour" } }, "uk")
 *   renderEmailHtml(letter, emailBrandOf(company)); renderEmailText(letter, emailBrandOf(company))
 *
 * - Без React: сервер на TypeScript імпортує файл як є, сервер іншою мовою бере з нього тексти.
 * - Перелік видів — той самий, що в моків (`MockMessage.kind`). Лист рахунку чи пропозиції службовим не є: його
 *   текст — шаблон компанії (`lib/message-templates`).
 * - Ім'я, назва компанії й пристрій приходять від людей: переноси й керівні символи стають пробілом, тож у тему не
 *   дописати заголовка, а в текст — свого абзацу. HTML екранує `renderEmailHtml`.
 */
import type { EmailContent } from "@/registry/lib/email-html"
import {
  EMAIL_LETTER_TEXTS,
  type LetterText,
} from "@/registry/lib/email-letter-texts"
import { formatDate } from "@/registry/lib/format-core"
import { LOCALES, type Language } from "@/registry/lib/i18n-core"
import {
  richTextFromPlain,
  type RichTextBlock,
  type RichTextDoc,
} from "@/registry/lib/rich-text"

/** Скільки діє код чи посилання: текст складає мова листа («10 хвилин», «10 minutes»). */
export interface LetterExpiry {
  readonly value: number
  readonly unit: "minute" | "hour" | "day"
}

export type SystemLetter =
  /** Вхід без пароля чи другий крок: код, посилання або обидва. */
  | {
      readonly kind: "login"
      readonly code?: string
      readonly link?: string
      readonly expires: LetterExpiry
    }
  /** Новий пароль. */
  | {
      readonly kind: "reset"
      readonly link: string
      readonly expires: LetterExpiry
    }
  /** Запрошення в компанію; `message` — кілька слів від того, хто запросив. */
  | {
      readonly kind: "invite"
      readonly company: string
      readonly inviter: string
      readonly message?: string
      readonly link: string
      readonly expires: LetterExpiry
    }
  /** Підтвердження адреси: реєстрація чи новий email. */
  | {
      readonly kind: "verify"
      readonly code: string
      readonly expires: LetterExpiry
    }
  /** Email змінено: лист на попередню адресу, нова — замаскована. */
  | { readonly kind: "notice"; readonly newEmail: string }
  /** Архів персональних даних готовий. */
  | {
      readonly kind: "export"
      readonly link: string
      readonly expires: LetterExpiry
    }
  /** Вхід із нового пристрою; `at` — мітка часу, `timeZone` — пояс людини. */
  | {
      readonly kind: "new_sign_in"
      readonly device: string
      readonly at: string
      readonly timeZone: string
      readonly link: string
    }
  /** Запит на відновлення доступу прийнято: його розгляне адміністратор. */
  | { readonly kind: "recovery" }
  /** Адміністратор скинув другий крок. */
  | {
      readonly kind: "factors_reset"
      readonly admin: string
      readonly link: string
    }
export type SystemLetterKind = SystemLetter["kind"]

export const SYSTEM_LETTER_KINDS = [
  "login",
  "reset",
  "invite",
  "verify",
  "notice",
  "export",
  "new_sign_in",
  "recovery",
  "factors_reset",
] as const satisfies readonly SystemLetterKind[]

/** Довше ім'я чи назва в листі — уже чужий текст від імені компанії. */
const NAME_MAX_LENGTH = 100

/** Невидимі символи: U+202E розвернув би текст, і лист казав би не те, що написано. */
const withoutHidden = (value: string) => value.replace(/\p{Cf}/gu, "")

const oneLine = (value: string) => {
  const line = withoutHidden(value)
    .replace(/[\p{Cc}\s]+/gu, " ")
    .trim()
  return line.length > NAME_MAX_LENGTH
    ? `${line.slice(0, NAME_MAX_LENGTH).trimEnd()}…`
    : line
}

const expiryText = ({ value, unit }: LetterExpiry, language: Language) =>
  new Intl.NumberFormat(LOCALES[language], {
    style: "unit",
    unit,
    unitDisplay: "long",
  }).format(value)

function textOf(letter: SystemLetter, language: Language): LetterText {
  const texts = EMAIL_LETTER_TEXTS[language]
  switch (letter.kind) {
    case "login":
      return texts.login({ hasCode: Boolean(letter.code) })
    case "reset":
      return texts.reset()
    case "invite":
      return texts.invite({
        company: oneLine(letter.company),
        inviter: oneLine(letter.inviter),
      })
    case "verify":
      return texts.verify()
    case "notice":
      return texts.notice({ email: oneLine(letter.newEmail) })
    case "export":
      return texts.export()
    case "new_sign_in": {
      const { at, timeZone } = letter
      const time = formatDate(at, "dateTime", LOCALES[language], { timeZone })
      return texts.new_sign_in({ device: oneLine(letter.device), time })
    }
    case "recovery":
      return texts.recovery()
    case "factors_reset":
      return texts.factors_reset({ admin: oneLine(letter.admin) })
  }
}

/** Слова того, хто запросив, — цитатою під текстом: видно, що їх написала людина, а не застосунок. */
function bodyOf(lines: readonly string[], quote?: string): RichTextDoc {
  const text = richTextFromPlain(lines.join("\n"))
  const { content } = richTextFromPlain(withoutHidden(quote ?? ""))
  const quoted: readonly RichTextBlock[] = content.length
    ? [{ type: "blockquote", content }]
    : []
  return { type: "doc", content: [...text.content, ...quoted] }
}

/** Вміст службового листа мовою отримувача для `renderEmailHtml` і `renderEmailText`. */
export function systemLetter(
  letter: SystemLetter,
  language: Language,
): EmailContent {
  const { subject, lines, action, note } = textOf(letter, language)
  const expires =
    "expires" in letter
      ? EMAIL_LETTER_TEXTS[language].expires(
          expiryText(letter.expires, language),
        )
      : undefined
  const link = "link" in letter ? letter.link : undefined
  return {
    language,
    subject,
    ...(lines[0] ? { preheader: lines[0] } : {}),
    body: bodyOf(lines, "message" in letter ? letter.message : undefined),
    ...("code" in letter && letter.code ? { code: letter.code } : {}),
    ...(action && link ? { action: { label: action, href: link } } : {}),
    note: [expires, note].filter(Boolean).join(" "),
  }
}
