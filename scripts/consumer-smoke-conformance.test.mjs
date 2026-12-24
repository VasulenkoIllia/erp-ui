import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"

import { readRegistry } from "../registry/tools/erp-ui-kit-lib.mjs"
import {
  CONFORMANCE_MOCK_ITEMS,
  fixtureImports,
  toProjectPaths,
} from "./consumer-smoke-conformance.mjs"

const root = path.resolve(import.meta.dirname, "..")
const fixtures = readFileSync(
  path.join(root, "apps/demo/src/kit/conformance.fixtures.ts"),
  "utf8",
)

/** Файли, які проект отримує з цими елементами: кожен елемент реєстру вже має все своє замикання (ADR-0004). */
const installedFiles = (names) =>
  new Set(
    readRegistry(root)
      .items.filter((item) => names.includes(item.name))
      .flatMap((item) => item.files.map((file) => file.path)),
  )

test("дані самоперевірки: кожен їхній файл проект справді отримує", () => {
  const modules = readRegistry(root)
    .items.filter((item) => item.meta?.layer === "modules")
    .map((item) => item.name)
  const files = installedFiles([
    "mocks",
    "tools/conformance",
    ...modules,
    ...CONFORMANCE_MOCK_ITEMS,
  ])
  const missing = fixtureImports(fixtures).filter(
    (name) => !files.has(`registry/${name}.ts`),
  )
  assert.deepEqual(missing, [])
})

test("toProjectPaths: дані самоперевірки мають шляхи проекту, а не демо", () => {
  const text = toProjectPaths(fixtures)
  assert.match(text, /from "@\/lib\/mocks"/)
  assert.match(text, /from "@\/modules\/B1-contacts\/mocks"/)
  assert.match(text, /from "@\/conformance\/erp-ui\/conformance-seed"/)
  // Сусідніх файлів демо в проекті немає.
  assert.doesNotMatch(text, /from "\.\.?\/|from "@\/mocks/)
})

test("toProjectPaths: шлях реєстру, якого проект не отримав, — помилка", () => {
  assert.throws(
    () => toProjectPaths('import { x } from "@/registry/other/x"'),
    /якого в проекті немає/,
  )
})
