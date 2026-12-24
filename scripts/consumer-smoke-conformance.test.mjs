import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"

import { toProjectPaths } from "./consumer-smoke-conformance.mjs"

const root = path.resolve(import.meta.dirname, "..")

test("toProjectPaths: дані самоперевірки мають шляхи проекту, а не демо", () => {
  const source = readFileSync(
    path.join(root, "apps/demo/src/kit/conformance.fixtures.ts"),
    "utf8",
  )
  const text = toProjectPaths(source)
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
