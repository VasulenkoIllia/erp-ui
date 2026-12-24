/** Звірка випуску з попереднім (`pnpm compare:release`): дві маленькі версії кіта в тимчасових теках. */
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { after, test } from "node:test"

import {
  compareReleases,
  exportedNames,
  readRelease,
  reportLines,
  stringKeys,
  styleNames,
} from "./compare-release.mjs"

const temp = mkdtempSync(path.join(tmpdir(), "erp-ui-compare-test-"))
after(() => {
  rmSync(temp, { recursive: true, force: true })
})

const BUTTON = { path: "registry/ui/button.tsx", target: "@ui/button.tsx" }
const TABLE = { path: "registry/ui/table.tsx", target: "@ui/table.tsx" }
const CSS = { path: "design/themes.css", target: "~/src/styles/themes.css" }
const BASE_CSS = { path: "registry/base.css", target: "~/src/styles/base.css" }
const GONE = { path: "registry/erp/gone.tsx" }
const HOOK = { path: "registry/hooks/use-a.ts", target: "@hooks/use-a.ts" }

/** Версія кіта в теці `name`: елементи реєстру й файли `шлях → вміст` поверх спільних. */
function release(name, items, files) {
  const dir = path.join(temp, name)
  const all = {
    "registry.json": JSON.stringify({ items }),
    "registry/ui/button.tsx": "export const Button = 1",
    "registry/ui/table.tsx": "export function Table() {}",
    "registry/lib/i18n-uk-base.ts": 'export const ukBase = { ok: "Так" }',
    "registry/modules/B1-contacts/i18n/uk.json": '{"title":"Контакти"}',
    "design/themes.css": ":root { --card: red; }",
    "registry/base.css": "@utility field { color: red; }",
    "registry/hooks/use-a.ts": "export const useA = 1",
    ...files,
  }
  for (const [file, content] of Object.entries(all)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    writeFileSync(path.join(dir, file), content)
  }
  return readRelease(dir)
}

test("exportedNames: оголошення, реекспорт, типи, деструктуризація, default", () => {
  const names = exportedNames(`
    import { x } from "./x"
    const local = 1
    export const a = 1, { b, c: [d] } = x
    export function f() {}
    export class C {}
    export interface I {}
    export type T = string
    export { local, x as renamed, type Inline }
    export type { Only } from "./only"
    export * from "./all"
    export * as space from "./space"
    export default function () {}
    export const both = 1
    export type both = string
  `)
  assert.deepEqual(Object.fromEntries(names), {
    a: true,
    b: true,
    d: true,
    f: true,
    C: true,
    I: false,
    T: false,
    local: true,
    renamed: true,
    Inline: false,
    Only: false,
    "* з ./all": true,
    space: true,
    default: true,
    both: true,
  })
})

test("stringKeys і styleNames: вкладені ключі; оголошення, а не використання й коментарі", () => {
  assert.deepEqual(stringKeys({ a: { b: "1", c: { d: "2" } }, e: "3" }), [
    "a.b",
    "a.c.d",
    "e",
  ])
  assert.deepEqual(
    styleNames(
      "/* --old: 1 */ :root{--one:red;\n  --two: var(--one)}\n@utility bg-soft {\n  color: var(--two);\n}\n@custom-variant dark (&:is(.dark *));\n@keyframes blink { 0% { opacity: 0; } }",
    ),
    [
      "--one",
      "--two",
      "@utility bg-soft",
      "@custom-variant dark",
      "@keyframes blink",
    ],
  )
})

test("та сама версія: нічого не зникло, лише лічильники", async () => {
  const items = [{ name: "ui/button", files: [BUTTON] }]
  const lines = reportLines(
    compareReleases(
      await release("same-a", items, {}),
      await release("same-b", items, {}),
    ),
  )
  assert.equal(lines.at(-1), "Нічого не зникло.")
  assert.ok(lines.includes("елементи реєстру: 1 → 1"))
})

