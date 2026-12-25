/**
 * Сторож норми прав (`registry/docs/norm/rights.md`, ADR-0127), частина `pnpm check:docs`:
 *   - номери правил `RIGHTS-<розділ>.<пункт>` ідуть підряд і відповідають розділу; кожне правило має рядки
 *     «Сценарії» й «Рішення», а названі ADR існують;
 *   - норма кожного сценарію набору `tools/conformance` — наявне рішення (`ADR-0002`) чи правило; правило називає
 *     його в рядку «Сценарії», а кожен названий там сценарій у наборі є;
 *   - ADR від 0127 каже в шапці, що змінює в нормі: «- Норма прав: RIGHTS-9.1» чи «- Норма прав: не змінює».
 */
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

export const NORM_FILE = "registry/docs/norm/rights.md"
const SCENARIO_DIR = "registry/tools/conformance"
const ADR_DIR = "docs/adr"
/** Перше рішення після появи норми: ранні в ній уже зведено. */
const FIRST_ADR_WITH_NORM = 127

const SECTION = /^## (\d+)\. /
const RULE = /^### RIGHTS-(\d+)\.(\d+)\. \S/
const RULE_ID = /RIGHTS-\d+\.\d+/g
const SCENARIO =
  /\bid: "([a-z][\w.-]*)",\s+title:\s+(?:"[^"]*"|`[^`]*`),\s+norm: "([^"]+)"/g
const SCENARIO_NORM = /^\s+norm:/gm
const ADR_ID = /^ADR-(\d{4})$/
/** Рядок переліку з перенесеним кінцем — один рядок. */
const WRAPPED_LINE = /\n {2}(?=\S)/g
const NOT_CHECKED = "набір не перевіряє"
const ADR_NORM_LINE = /^- Норма прав: (.+)$/m
const ADR_FILE = /^(\d{4})-.+\.md$/

/** Правила норми: номер, сценарії, рішення; разом із помилками будови. */
export function parseNorm(text) {
  const rules = new Map()
  const problems = []
  let section = 0
  let current
  for (const line of text.replaceAll(WRAPPED_LINE, " ").split("\n")) {
    const [, sectionNumber] = SECTION.exec(line) ?? []
    if (sectionNumber) {
      if (Number(sectionNumber) !== section + 1)
        problems.push(`розділ ${sectionNumber} іде після ${String(section)}`)
      section = Number(sectionNumber)
      current = undefined
      continue
    }
    if (line.startsWith("### ")) {
      const [, inSection, item] = RULE.exec(line) ?? []
      if (!item) {
        problems.push(`заголовок правила не «### RIGHTS-N.M. Назва»: ${line}`)
        continue
      }
      const id = `RIGHTS-${inSection}.${item}`
      const last = [...rules.values()].filter(
        (rule) => rule.section === section,
      )
      if (Number(inSection) !== section || Number(item) !== last.length + 1)
        problems.push(
          `${id}: у розділі ${String(section)} чекали RIGHTS-${String(section)}.${String(last.length + 1)}`,
        )
      current = { section, scenarios: null, isUnchecked: false, decisions: [] }
      rules.set(id, current)
    } else if (current && line.startsWith("- Сценарії: ")) {
      current.isUnchecked = line.includes(NOT_CHECKED)
      // Назви в поясненні «не перевіряє (…)» — згадка, а не перевірка.
      current.scenarios = current.isUnchecked
        ? []
        : [...line.matchAll(/`([^`]+)`/g)].map(([, name]) => name)
    } else if (current && line.startsWith("- Рішення: "))
      current.decisions = line.match(/ADR-\d{4}/g) ?? []
  }
  for (const [id, { scenarios, isUnchecked, decisions }] of rules) {
    if (!scenarios || (!scenarios.length && !isUnchecked))
      problems.push(
        `${id}: немає рядка «- Сценарії: …» з назвою чи «${NOT_CHECKED} (чому)»`,
      )
    if (!decisions.length)
      problems.push(`${id}: немає рядка «- Рішення: ADR-…»`)
  }
  return { rules, problems }
}

/** Сценарії з тексту файла набору: назва → норма. */
export function scenariosOf(text) {
  const found = [...text.matchAll(SCENARIO)].map(([, id, norm]) => [id, norm])
  const declared = text.match(SCENARIO_NORM)?.length ?? 0
  if (found.length !== declared)
    throw new Error(
      `знайдено сценаріїв ${String(found.length)}, а рядків norm — ${String(declared)}`,
    )
  return found
}

/** Норма й набір називають одне одного в обидва боки; `adrs` — номери наявних рішень. */
export function linkProblems(rules, scenarios, adrs) {
  const known = new Set(scenarios.map(([id]) => id))
  const missing = [...rules].flatMap(([rule, { scenarios: named }]) =>
    (named ?? [])
      .filter((id) => !known.has(id))
      .map((id) => `${rule}: сценарію ${id} в наборі немає`),
  )
  const unnamed = scenarios.flatMap(([id, norm]) => {
    const [, adr] = ADR_ID.exec(norm) ?? []
    if (adr)
      return adrs.has(adr) ? [] : [`сценарій ${id}: рішення ${norm} немає`]
    const rule = rules.get(norm)
    if (!rule) return [`сценарій ${id}: правила ${norm} в нормі немає`]
    return rule.scenarios?.includes(id)
      ? []
      : [`${norm}: рядок «Сценарії» не називає ${id}`]
  })
  return [...missing, ...unnamed]
}

/** Рішення `number` каже в шапці, які правила змінило. */
export function adrNormProblems(number, text, rules) {
  if (Number(number) < FIRST_ADR_WITH_NORM) return []
  const line = ADR_NORM_LINE.exec(text)?.[1]
  if (!line)
    return [
      `ADR-${number}: немає рядка «- Норма прав: RIGHTS-…» чи «- Норма прав: не змінює»`,
    ]
  const ids = line.match(RULE_ID) ?? []
  if (!ids.length && !line.startsWith("не змінює"))
    return [`ADR-${number}: рядок «Норма прав» не називає правил: ${line}`]
  return ids
    .filter((id) => !rules.has(id))
    .map((id) => `ADR-${number}: правила ${id} в нормі немає`)
}

export function normProblems(root) {
  const read = (file) => readFileSync(path.join(root, file), "utf8")
  const { rules, problems } = parseNorm(read(NORM_FILE))
  const scenarios = readdirSync(path.join(root, SCENARIO_DIR))
    .filter((name) => name.endsWith(".ts"))
    .flatMap((name) => scenariosOf(read(`${SCENARIO_DIR}/${name}`)))
  const adrs = new Map(
    readdirSync(path.join(root, ADR_DIR)).flatMap((name) => {
      const [, number] = ADR_FILE.exec(name) ?? []
      return number ? [[number, name]] : []
    }),
  )
  const unknownDecisions = [...rules].flatMap(([rule, { decisions }]) =>
    decisions
      .filter((adr) => !adrs.has(adr.slice("ADR-".length)))
      .map((adr) => `${rule}: рішення ${adr} немає`),
  )
  return [
    ...problems,
    ...unknownDecisions,
    ...linkProblems(rules, scenarios, adrs),
  ]
    .map((problem) => `${NORM_FILE}: ${problem}`)
    .concat(
      [...adrs].flatMap(([number, name]) =>
        adrNormProblems(number, read(`${ADR_DIR}/${name}`), rules),
      ),
    )
}
