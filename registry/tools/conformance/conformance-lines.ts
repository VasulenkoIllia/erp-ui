/**
 * Рядки документа для перевірки сум (ADR-0056, ADR-0060): типове тіло нового документа й приклади, на яких
 * сервер помиляється найчастіше. Очікувані суми рахує функція кіта (`lib/document-sums`), а не таблиця тут:
 * правило одне в моках, формах і перевірці.
 */
import type { DocumentBodyLine, DocumentLine } from "@/lib/document-lines"

/** Рядки й знижка документа в тілі запиту. */
export interface DocumentLinesBody {
  readonly lines: readonly DocumentBodyLine[]
  readonly discountPercent: number
  readonly discountAmount: number
}

const tax = (rate: number, included: boolean) => ({
  id: `conformance-tax-${String(rate)}`,
  name: `ПДВ ${String(rate)}%`,
  rate,
  included,
})
export const VAT_ON_TOP = tax(20, false)
const VAT_IN_PRICE = tax(20, true)
const REDUCED_VAT = tax(7, false)

/** Рядок товару: без знижки й податку, поки сценарій не скаже інше. */
export const itemLine = (
  id: string,
  price: string,
  changes: Partial<DocumentLine> = {},
): DocumentLine => ({
  kind: "item",
  id,
  name: `Товар ${id}`,
  itemId: null,
  quantity: "1",
  unit: { id: null, name: "шт" },
  price,
  discountPercent: 0,
  discountAmount: 0,
  tax: null,
  ...changes,
})

/**
 * Типове тіло документа з рядками: усі види рядків. Кількість і ціна — з усіма знаками, тож десяткова колонка
 * бази поверне той самий рядок, а не «1» замість «1.000».
 */
export const DOCUMENT_BODY: DocumentLinesBody = {
  lines: [
    { kind: "section", id: "line-1", title: "Роботи" },
    itemLine("line-2", "100.1234", { quantity: "1.125" }),
    itemLine("line-3", "20.5055", { quantity: "2.505" }),
    { kind: "note", id: "line-4", text: "Примітка до робіт" },
  ],
  discountPercent: 0,
  discountAmount: 0,
}

interface TotalsExample extends DocumentLinesBody {
  readonly title: string
}

const NO_DISCOUNT = { discountPercent: 0, discountAmount: 0 } as const

export const TOTALS_EXAMPLES: readonly TotalsExample[] = [
  {
    title: "половина копійки — вгору, без двійкової похибки",
    ...NO_DISCOUNT,
    lines: [
      itemLine("half", "1.005"),
      itemLine("thin", "0.0145", { quantity: "100" }),
    ],
  },
  {
    title: "знижка рядка відсотком, ПДВ поверх ціни",
    ...NO_DISCOUNT,
    lines: [
      itemLine("percent", "33.33", {
        quantity: "3",
        discountPercent: 7.5,
        tax: VAT_ON_TOP,
      }),
    ],
  },
  {
    title: "знижка рядка сумою — на весь рядок, ПДВ у ціні",
    ...NO_DISCOUNT,
    lines: [
      itemLine("amount", "99.99", {
        quantity: "2.5",
        discountAmount: 1_001,
        tax: VAT_IN_PRICE,
      }),
    ],
  },
  {
    title: "ПДВ округлюється в кожному рядку, а не в підсумку",
    ...NO_DISCOUNT,
    lines: ["a", "b", "c"].map((id) =>
      itemLine(id, "0.33", { tax: VAT_ON_TOP }),
    ),
  },
  {
    title:
      "знижка документа зменшує базу податку, залишок — найдорожчому рядку",
    discountPercent: 0,
    discountAmount: 1_000,
    lines: [
      itemLine("cheap", "10", { tax: VAT_ON_TOP }),
      itemLine("middle", "10.01", { tax: REDUCED_VAT }),
      itemLine("dear", "10.02", { tax: VAT_IN_PRICE }),
    ],
  },
  {
    title:
      "знижка документа відсотком поверх знижок рядків; розділ і нотатка без суми",
    discountPercent: 3.33,
    discountAmount: 0,
    lines: [
      { kind: "section", id: "section", title: "Товари" },
      itemLine("mixed", "17.77", {
        quantity: "1.333",
        discountPercent: 12.5,
        tax: VAT_ON_TOP,
      }),
      itemLine("plain", "0.0099", { quantity: "999" }),
      { kind: "note", id: "note", text: "Без суми" },
    ],
  },
]