test("зникле кожного виду — у звіті; файл, який ставить інший елемент, — сирота, а не втрата", async () => {
  const before = await release(
    "before",
    [
      { name: "ui/button", files: [BUTTON], dependencies: ["cn@^0.4.0"] },
      { name: "erp/list", files: [BUTTON, TABLE, HOOK, GONE] },
      { name: "erp/gone", files: [GONE] },
      { name: "base", files: [CSS, BASE_CSS], devDependencies: ["msw@^3.0.0"] },
    ],
    {
      "registry/erp/gone.tsx": "export const Gone = 1",
      "registry/ui/button.tsx":
        "export const Button = 1\nexport const Old = 1\nexport class Variant {}",
      "registry/hooks/use-a.ts": "export const useA = 1\nexport type A = 1",
      "registry/lib/i18n-uk-base.ts":
        'export const ukBase = { ok: "Так", old: { no: "Ні" } }',
      "registry/lib/i18n-uk-board.ts":
        'export const ukBoard = { board: { add: "Додати" } }',
      "registry/modules/B1-contacts/i18n/uk.json":
        '{"title":"Контакти","old":"Старе"}',
      "design/themes.css": ":root { --card: red; --old: red; }",
      "registry/base.css": "@utility field {}\n@utility gone {}",
    },
  )
  // Файл хука в реєстрі переїхав, а в проекті лишився на місці: його назви звіряються далі.
  const moved = { ...HOOK, path: "registry/lib/use-a.ts" }
  const after = await release(
    "after",
    [
      { name: "ui/button", files: [BUTTON], dependencies: ["cn@^0.5.0"] },
      {
        name: "erp/list",
        files: [BUTTON, moved],
        dependencies: ["zod@^4.0.0"],
      },
      { name: "ui/table", files: [TABLE] },
      { name: "base", files: [CSS, BASE_CSS] },
    ],
    {
      "registry/ui/button.tsx":
        "export const Button = 1\nexport interface Variant {}\nexport const New = 1",
      "registry/lib/use-a.ts": "export const useA = 1",
    },
  )
  const comparison = compareReleases(before, after)
  assert.deepEqual(comparison.lost, {
    "Елементи реєстру": ["erp/gone"],
    "Файли в проекті": ["registry/erp/gone.tsx"],
    "Назви з export": [
      "@ui/button.tsx: Old",
      "@ui/button.tsx: Variant — було значенням, лишився тип",
      "@hooks/use-a.ts: A",
    ],
    "Ключі перекладів": ["B1-contacts: old", "кіт: board.add", "кіт: old.no"],
    "Назви в стилях": ["--old", "@utility gone"],
    "Пакети й діапазони": ["cn@^0.4.0", "msw@^3.0.0"],
  })
  assert.deepEqual(comparison.orphans, [["@ui/table.tsx", ["erp/list"]]])

  const lines = reportLines(comparison)
  const report = lines.slice(lines.indexOf("") + 1)
  assert.deepEqual(report, [
    "ЗНИКЛО — перевірити кожне: несумісна зміна публічного API робить версію мажорною",
    "Елементи реєстру (1):",
    "  - erp/gone",
    "Файли в проекті (1):",
    "  - registry/erp/gone.tsx",
    "Назви з export (3):",
    "  - @ui/button.tsx: Old",
    "  - @ui/button.tsx: Variant — було значенням, лишився тип",
    "  - @hooks/use-a.ts: A",
    "Ключі перекладів (3):",
    "  - B1-contacts: old",
    "  - кіт: board.add",
    "  - кіт: old.no",
    "Назви в стилях (2):",
    "  - --old",
    "  - @utility gone",
    "Пакети й діапазони (2):",
    "  - cn@^0.4.0",
    "  - msw@^3.0.0",
    "",
    "Наявний елемент більше не ставить файл (сирота в проекті, де його не ставить інший елемент):",
    "  - @ui/table.tsx ← erp/list",
    "",
    "Наявний елемент почав ставити пакет:",
    "  - cn@^0.5.0 ← ui/button",
    "  - zod@^4.0.0 ← erp/list",
    "",
    "Нові пакети й діапазони:",
    "  - cn@^0.5.0",
    "  - zod@^4.0.0",
  ])
})

test("версія без частин рядків (до v1.5.0) — помилка, а не «нічого не зникло»", async () => {
  await release("early", [], {})
  rmSync(path.join(temp, "early/registry/lib/i18n-uk-base.ts"))
  await assert.rejects(
    readRelease(path.join(temp, "early")),
    /i18n-uk-base\.ts: звірка — від v1\.5\.0/,
  )
})

test("reportLines: довгий перелік елементів — перші п'ять і число решти", async () => {
  const names = Array.from({ length: 7 }, (_, i) => `erp/item-${String(i)}`)
  const items = (files) => names.map((name) => ({ name, files }))
  const table = { name: "ui/table", files: [TABLE] }
  const lines = reportLines(
    compareReleases(
      await release("many-a", [...items([BUTTON, TABLE]), table], {}),
      await release("many-b", [...items([BUTTON]), table], {}),
    ),
  )
  assert.ok(
    lines.includes(
      "  - @ui/table.tsx ← erp/item-0, erp/item-1, erp/item-2, erp/item-3, erp/item-4 і ще 2",
    ),
  )
})
