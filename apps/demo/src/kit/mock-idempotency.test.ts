import { describe, expect, it } from "vitest"

import { createRequestPrints, filePrint } from "@/registry/lib/mock-idempotency"

/** Ключ ідемпотентності в моках (ADR-0111): те саме тіло — перший результат, інше — 409. */
describe("createRequestPrints", () => {
  const body = {
    requestId: "req-1",
    amount: 1200,
    allocations: [
      { invoiceId: "inv-1", amount: 700 },
      { invoiceId: "inv-2", amount: 500 },
    ],
  }

  it("новий ключ і те саме тіло — не конфлікт", () => {
    const prints = createRequestPrints()
    expect(prints.conflict("k", body)).toBeNull()
    prints.remember("k", body)
    expect(prints.conflict("k", body)).toBeNull()
    expect(prints.conflict("other", { ...body, amount: 1 })).toBeNull()
  })

  it("порядок полів, і вкладених теж, запит іншим не робить", () => {
    const prints = createRequestPrints()
    prints.remember("k", body)
    const reordered = {
      allocations: [
        { amount: 700, invoiceId: "inv-1" },
        { amount: 500, invoiceId: "inv-2" },
      ],
      amount: 1200,
      requestId: "req-1",
    }
    expect(prints.conflict("k", reordered)).toBeNull()
  })

  it("інше значення чи інший порядок елементів списку — 409 request_id_reused", async () => {
    const prints = createRequestPrints()
    prints.remember("k", body)
    const changed = prints.conflict("k", { ...body, amount: 1300 })
    expect(changed?.status).toBe(409)
    expect(await changed?.json()).toMatchObject({ code: "request_id_reused" })
    const swapped = { ...body, allocations: [...body.allocations].reverse() }
    expect(prints.conflict("k", swapped)?.status).toBe(409)
  })

  it("файл: та сама назва, розмір і тип — той самий запит; інший розмір — 409", () => {
    const prints = createRequestPrints()
    const file = new File(["12345"], "act.pdf", { type: "application/pdf" })
    prints.remember("k", filePrint(file))
    const same = new File(["abcde"], "act.pdf", { type: "application/pdf" })
    expect(prints.conflict("k", filePrint(same))).toBeNull()
    const longer = new File(["123456"], "act.pdf", { type: "application/pdf" })
    expect(prints.conflict("k", filePrint(longer))?.status).toBe(409)
  })

  it("запит без тіла має відбиток: наступний із тілом — конфлікт", () => {
    const prints = createRequestPrints()
    prints.remember("k", undefined)
    expect(prints.conflict("k", undefined)).toBeNull()
    expect(prints.conflict("k", body)?.status).toBe(409)
  })

  it("clear забуває відбитки", () => {
    const prints = createRequestPrints()
    prints.remember("k", body)
    prints.clear()
    expect(prints.conflict("k", { ...body, amount: 1 })).toBeNull()
  })
})
