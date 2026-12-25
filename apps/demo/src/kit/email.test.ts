import { describe, expect, it } from "vitest"

import { PALETTES } from "@/registry/lib/appearance-core"
import {
  EMAIL_MAX_RECIPIENTS,
  EMAIL_SUBJECT_MAX_LENGTH,
  emailInputSchema,
  parseEmailAddresses,
  withParsedAddresses,
} from "@/registry/lib/email"
import { EMAIL_COLORS } from "@/registry/lib/email-colors"
import {
  emailBrandOf,
  emailLogoUrl,
  renderEmailHtml,
  renderEmailText,
  type EmailContent,
} from "@/registry/lib/email-html"
import {
  SYSTEM_LETTER_KINDS,
  systemLetter,
  type SystemLetter,
} from "@/registry/lib/email-letters"
import { LANGUAGES } from "@/registry/lib/i18n-core"
import { richTextFromPlain, toRichText } from "@/registry/lib/rich-text"

import { HOSTILE_NOTE } from "@/data/rich-text"
import { SAMPLE_LETTERS } from "@/pages/email-model"

/** Лист людині поза застосунком (ADR-0128): адреси, тіло запиту, HTML у бренді, службові листи. */
const BRAND = { companyName: "ТОВ «Зоря» & Ко", footer: ["Київ <центр>"] }
const letterOf = (fields: Partial<EmailContent> = {}): EmailContent => ({
  language: "uk",
  subject: "Рахунок",
  body: "Доброго дня",
  ...fields,
})
const parsed = (html: string) =>
  new DOMParser().parseFromString(html, "text/html")

describe("адреси з тексту", () => {
  it.each([
    ["a@b.example, c@d.example;e@f.example", 3, 0],
    ["a@b.example c@d.example\nA@B.example", 2, 0],
    ['"Коваль, Олена" <olena@b.example>, Іван <ivan@b.example>', 2, 0],
    ["Олена <olena@b.example> Петро <petro@b.example>", 2, 0],
    ["не адреса, a@b.example", 1, 1],
    ["a@b, @b.example, a@", 0, 3],
    ["", 0, 0],
  ])("%s", (text, addresses, rejected) => {
    const result = parseEmailAddresses(text)
    expect(result.addresses).toHaveLength(addresses)
    expect(result.rejected).toHaveLength(rejected)
  })

  it("другий раз та сама скринька не додається, хибне лишається в полі", () => {
    expect(
      withParsedAddresses(
        { addresses: ["a@b.example"], draft: "" },
        "A@b.example, новий",
      ),
    ).toEqual({ addresses: ["a@b.example"], draft: "новий" })
  })
})

const addresses = (length: number) =>
  Array.from({ length }, (_, index) => `a${String(index)}@b.example`)

describe("тіло запиту", () => {
  const INPUT = {
    requestId: "r-1",
    to: ["a@b.example"],
    cc: [],
    bcc: [],
    subject: "Рахунок",
    body: richTextFromPlain("Доброго дня"),
    language: "uk",
  }
  it("приймає лист", () => {
    expect(emailInputSchema.safeParse(INPUT).success).toBe(true)
  })
  it.each([
    ["без отримувачів", { to: [] }],
    ["заголовок у темі", { subject: "Рахунок\r\nBcc: x@y.example" }],
    ["порожня тема", { subject: " " }],
    ["порожній текст", { body: richTextFromPlain(" ") }],
    [
      "забагато адрес",
      {
        to: addresses(EMAIL_MAX_RECIPIENTS + 1),
      },
    ],
    [
      "забагато адрес у трьох полях разом",
      {
        to: addresses(EMAIL_MAX_RECIPIENTS - 1),
        cc: ["c@b.example"],
        bcc: ["d@b.example"],
      },
    ],
    ["перенос в адресі", { to: ["a@b.example\r\nBcc: x@y.example"] }],
  ])("%s — відмова", (_name, change) => {
    expect(emailInputSchema.safeParse({ ...INPUT, ...change }).success).toBe(
      false,
    )
  })
})

