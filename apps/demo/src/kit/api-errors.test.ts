import { z } from "zod"
import { describe, expect, it } from "vitest"

import { API_ERROR_CODES } from "@/registry/lib/api"
import {
  API_ERROR_STATUS,
  CLIENT_ERROR_CODES,
  FIELD_ERROR_CODES,
  fieldErrorCode,
  zodFieldErrors,
} from "@/registry/lib/api-errors"
import { de } from "@/registry/lib/i18n-de"
import { en } from "@/registry/lib/i18n-en"
import { ru } from "@/registry/lib/i18n-ru"
import { uk } from "@/registry/lib/i18n-uk"

/** Перелік кодів помилок (ADR-0111): статуси, один стиль кодів полів, текст zod → код. */

const CODE_STYLE = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/

describe("коди верхнього рівня", () => {
  it("кожен код має статус сервера або його ставить клієнт", () => {
    expect(
      [...Object.keys(API_ERROR_STATUS), ...CLIENT_ERROR_CODES].sort(),
    ).toEqual([...API_ERROR_CODES].sort())
  })

  it("статус — відмова HTTP, код — малі літери й підкреслення", () => {
    for (const [code, status] of Object.entries(API_ERROR_STATUS)) {
      expect(code).toMatch(CODE_STYLE)
      expect(status).toBeGreaterThanOrEqual(400)
      expect(status).toBeLessThan(600)
    }
  })

  it("кожен код має текст чотирма мовами", () => {
    for (const texts of [uk, en, ru, de])
      for (const code of API_ERROR_CODES)
        expect(texts.apiErrors[code], code).toBeTruthy()
  })
})

describe("коди полів", () => {
  it("один стиль написання", () => {
    for (const code of Object.values(FIELD_ERROR_CODES))
      expect(code).toMatch(CODE_STYLE)
  })

  it("попереднє написання читається як чинне, інше — як є", () => {
    expect(fieldErrorCode("tooLong")).toBe("too_long")
    expect(fieldErrorCode("tooLarge")).toBe("too_large")
    expect(fieldErrorCode("excludesCurrent")).toBe("excludes_current")
    expect(fieldErrorCode("too_long")).toBe("too_long")
    expect(fieldErrorCode("period_locked")).toBe("period_locked")
    // Назва з прототипу об'єкта — не старий код.
    expect(fieldErrorCode("constructor")).toBe("constructor")
  })
})

describe("zodFieldErrors", () => {
  const schema = z.object({
    name: z.string().min(1).max(5),
    code: z.string().min(3),
    amount: z.number().min(1).max(100),
    tags: z.array(z.string()).min(1).max(2),
    email: z.email(),
    until: z.string().refine(() => false, { error: "too_far" }),
    lines: z.array(z.object({ quantity: z.number() })),
  })
  const errorsOf = (input: Record<string, unknown>) => {
    const parsed = schema.safeParse(input)
    if (parsed.success) throw new Error("schema must fail")
    return zodFieldErrors(parsed.error, input)
  }
  const valid = {
    name: "Назва",
    code: "abc",
    amount: 5,
    tags: ["a"],
    email: "a@test.example",
    until: "x",
    lines: [{ quantity: 1 }],
  }

  it("незаповнене поле — required: немає, null, порожній рядок, порожній список", () => {
    expect(
      errorsOf({ ...valid, name: "", code: undefined, amount: null, tags: [] }),
    ).toMatchObject({
      name: "required",
      code: "required",
      amount: "required",
      tags: "required",
    })
  })

  it("межі довжини, величини й кількості — свої коди", () => {
    expect(
      errorsOf({
        ...valid,
        name: "Задовга назва",
        code: "ab",
        amount: 500,
        tags: ["a", "b", "c"],
      }),
    ).toMatchObject({
      name: "too_long",
      code: "too_short",
      amount: "too_large",
      tags: "too_many",
    })
    expect(errorsOf({ ...valid, amount: 0 })).toMatchObject({
      amount: "too_small",
    })
  })

  it("хибний формат і тип — invalid, а не текст zod", () => {
    expect(
      errorsOf({ ...valid, email: "не адреса", amount: "п'ять" }),
    ).toMatchObject({ email: "invalid", amount: "invalid" })
  })

  it("код, який задала схема, лишається; шлях вкладеного поля — через крапку", () => {
    expect(
      errorsOf({ ...valid, lines: [{ quantity: 1 }, { quantity: "x" }] }),
    ).toEqual({ until: "too_far", "lines.1.quantity": "invalid" })
  })

  it("без тіла незаповнене поле не відрізнити: invalid", () => {
    const parsed = schema.safeParse({ ...valid, code: undefined })
    if (parsed.success) throw new Error("schema must fail")
    expect(zodFieldErrors(parsed.error)).toMatchObject({ code: "invalid" })
  })

  it("самі пробіли в обов'язковому рядку — required, а не «закоротке»", () => {
    const trimmed = z.object({ name: z.string().trim().min(1) })
    const parsed = trimmed.safeParse({ name: "   " })
    if (parsed.success) throw new Error("schema must fail")
    expect(zodFieldErrors(parsed.error, { name: "   " })).toEqual({
      name: "required",
    })
  })

  it("свій текст схеми з великої літери — не код", () => {
    const worded = z.object({
      name: z.string().refine(() => false, { error: "Required" }),
    })
    const parsed = worded.safeParse({ name: "x" })
    if (parsed.success) throw new Error("schema must fail")
    expect(zodFieldErrors(parsed.error, { name: "x" })).toEqual({
      name: "invalid",
    })
  })

  it("зайвий ключ суворої схеми — unknown_field біля самого ключа", () => {
    const strict = z.strictObject({
      name: z.string(),
      address: z.strictObject({ city: z.string() }),
    })
    const input = {
      name: "a",
      extra: 1,
      address: { city: "Київ", zip: "01001" },
    }
    const parsed = strict.safeParse(input)
    if (parsed.success) throw new Error("schema must fail")
    expect(zodFieldErrors(parsed.error, input)).toEqual({
      extra: "unknown_field",
      "address.zip": "unknown_field",
    })
  })

  it("помилка всього тіла — ключ _", () => {
    const whole = z.object({ a: z.number() }).refine(() => false)
    const parsed = whole.safeParse({ a: 1 })
    if (parsed.success) throw new Error("schema must fail")
    expect(zodFieldErrors(parsed.error, { a: 1 })).toEqual({ _: "invalid" })
  })
})
