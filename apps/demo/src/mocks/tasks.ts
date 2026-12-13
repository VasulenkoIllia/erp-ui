import type { MockTrashBin } from "@/registry/lib/mock-trash"
import { createTasksMocks } from "@/registry/modules/I1-tasks/mocks"

/** Хто відповідає за проекти й задачі першої компанії демо: по черзі. */
const ZORIANA_TEAM = ["u-olena", "u-ivan", "u-marta"] as const

/** Компанія проекту № i (і особистої задачі № i): останній проект — друга компанія. */
const companyOf = (index: number) => (index === 5 ? "kovalenko" : "zoriana")

/**
 * Відповідальний запису № i (ADR-0039): у першій компанії — по черзі Олена, Іван і Марта, у другій —
 * Олена (Іван і Марта там не працюють). Так кожен має й свої задачі, і особисті (ADR-0114).
 */
const responsibleOf = (index: number, companyId: string | null) =>
  companyId === "zoriana"
    ? (ZORIANA_TEAM[index % ZORIANA_TEAM.length] ?? null)
    : "u-olena"

/**
 * Модуль I1 «Проекти й задачі» в демо (ADR-0114): шість проектів, задачі в них і особисті задачі кожної
 * людини; видалене — у кошик застосунку.
 */
export function createDemoTasks(bin: MockTrashBin) {
  return createTasksMocks({ companyOf, responsibleOf, trash: { bin } })
}