describe("HTML листа", () => {
  it("текст, назва й підвал — екрановані, скриптів і обробників немає", () => {
    const html = renderEmailHtml(
      letterOf({
        subject: "</title><script>alert(1)</script>",
        body: "<img src=x onerror=alert(1)>",
        preheader: "<b>",
        code: "<i>1</i>",
        note: '"><script>',
      }),
      { ...BRAND, companyName: "<script>alert(1)</script>" },
    )
    const page = parsed(html)
    expect(page.querySelectorAll("script, img, i, b")).toHaveLength(0)
    expect(page.title).toBe("</title><script>alert(1)</script>")
    expect(page.body.textContent).toContain("<img src=x onerror=alert(1)>")
  })

  it("чужий документ: лишаються лише безпечні посилання", () => {
    const page = parsed(
      renderEmailHtml(letterOf({ body: HOSTILE_NOTE }), BRAND),
    )
    for (const link of page.querySelectorAll("a"))
      expect(link.getAttribute("href")).toMatch(/^(https?:|mailto:|tel:)/)
  })

  it("кнопка з небезпечною адресою зникає", () => {
    const action = { label: "Відкрити", href: "javascript:alert(1)" }
    const html = renderEmailHtml(letterOf({ action }), BRAND)
    expect(html).not.toContain("javascript:")
    expect(html).not.toContain("Відкрити")
    expect(renderEmailText(letterOf({ action }), BRAND)).not.toContain(
      "Відкрити",
    )
  })

  it.each(PALETTES)("палітра %s: кнопка її кольором", (palette) => {
    const html = renderEmailHtml(
      letterOf({ action: { label: "Так", href: "https://a.example/" } }),
      { ...BRAND, palette },
    )
    expect(html).toContain(`bgcolor="${EMAIL_COLORS[palette].primary}"`)
  })

  it("простий текст має ту саму адресу, код і підвал", () => {
    const text = renderEmailText(
      letterOf({
        body: toRichText("Раз\nДва"),
        code: "123 456",
        action: { label: "Відкрити", href: "https://a.example/x" },
        note: "Діє годину",
      }),
      BRAND,
    )
    expect(text).toBe(
      "Раз\n\nДва\n\n123 456\n\nВідкрити: https://a.example/x\n\nДіє годину\n\nКиїв <центр>",
    )
  })
})

it("простий текст: адреса посилання — раз, навіть коли його текст розрізано", () => {
  const link = { type: "link", attrs: { href: "https://a.example/7" } }
  const body = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Дивіться " },
          { type: "text", text: "рахунок ", marks: [link] },
          { type: "text", text: "РФ-7", marks: [{ type: "bold" }, link] },
          { type: "text", text: "." },
        ],
      },
    ],
  }
  const text = renderEmailText(letterOf({ body }), BRAND)
  expect(text.split("\n")[0]).toBe(
    "Дивіться рахунок РФ-7 (https://a.example/7).",
  )
})

describe("логотип", () => {
  it.each([
    ["https://cdn.example/logo.png", true],
    ["cid:logo", true],
    ["data:image/png;base64,AAAA", true],
    ["http://cdn.example/logo.png", false],
    ["https://cdn.example/logo.svg", false],
    ["data:image/svg+xml;base64,AAAA", false],
    ["/logo.png", false],
    ["javascript:alert(1)", false],
    [null, false],
  ])("%s", (value, isShown) => {
    expect(emailLogoUrl(value) !== null).toBe(isShown)
  })

  it("профіль компанії: порожніх рядків підвалу немає", () => {
    const brand = emailBrandOf({
      name: "Зоря",
      legalName: "ТОВ «Зоря»",
      logoUrl: null,
      email: "a@b.example",
    })
    expect(brand).toEqual({
      companyName: "Зоря",
      logoUrl: null,
      palette: null,
      footer: ["ТОВ «Зоря»", "a@b.example"],
    })
  })
})

describe("службові листи", () => {
  const all = SYSTEM_LETTER_KINDS.flatMap((kind) =>
    LANGUAGES.map((language) => ({ kind, language })),
  )
  it.each(all)("$kind, $language: тема й текст цілі", ({ kind, language }) => {
    const letter = systemLetter(SAMPLE_LETTERS[kind], language)
    const text = `${letter.subject}\n${renderEmailText(letter, BRAND)}`
    expect(letter.subject).not.toBe("")
    expect(letter.subject).not.toMatch(/[\r\n]/)
    expect(text).not.toMatch(/undefined|null|\[object|\{\{|[—–]/)
    const sample: SystemLetter = SAMPLE_LETTERS[kind]
    if ("link" in sample && sample.link) expect(text).toContain(sample.link)
    if ("code" in sample && sample.code) expect(text).toContain(sample.code)
  })

  it("перенос у назві компанії не ламає теми", () => {
    const { subject } = systemLetter(
      { ...SAMPLE_LETTERS.invite, company: "Зоря\r\nBcc: x@y.example" },
      "uk",
    )
    expect(subject).not.toMatch(/[\r\n]/)
  })

  it("ім'я не розвертає тексту й не стає довгим повідомленням", () => {
    const { subject } = systemLetter(
      {
        ...SAMPLE_LETTERS.invite,
        company: `Зоря\u202e${"виграш ".repeat(100)}`,
      },
      "uk",
    )
    expect(subject).not.toContain("\u202e")
    expect(subject.length).toBeLessThan(EMAIL_SUBJECT_MAX_LENGTH)
  })
})
