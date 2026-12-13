import type { MockTrashBin } from "@/registry/lib/mock-trash"
import { createDealsMocks } from "@/registry/modules/B2-deals/mocks"

/** Хто веде угоди й ліди першої компанії демо: по черзі. */
const ZORIANA_SALES = ["u-olena", "u-ivan", "u-marta"] as const

/** Компанія запису № i: десятий — друга компанія. */
const companyOf = (index: number) => (index === 9 ? "kovalenko" : "zoriana")

/** Відповідальний (ADR-0039): у першій компанії — по черзі Олена, Іван і Марта, у другій — Олена. */
const responsibleOf = (index: number, companyId: string | null) =>
  companyId === "zoriana"
    ? (ZORIANA_SALES[index % ZORIANA_SALES.length] ?? null)
    : "u-olena"

/** Клієнти — організації модуля B1 своєї компанії: першої по черзі, другої — ФОП Коваленко має одну. */
const ZORIANA_CLIENTS = ["org-001", "org-002", "org-003", "org-004"] as const
const clientOf = (index: number, companyId: string | null) =>
  companyId === "zoriana"
    ? (ZORIANA_CLIENTS[index % ZORIANA_CLIENTS.length] ?? null)
    : "org-005"

/** Модуль B2 «Ліди й угоди» в демо (ADR-0116): угоди воронки й ліди команди; видалене — у кошик застосунку. */
export function createDemoDeals(bin: MockTrashBin) {
  return createDealsMocks({
    companyOf,
    responsibleOf,
    clientOf,
    trash: { bin },
  })
}
