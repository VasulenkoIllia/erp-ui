import { describe, expect, it } from "vitest"

import { mockLinkErrors } from "@/registry/lib/mock-records"

/** Посилання на запис іншого ресурсу (ADR-0036): клієнт документа — запис компанії запиту. */
const clients = {
  select: ({ id }: Record<string, unknown>, companyId: string | null) =>
    id === "north-client" && companyId === "north" ? [{ id }] : [],
}
const errorsOf = (
  clientId: unknown,
  companyId: string,
  previous?: Record<string, unknown>,
) =>
  mockLinkErrors(
    "clientId",
    clients,
    { clientId },
    { companyId, ...(previous ? { previous } : {}) },
  )

describe("mockLinkErrors", () => {
  it("запис компанії запиту — без помилки, іншої компанії чи невідомий — invalid", () => {
    expect(errorsOf("north-client", "north")).toBeUndefined()
    expect(errorsOf("north-client", "south")).toEqual({ clientId: "invalid" })
    expect(errorsOf("unknown", "north")).toEqual({ clientId: "invalid" })
  })

  it("незмінене значення не перевіряється: документ видаленого клієнта змінюють далі", () => {
    const previous = { clientId: "removed-client" }
    expect(errorsOf("removed-client", "north", previous)).toBeUndefined()
    expect(errorsOf("other", "north", previous)).toEqual({
      clientId: "invalid",
    })
  })

  it("порожнє значення — справа схеми, а не посилання", () => {
    expect(errorsOf(null, "north")).toBeUndefined()
    expect(errorsOf("", "north")).toBeUndefined()
  })
})
