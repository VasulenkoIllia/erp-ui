import assert from "node:assert/strict"
import { test } from "node:test"

import {
  adrNormProblems,
  linkProblems,
  parseNorm,
  scenariosOf,
} from "./norm.mjs"

const rule = (id, scenarios = "`roles.one`", decisions = "ADR-0014") =>
  `### ${id}. Назва\n\nТекст.\n\n- Сценарії: ${scenarios}\n- Рішення: ${decisions}\n`

test("parseNorm: правила з розділами, сценаріями й рішеннями", () => {
  const { rules, problems } = parseNorm(
    `# Норма\n\n## 1. Право\n\n${rule("RIGHTS-1.1")}\n${rule("RIGHTS-1.2", "набір не перевіряє (див. `roles.one`)")}\n## 2. Компанія\n\n${rule("RIGHTS-2.1", "`a.b`,\n  `c.d` (частково)")}`,
  )
  assert.deepEqual(problems, [])
  assert.deepEqual(rules.get("RIGHTS-1.1").scenarios, ["roles.one"])
  assert.deepEqual(rules.get("RIGHTS-1.2").scenarios, [])
  assert.deepEqual(rules.get("RIGHTS-2.1").scenarios, ["a.b", "c.d"])
})

test("parseNorm: пропущений номер, чужий розділ і брак рядків", () => {
  const { problems } = parseNorm(
    `## 1. Право\n\n${rule("RIGHTS-1.2")}\n### RIGHTS-1.2. Без рядків\n\nТекст.\n\n## 3. Далі\n\n${rule("RIGHTS-2.1")}`,
  )
  assert.equal(problems.length, 5)
  assert.match(problems[0], /чекали RIGHTS-1\.1/)
  assert.match(problems[1], /розділ 3 іде після 1/)
  assert.match(problems[2], /RIGHTS-2\.1: у розділі 3/)
})

test("scenariosOf: назва й норма; незнайомий запис — помилка, а не пропуск", () => {
  const scenario = `  {\n    id: "roles.one",\n    title:\n      "опис",\n    norm: "RIGHTS-1.1",\n  },\n`
  assert.deepEqual(scenariosOf(scenario), [["roles.one", "RIGHTS-1.1"]])
  assert.deepEqual(scenariosOf(scenario.replaceAll('"опис"', "`до ${n}`")), [
    ["roles.one", "RIGHTS-1.1"],
  ])
  assert.throws(() => scenariosOf(`    name: "x",\n    norm: "ADR-0002",\n`))
  assert.throws(() => scenariosOf(scenario.replace('"RIGHTS-1.1"', "NORM")))
})

test("linkProblems: зв'язок норми й набору в обидва боки", () => {
  const { rules } = parseNorm(
    `## 1. Право\n\n${rule("RIGHTS-1.1", "`roles.one`, `roles.gone`")}`,
  )
  assert.deepEqual(
    linkProblems(
      rules,
      [
        ["roles.one", "RIGHTS-1.1"],
        ["roles.two", "RIGHTS-1.1"],
        ["roles.three", "RIGHTS-9.9"],
        ["roles.four", "RIGTHS-1.1"],
        ["lists.pages", "ADR-0002"],
        ["lists.search", "ADR-9999"],
      ],
      new Set(["0002"]),
    ),
    [
      "RIGHTS-1.1: сценарію roles.gone в наборі немає",
      "RIGHTS-1.1: рядок «Сценарії» не називає roles.two",
      "сценарій roles.three: правила RIGHTS-9.9 в нормі немає",
      "сценарій roles.four: правила RIGTHS-1.1 в нормі немає",
      "сценарій lists.search: рішення ADR-9999 немає",
    ],
  )
})

test("adrNormProblems: рядок обов'язковий від ADR-0127", () => {
  const { rules } = parseNorm(`## 1. Право\n\n${rule("RIGHTS-1.1")}`)
  assert.deepEqual(adrNormProblems("0126", "# Рішення", rules), [])
  assert.equal(adrNormProblems("0127", "# Рішення", rules).length, 1)
  assert.equal(
    adrNormProblems("0127", "- Норма прав: RIGHTS-7.7\n", rules).length,
    1,
  )
  assert.equal(
    adrNormProblems("0127", "- Норма прав: щось інше\n", rules).length,
    1,
  )
  for (const line of ["RIGHTS-1.1", "не змінює"])
    assert.deepEqual(
      adrNormProblems("0127", `- Норма прав: ${line}\n`, rules),
      [],
    )
})
