/**
 * Одночасні дії над документом (ADR-0111): людина натискає двічі чи двоє натискають разом, а подія одна. Моки кіта
 * однопотокові й самої гонки не відтворюють: правило доводить лише справжній сервер.
 */
import { createFrom, creatingActions } from "./conformance-creates"
import { actWithReason, hasAction, readyFor } from "./conformance-graph"
import {
  expectRule,
  expectSaved,
  expectStatus,
  listOf,
  recordOf,
  type AnyRecord,
  type Reply,
} from "./conformance-http"
import {
  query,
  type ResourceBench,
  type ResourceScenario,
} from "./conformance-scenario"

/** Стільки разів людина натискає кнопку: проходить одне натискання. */
const CONCURRENT_ACTIONS = 5
const CONCURRENT_ROUNDS = 2
const isDenied = ({ status }: Reply) => status === 403 || status === 409

/**
 * Скільки документів із цією назвою в ресурсі. Списку ресурсу, якого немає в драйвері, не прочитати: чи шукає
 * він за назвою, набір не знає.
 */
async function countOf(
  { session, probe }: ResourceBench,
  resource: string,
  text: string,
): Promise<{ reply: Reply; total: number } | undefined> {
  const target =
    resource === probe.resource
      ? probe
      : session.driver.resources.find((item) => item.resource === resource)
  if (!target) {
    session.notes.add(
      `Ресурсу ${resource} у драйвері немає: чи не створює ${probe.resource} зайвих, не перевірено.`,
    )
    return undefined
  }
  const reply = await session.resource(target).list(query({ q: text }))
  expectStatus(reply, 200)
  return { reply, total: listOf(reply).total }
}

/**
 * Одночасні натискання: проходить одне. Самої відмови решті мало: копію чи сторно сервер без транзакції додає
 * раніше, ніж відмовляє, тож документи ще й рахуємо. `target` — ресурс документа, який створює дія.
 */
async function expectOneOf(
  bench: ResourceBench,
  action: string,
  act: (record: AnyRecord) => Promise<Reply>,
  target: string = bench.probe.resource,
): Promise<void> {
  const { resource, textField } = bench.probe
  for (let round = 0; round < CONCURRENT_ROUNDS; round += 1) {
    const record = await readyFor(bench, action)
    const replies = await Promise.all(
      Array.from({ length: CONCURRENT_ACTIONS }, () => act(record)),
    )
    const [done, ...rest] = replies.sort((a, b) => a.status - b.status)
    if (!done) return
    expectSaved(done)
    for (const reply of rest)
      expectRule(
        reply,
        isDenied(reply),
        `відмову 403 чи 409: ${action} вже виконано`,
      )
    // Копія й сторно стоять поруч із першим документом, у тому самому списку.
    const isCopy = target === resource && recordOf(done).id !== record.id
    const expected = isCopy ? 2 : 1
    const found = await countOf(bench, target, String(record[textField]))
    if (found)
      expectRule(
        found.reply,
        found.total === expected,
        `документів ${target} після ${action}: ${String(expected)}`,
      )
  }
}

export const CONCURRENT_SCENARIOS = [
  {
    id: "documents.concurrent",
    title:
      "одночасні однакові дії: одна проходить, другої копії, сторно чи документа на підставі немає",
    norm: "ADR-0111",
    missing: ({ document }) =>
      document?.transitions.length ? undefined : "дій у графі документа немає",
    async run(bench) {
      for (const action of ["submit", "cancel", "amend", "reverse"])
        if (hasAction(bench.probe, action))
          await expectOneOf(bench, action, (record) =>
            actWithReason(bench, record, action),
          )
      for (const { action, created } of creatingActions(bench.probe))
        if (created.isOnce)
          await expectOneOf(
            bench,
            action,
            (record) => createFrom(bench, record, action, created),
            created.resource,
          )
    },
  },
] as const satisfies readonly ResourceScenario[]
