/**
 * Довідники модуля A6 для перевірки бекенду (`tools/conformance`, ADR-0126). Значення не видаляють, лише
 * вимикають (ADR-0047). Типових значень (`dictionary-defaults`) тут немає: це одне налаштування з адресою
 * `current`, його не створюють і не шукають, тож правила списку до нього не застосовні.
 */
import {
  PAYMENT_TERMS,
  paymentTermSchemaFor,
  REASONS,
  reasonSchemaFor,
  SHORT_NAME_MAX,
  TAGS,
  tagSchemaFor,
  TAXES,
  taxSchemaFor,
  UNITS,
  unitSchemaFor,
} from "./contract"

const dictionary = { textField: "name", permanent: true } as const

export const taxProbe = {
  ...dictionary,
  resource: TAXES,
  schema: taxSchemaFor(),
  numberField: "rate",
  create: (name: string) => ({ name, rate: 7, included: true }),
}

export const unitProbe = {
  ...dictionary,
  resource: UNITS,
  schema: unitSchemaFor(),
  create: (name: string) => ({
    name,
    // Скорочення теж не повторюється: беремо випадкове, а не початок назви.
    shortName: crypto.randomUUID().replaceAll("-", "").slice(0, SHORT_NAME_MAX),
    decimals: 2,
  }),
}

export const paymentTermProbe = {
  ...dictionary,
  resource: PAYMENT_TERMS,
  schema: paymentTermSchemaFor(),
  create: (name: string) => ({
    name,
    parts: [{ percent: 100, days: 14, base: "invoice" }],
  }),
}

export const tagProbe = {
  ...dictionary,
  resource: TAGS,
  schema: tagSchemaFor(),
  create: (name: string) => ({ name, tone: "success" }),
}

export const reasonProbe = {
  ...dictionary,
  resource: REASONS,
  schema: reasonSchemaFor(),
  create: (name: string) => ({ name, kind: "other", commentRequired: true }),
}

export const dictionariesConformance = [
  taxProbe,
  unitProbe,
  paymentTermProbe,
  tagProbe,
  reasonProbe,
]
