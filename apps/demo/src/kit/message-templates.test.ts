import { describe, expect, it } from "vitest"

import type { LetterVariableGroup } from "@/registry/lib/letter-variables"
import { commonGroups, groupsFor } from "@/registry/lib/message-template-scope"
import {
  MESSAGE_TEMPLATE_ENDPOINTS,
  MESSAGE_TEMPLATES,
} from "@/registry/lib/message-templates"
import { richTextFromPlain } from "@/registry/lib/rich-text"
import { SERVICE_RESOURCES } from "@/registry/lib/roles"

/** Шаблони листів компанії (ADR-0128): що приймає сервер, які змінні має шаблон «Для будь-яких». */
const group = (id: string, ...keys: string[]): LetterVariableGroup => ({
  id,
  label: id,
  variables: keys.map((key) => ({ key, label: key, value: "1" })),
})
const scope = (resource: string, ...groups: LetterVariableGroup[]) => ({
  resource,
  label: resource,
  variables: () => groups,
})

describe("змінні для будь-яких записів", () => {
  const scopes = [
    scope("invoices", group("document", "number"), group("company", "iban")),
    scope("deals", group("company", "iban", "name")),
  ]
  it("лише ті, що є в кожного ресурсу", () => {
    expect(commonGroups(scopes, "uk")).toEqual([group("company", "iban")])
    expect(commonGroups([], "uk")).toEqual([])
  })
  it("неописаний ресурс перевірити ні з чим", () => {
    expect(groupsFor(scopes, "orders", "uk")).toBeNull()
  })
})

it("токен API до шаблонів не ходить: змінений пішов би клієнтам від імені компанії", () => {
  expect(SERVICE_RESOURCES.has(MESSAGE_TEMPLATES)).toBe(true)
})

describe("новий шаблон", () => {
  const { request } = MESSAGE_TEMPLATE_ENDPOINTS.create
  const accepts = (kind: string, subject: string) =>
    request.safeParse({
      kind,
      name: "Подяка",
      resource: null,
      language: null,
      subject,
      body: richTextFromPlain("Дякуємо"),
    }).success

  it.each([
    ["email", "Дякуємо", true],
    ["email", "", false],
    ["reply", "", true],
    ["reply", "Дякуємо", false],
  ])("%s з темою «%s»: %s", (kind, subject, isAccepted) => {
    expect(accepts(kind, subject)).toBe(isAccepted)
  })
})
