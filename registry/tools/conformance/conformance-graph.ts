/**
 * Документ у перевірці (ADR-0126): шлях графом модуля до потрібного стану й правила, спільні для груп про дії,
 * номери, суми й закритий період. Графа набір не знає наперед: його дає опис ресурсу.
 */
import { findTransition, type StatusTransition } from "@/lib/statuses-core"

import type { DocumentProbe, ResourceProbe } from "./conformance-driver"
import {
  ConformanceFailure,
  type AnyRecord,
  type Reply,
} from "./conformance-http"
import type { ResourceBench, Where } from "./conformance-scenario"

export const REASON = "Перевірка бекенду"

/** Опис документа ресурсу; групи документів ідуть лише для ресурсів, які його мають. */
export function documentOf({ probe }: Pick<ResourceBench, "probe">) {
  if (!probe.document)
    throw new ConformanceFailure(`${probe.resource}: опис без \`document\``)
  return probe.document
}

/** Чи є дія в графі: проект міг її сховати, тоді й позначок про неї в записі немає. */
export const hasAction = ({ document }: ResourceProbe, action: string) =>
  document?.transitions.some(({ id }) => id === action) ?? false

/** Чого бракує описові: дії в графі. Для `missing` сценарію. */
export const withoutActions =
  (...actions: readonly string[]) =>
  (probe: ResourceProbe): string | undefined => {
    const absent = actions.filter((action) => !hasAction(probe, action))
    return absent.length
      ? `у графі документа немає дій: ${absent.join(", ")}`
      : undefined
  }

/** Чого бракує описові: ознаки документа (`hasLines`, `isAccounting`…). */
export const withoutTrait =
  (trait: keyof DocumentProbe) =>
  ({ document }: ResourceProbe): string | undefined =>
    document?.[trait] ? undefined : `в описі документа немає \`${trait}\``

/** Чи питає дія причину: проект міг зробити її необов'язковою (ADR-0057). */
export const reasonOf = (bench: ResourceBench, action: string) =>
  documentOf(bench).transitions.find(({ id }) => id === action)?.reason

const reasonFor = ({ reason }: StatusTransition) =>
  reason === "required" ? { reason: REASON } : {}

/** Найкоротший шлях діями зі статусом `to` до стану, з якого дозволено `action`. */
function pathTo(
  { transitions }: DocumentProbe,
  status: string,
  action: string,
): readonly StatusTransition[] | undefined {
  const seen = new Set([status])
  let paths: { status: string; steps: readonly StatusTransition[] }[] = [
    { status, steps: [] },
  ]
  while (paths.length) {
    const found = paths.find((path) =>
      findTransition(transitions, path.status, action),
    )
    if (found) return found.steps
    paths = paths.flatMap((path) =>
      transitions.flatMap((step) => {
        // Сторно лишає статус «Сторновано», з якого вже нічого не роблять: шляхом воно не буває.
        const isWay = step.from.includes(path.status) && step.id !== "reverse"
        if (!isWay || !step.to || seen.has(step.to)) return []
        seen.add(step.to)
        return [{ status: step.to, steps: [...path.steps, step] }]
      }),
    )
  }
  return undefined
}

/** Статуси нового документа: звідти проводять, а де чернетки немає — ті, до яких жодна дія не веде. */
function startsOf({ transitions }: DocumentProbe): readonly string[] {
  const submit = transitions.find(({ id }) => id === "submit")
  if (submit) return submit.from
  const reached = new Set(transitions.map(({ to }) => to))
  return transitions
    .flatMap(({ from }) => from)
    .filter((status) => !reached.has(status))
}

/**
 * Опис лише з діями, до яких граф веде. Проект ховає дію модуля (`hide`, ADR-0057), і з нею стають недосяжні ті, що
 * йшли після неї: без скасування немає й виправленої копії. Масова дія без своєї дії графа — теж.
 */
export function reachableProbe(probe: ResourceProbe): ResourceProbe {
  const { document, bulk } = probe
  if (!document) return probe
  const { pays } = document
  const starts = startsOf(document)
  const transitions = document.transitions.filter(({ id }) =>
    starts.some((status) => pathTo(document, status, id)),
  )
  const known = new Set(["delete", ...transitions.map(({ id }) => id)])
  return {
    ...probe,
    ...(bulk ? { bulk: bulk.filter((action) => known.has(action)) } : {}),
    document: {
      ...document,
      transitions,
      ...(pays ? { pays: reachableProbe(pays) } : {}),
    },
  }
}

/** Документ, з яким можна виконати `action`: виконує дії графа, що до неї ведуть. */
async function broughtTo(
  bench: ResourceBench,
  record: AnyRecord,
  action: string,
): Promise<AnyRecord> {
  const document = documentOf(bench)
  const path = pathTo(document, String(record.status), action)
  if (!path)
    throw new ConformanceFailure(
      `${bench.probe.resource}: граф не веде зі статусу «${String(record.status)}» до дії ${action}`,
    )
  let current = record
  for (const step of path)
    current = await bench.ran(current, step.id, reasonFor(step))
  return current
}

/** Новий документ, з яким уже можна виконати `action`; `extra` — поля тіла поверх опису. */
export const readyFor = async (
  bench: ResourceBench,
  action: string,
  extra?: Readonly<Record<string, unknown>>,
): Promise<AnyRecord> =>
  broughtTo(bench, await bench.created(bench.mark(), extra), action)

/** Новий проведений документ: дію `submit` виконано, або документ таким і створюють. */
export async function submitted(
  bench: ResourceBench,
  extra?: Readonly<Record<string, unknown>>,
  where?: Where,
): Promise<AnyRecord> {
  const record = await bench.created(bench.mark(), extra, where)
  return documentOf(bench).isBornSubmitted
    ? record
    : bench.ran(record, "submit", {}, where)
}

/** Дія з причиною, коли граф її вимагає. */
export function actWithReason(
  bench: ResourceBench,
  record: AnyRecord,
  action: string,
  where?: Where,
): Promise<Reply> {
  const step = documentOf(bench).transitions.find(({ id }) => id === action)
  return bench.act(record, action, step && reasonFor(step), where)
}

/** Рядки виправленої копії чи документа на підставі: ті самі, без `id` і сум, які рахує сервер. */
export function linesOf({ lines }: AnyRecord): unknown {
  if (!Array.isArray(lines)) return undefined
  return lines.map((line: Record<string, unknown>) =>
    Object.fromEntries(
      Object.entries(line).filter(([key]) => key !== "id" && key !== "totals"),
    ),
  )
}

/** Позначки запису: дія → код причини. */
export const denialsOf = (record: AnyRecord | undefined) =>
  (record?.deniedActions ?? {}) as Readonly<Record<string, unknown>>
