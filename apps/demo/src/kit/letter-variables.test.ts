import { describe, expect, it } from "vitest"

import {
  fillLetterBody,
  fillLetterText,
  letterTokenKeys,
  letterTokensIn,
  letterValuesOf,
} from "@/registry/lib/letter-variables"
import {
  richTextFromPlain,
  richTextToPlain,
  toRichText,
  type RichTextDoc,
} from "@/registry/lib/rich-text"

/** Змінні листа (ADR-0128): мітка — звичайний текст, порожнє значення лишає її на місці. */
const VALUES = {
  number: "РФ-7",
  "customer.name": "ТОВ «Зоря»",
  address: "Київ\nвул. Зоряна, 1",
  empty: "",
  blank: "   ",
}

const paragraph = (...content: object[]) =>
  ({ type: "doc", content: [{ type: "paragraph", content }] }) as RichTextDoc

describe("мітки в рядку", () => {
  it.each([
    ["{number}", ["number"]],
    ["{ customer.name }", ["customer.name"]],
    ["{number}{number}", ["number", "number"]],
    ["{ну добре} {} {1a} {a.} {.a} {a b}", []],
    ["{{number}}", ["number"]],
  ])("%s", (text, keys) => {
    expect(letterTokensIn(text).map(({ key }) => key)).toEqual(keys)
  })
})

describe("тема", () => {
  it("підставляє значення одним рядком, порожнє й невідоме лишає міткою", () => {
    expect(
      fillLetterText("{number}, {address}: {empty}{blank}{unknown}", VALUES),
    ).toBe("РФ-7, Київ вул. Зоряна, 1: {empty}{blank}{unknown}")
  })

  it("чужа властивість об'єкта — не значення", () => {
    expect(fillLetterText("{constructor} {toString}", VALUES)).toBe(
      "{constructor} {toString}",
    )
  })

  it("значення з доларом і дужками стає як є й удруге не підставляється", () => {
    expect(
      fillLetterText("{number} {sum}", { number: "{sum}", sum: "$& $1" }),
    ).toBe("{sum} $& $1")
  })
})

describe("текст", () => {
  it("мітка, розрізана оформленням, замінюється цілою, з оформленням початку", () => {
    const filled = fillLetterBody(
      paragraph(
        { type: "text", text: "Рахунок {num", marks: [{ type: "bold" }] },
        { type: "text", text: "ber} готовий" },
      ),
      VALUES,
    )
    expect(filled).toEqual(
      paragraph(
        { type: "text", text: "Рахунок ", marks: [{ type: "bold" }] },
        { type: "text", text: "РФ-7", marks: [{ type: "bold" }] },
        { type: "text", text: " готовий" },
      ),
    )
  })

  it("перенос у значенні — розрив рядка", () => {
    const filled = fillLetterBody(richTextFromPlain("{address}"), VALUES)
    expect(filled.content[0]).toEqual({
      type: "paragraph",
      content: [
        { type: "text", text: "Київ" },
        { type: "hardBreak" },
        { type: "text", text: "вул. Зоряна, 1" },
      ],
    })
  })

  it("працює в списках і цитатах", () => {
    const line = paragraph({ type: "text", text: "{number}" }).content
    const filled = fillLetterBody(
      {
        type: "doc",
        content: [
          {
            type: "bulletList",
            content: [{ type: "listItem", content: line }],
          },
          { type: "blockquote", content: line },
        ],
      },
      VALUES,
    )
    expect(richTextToPlain(filled)).not.toContain("{")
    expect(letterTokenKeys("", filled)).toEqual([])
  })

  it("розрив рядка мітку не проходить", () => {
    const doc = paragraph(
      { type: "text", text: "{num" },
      { type: "hardBreak" },
      { type: "text", text: "ber}" },
    )
    expect(letterTokenKeys("", doc)).toEqual([])
    expect(fillLetterBody(doc, VALUES)).toEqual(doc)
  })
})

describe("посилання", () => {
  const linkTo = (href: string) => ({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Оплатити",
            marks: [{ type: "link", attrs: { href } }],
          },
        ],
      },
    ],
  })

  it.each([
    "https://pay.example/{number}?q=1",
    "https://pay.example/%7Bnumber%7D?q=1",
  ])("мітка в адресі %s видна й замінюється закодованою", (href) => {
    expect(letterTokenKeys("", linkTo(href))).toEqual(["number"])
    const filled = fillLetterBody(linkTo(href), { number: "РФ/7?a" })
    expect(filled).toEqual(
      toRichText(linkTo("https://pay.example/%D0%A0%D0%A4%2F7%3Fa?q=1")),
    )
    expect(letterTokenKeys("", filled)).toEqual([])
  })
})

it("ключі теми й тексту — без повторів, у порядку появи", () => {
  expect(
    letterTokenKeys("{b} {a}", richTextFromPlain("{a} {c.d}\n{b}")),
  ).toEqual(["b", "a", "c.d"])
})

it("значення груп — одним словником", () => {
  const variable = (key: string, value: string) => ({ key, label: key, value })
  expect(
    letterValuesOf([
      { id: "1", label: "1", variables: [variable("a", "1")] },
      { id: "2", label: "2", variables: [variable("b.c", "")] },
    ]),
  ).toEqual({ a: "1", "b.c": "" })
})
