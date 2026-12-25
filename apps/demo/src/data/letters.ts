import type { MessageTemplate } from "@/registry/lib/message-templates"
import { richTextFromPlain, type RichTextDoc } from "@/registry/lib/rich-text"

/** Шаблони листів і готові відповіді першої компанії демо (UI12, ADR-0128). */
const template = (
  id: string,
  fields: Pick<MessageTemplate, "kind" | "name" | "resource" | "language"> & {
    subject?: string
    body: RichTextDoc
  },
): MessageTemplate => ({
  id: `tpl-${id}`,
  version: 1,
  companyId: "zoriana",
  subject: "",
  ...fields,
})

const INVOICE_LETTER: RichTextDoc = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [{ type: "text", text: "Доброго дня, {customer.contact}!" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Надсилаємо рахунок " },
        { type: "text", text: "{number}", marks: [{ type: "bold" }] },
        { type: "text", text: " від {date} на суму " },
        { type: "text", text: "{total}", marks: [{ type: "bold" }] },
        { type: "text", text: "." },
      ],
    },
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "Оплатити його можна до {dueDate} за договором ",
        },
        { type: "text", text: "{contract}." },
      ],
    },
  ],
}

export const createLetterTemplateSeeds = (): MessageTemplate[] => [
  template("invoice", {
    kind: "email",
    name: "Рахунок клієнту",
    resource: "invoices",
    language: "uk",
    subject: "Рахунок {number} від {company.name}",
    body: INVOICE_LETTER,
  }),
  template("invoice-en", {
    kind: "email",
    name: "Invoice, English",
    resource: "invoices",
    language: "en",
    subject: "Invoice {number} from {company.name}",
    body: richTextFromPlain(
      "Hello,\nplease find invoice {number} of {date}. The total is {total}, due by {dueDate}.",
    ),
  }),
  template("thanks", {
    kind: "email",
    name: "Подяка за оплату",
    resource: null,
    language: null,
    subject: "Дякуємо за оплату",
    body: richTextFromPlain(
      "Доброго дня!\nКошти надійшли, дякуємо. Раді працювати з вами.",
    ),
  }),
  template("details", {
    kind: "reply",
    name: "Наші реквізити",
    resource: null,
    language: null,
    body: richTextFromPlain(
      "Реквізити для оплати:\n{company.name}\nIBAN {company.iban}",
    ),
  }),
  template("hours", {
    kind: "reply",
    name: "Години роботи",
    resource: null,
    language: null,
    body: richTextFromPlain(
      "Ми працюємо з понеділка до п'ятниці, з 9:00 до 18:00.",
    ),
  }),
]
