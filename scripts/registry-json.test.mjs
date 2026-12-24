import assert from "node:assert/strict"
import { test } from "node:test"

import {
  GITHUB_SOURCE_LIMIT_BYTES,
  registryFiles,
  registrySizeProblems,
  SIZE_WARN_SHARE,
  serializeRegistry,
} from "./registry-json.mjs"

const REGISTRY = {
  $schema: "https://ui.shadcn.com/schema/registry.json",
  name: "erp-ui",
  items: [
    { name: "ui/button", files: [{ path: "registry/ui/button.tsx" }] },
    { name: "erp/photo-input", title: "Поле «фото»\nдва рядки" },
  ],
}

test("елемент — один рядок, вміст той самий", () => {
  const json = serializeRegistry(REGISTRY)
  assert.deepEqual(JSON.parse(json), REGISTRY)
  const lines = json.trimEnd().split("\n")
  assert.equal(lines.length, 4)
  // Шапка — першим рядком, елементи після неї: git diff стабільний.
  assert.ok(lines[0]?.startsWith('{"$schema":'))
  assert.ok(lines[1]?.startsWith('{"name":"ui/button"'))
  assert.ok(lines[2]?.startsWith('{"name":"erp/photo-input"'))
  assert.ok(json.endsWith("\n]}\n"))
})

test("порожній реєстр теж читається", () => {
  assert.deepEqual(JSON.parse(serializeRegistry({ items: [] })), { items: [] })
})

/** Реєстр із двома шарами: `erp` бере файл і свого шару, і `ui`. */
const LAYERED = {
  $schema: REGISTRY.$schema,
  name: "erp-ui",
  homepage: "https://github.com/acme/kit",
  items: [
    {
      name: "ui/button",
      files: [{ path: "registry/ui/button.tsx", target: "@ui/button.tsx" }],
      meta: { layer: "ui" },
    },
    {
      name: "erp/alert",
      files: [
        { path: "registry/erp/alert.tsx", target: "@components/erp/alert.tsx" },
        { path: "registry/ui/button.tsx", target: "@ui/button.tsx" },
      ],
      meta: { layer: "erp" },
    },
  ],
}

test("поділ: корінь посилається на частину, шляхи файлів частини — від її теки, решта елемента та сама", () => {
  const files = registryFiles(LAYERED, { registry: ["erp"] })
  assert.deepEqual(
    files.map(({ file }) => file),
    ["registry.json", "registry/registry.json"],
  )
  const [root, part] = files.map(({ json }) => JSON.parse(json))
  assert.deepEqual(root, {
    ...LAYERED,
    include: ["registry/registry.json"],
    items: [LAYERED.items[0]],
  })
  assert.deepEqual(part, {
    $schema: LAYERED.$schema,
    items: [
      {
        ...LAYERED.items[1],
        files: [
          { path: "erp/alert.tsx", target: "@components/erp/alert.tsx" },
          { path: "ui/button.tsx", target: "@ui/button.tsx" },
        ],
      },
    ],
  })
})

test("файл елемента поза текою частини — помилка: CLI не прочитав би його", () => {
  assert.throws(
    () => registryFiles(LAYERED, { "registry/erp": ["erp"] }),
    /erp\/alert: файл registry\/ui\/button\.tsx — поза текою registry\/erp\//,
  )
})

test("частина без елементів — помилка: описка в назві шару повернула б усе в корінь", () => {
  assert.throws(
    () => registryFiles(LAYERED, { registry: ["epr"] }),
    /REGISTRY_PARTS: у частині registry\/ \(шари epr\) немає елементів/,
  )
})

test("сторож розміру — на кожен файл реєстру: важка частина не ховається за легким коренем", () => {
  const heavy = {
    ...LAYERED.items[1],
    description: "x".repeat(GITHUB_SOURCE_LIMIT_BYTES),
  }
  const [root, part] = registryFiles(
    { ...LAYERED, items: [LAYERED.items[0], heavy] },
    { registry: ["erp"] },
  ).map(registrySizeProblems)
  assert.equal(root?.error, null)
  assert.match(
    part?.error ?? "",
    /^registry\/registry\.json — 5\.00 МіБ .* не прочитає його з GitHub/,
  )
})

test("межа CLI shadcn: помилка понад 5 МіБ, попередження з частки межі", () => {
  const ofBytes = (bytes) => ({
    file: "registry.json",
    json: "x".repeat(bytes),
  })
  assert.equal(registrySizeProblems(ofBytes(1024)).error, null)
  assert.equal(registrySizeProblems(ofBytes(1024)).warning, null)
  const near = registrySizeProblems(
    ofBytes(Math.ceil(GITHUB_SOURCE_LIMIT_BYTES * SIZE_WARN_SHARE) + 1),
  )
  assert.equal(near.error, null)
  assert.match(near.warning ?? "", /до межі CLI shadcn/)
  const over = registrySizeProblems(ofBytes(GITHUB_SOURCE_LIMIT_BYTES + 1))
  assert.match(over.error ?? "", /не прочитає його з GitHub/)
  // CLI відмовляє лише понад межу.
  assert.equal(
    registrySizeProblems(ofBytes(GITHUB_SOURCE_LIMIT_BYTES)).error,
    null,
  )
})

test("межа — у байтах UTF-8, як у CLI: кирилиця вдвічі важча", () => {
  const cyrillic = "я".repeat(Math.floor(GITHUB_SOURCE_LIMIT_BYTES / 2) + 1)
  assert.ok(cyrillic.length < GITHUB_SOURCE_LIMIT_BYTES)
  assert.match(
    registrySizeProblems({ file: "registry.json", json: cyrillic }).error ?? "",
    /не прочитає його з GitHub/,
  )
})
