#!/usr/bin/env node
/**
 * Звірка випуску з попереднім: що зникло з кіта, на що спираються проекти, і що додалось. Лише звіт — версію
 * (мінорна чи мажорна, SPEC §19) вирішує людина, тож код виходу 0 і тоді, коли щось зникло.
 *
 *   pnpm compare:release [vX.Y.Z] [коміт]   # за замовчуванням — найновіший локальний тег і HEAD (закомічений стан)
 *
 * Порівнює елементи реєстру, файли, які вони ставлять, пакети з діапазонами, назви з `export` у цих файлах,
 * ключі перекладів (українські: решту мов тримає тест паритету) і назви в стилях (змінні, утиліти, варіанти,
 * анімації). Не бачить зміни сигнатур, пропсів, значень і поведінки: це — з `git diff` і рев'ю. Працює від v1.5.0:
 * раніше рядки кіта лежали в одному файлі.
 */
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import ts from "typescript"

import { readJson, readRegistry } from "../registry/tools/erp-ui-kit-lib.mjs"
import {
  extractAt,
  git,
  latestReleaseTag,
  root,
} from "./upgrade-smoke-project.mjs"

const COMPARED_PATHS = ["registry.json", "registry", "design/themes.css"]
const CODE_FILE = /\.(ts|tsx|mjs)$/
const KIT_STRINGS = /^i18n-uk-.+\.ts$/
const BASE_STRINGS = "i18n-uk-base.ts"
const MODULE_STRINGS = "i18n/uk.json"
/** Оголошення змінної, утиліти, варіанта Tailwind чи анімації; використання `var(--…)` сюди не потрапляє. */
const STYLE_NAME =
  /(?:^|[{;\s])(--[\w-]+)\s*:|(@(?:utility|custom-variant|keyframes)\s+[\w-]+)/g
/** Скільки елементів назвати в рядку звіту; решта — числом. */
const NAMED_ITEMS = 5

const isType = (node) =>
  ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)

/** Назви з деструктуризації `export const { a, b: [c] } = …` чи звичайної змінної. */
const boundNames = (name) =>
  ts.isIdentifier(name)
    ? [name.text]
    : name.elements.flatMap((element) =>
        ts.isOmittedExpression(element) ? [] : boundNames(element.name),
      )

/** Назви, які файл віддає: назва → чи це значення (`false` — лише тип). `export *` — своїм джерелом. */
export function exportedNames(source, file = "file.tsx") {
  const names = new Map()
  const add = (name, isValue) =>
    names.set(name, isValue || names.get(name) === true)
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest)
  for (const node of tree.statements) {
    if (ts.isExportAssignment(node)) add("default", true)
    else if (ts.isExportDeclaration(node)) {
      const { exportClause, isTypeOnly, moduleSpecifier } = node
      if (!exportClause) add(`* з ${moduleSpecifier.text}`, !isTypeOnly)
      else if (ts.isNamespaceExport(exportClause))
        add(exportClause.name.text, !isTypeOnly)
      else
        for (const element of exportClause.elements)
          add(element.name.text, !isTypeOnly && !element.isTypeOnly)
    } else {
      const modifiers = ts.canHaveModifiers(node)
        ? (ts.getModifiers(node) ?? [])
        : []
      const has = (kind) => modifiers.some((modifier) => modifier.kind === kind)
      if (!has(ts.SyntaxKind.ExportKeyword)) continue
      if (has(ts.SyntaxKind.DefaultKeyword)) add("default", !isType(node))
      else if (ts.isVariableStatement(node))
        for (const { name } of node.declarationList.declarations)
          for (const bound of boundNames(name)) add(bound, true)
      else add(node.name.text, !isType(node))
    }
  }
  return names
}

/** Ключі вкладеного об'єкта рядків: `board.columns.add`. */
export const stringKeys = (strings, prefix = "") =>
  Object.entries(strings).flatMap(([key, value]) =>
    typeof value === "object" && value !== null
      ? stringKeys(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  )

export const styleNames = (css) =>
  [...css.replace(/\/\*[^]*?\*\//g, "").matchAll(STYLE_NAME)].map(
    ([, variable, atRule]) => variable ?? atRule.replace(/\s+/, " "),
  )

/** Українські рядки кіта (`lib/i18n-uk-*`) і модулів: `кіт: ключ`, `B1-contacts: ключ`. */
async function readStringKeys(dir) {
  const lib = path.join(dir, "registry/lib")
  // Без частин рядків звіт сказав би «нічого не зникло» про все, чого не прочитав.
  if (!existsSync(path.join(lib, BASE_STRINGS)))
    throw new Error(`У версії немає ${BASE_STRINGS}: звірка — від v1.5.0`)
  const kit = await Promise.all(
    readdirSync(lib)
      .filter((file) => KIT_STRINGS.test(file))
      .map((file) => import(pathToFileURL(path.join(lib, file)).href)),
  )
  const modules = path.join(dir, "registry/modules")
  return [
    ...kit
      .flatMap((part) => Object.values(part))
      .flatMap((strings) => stringKeys(strings))
      .map((key) => `кіт: ${key}`),
    ...readdirSync(modules)
      .map((module) => [module, path.join(modules, module, MODULE_STRINGS)])
      .filter(([, file]) => existsSync(file))
      .flatMap(([module, file]) =>
        stringKeys(readJson(file, MODULE_STRINGS)).map(
          (key) => `${module}: ${key}`,
        ),
      ),
  ]
}

/** Проект знає файл за його місцем у себе, а не в реєстрі. */
const placeOf = (file) => file.target ?? file.path

/** Усе, на що може спиратися проект, з теки однієї версії кіта. */
export async function readRelease(dir) {
  const { items } = readRegistry(dir)
  const files = new Map(
    items.flatMap((item) =>
      item.files.map((file) => [placeOf(file), file.path]),
    ),
  )
  const read = (file) => readFileSync(path.join(dir, file), "utf8")
  return {
    items: new Map(
      items.map((item) => [
        item.name,
        {
          files: new Set(item.files.map(placeOf)),
          packages: new Set([
            ...(item.dependencies ?? []),
            ...(item.devDependencies ?? []),
          ]),
        },
      ]),
    ),
    exports: new Map(
      [...files]
        .filter(([, file]) => CODE_FILE.test(file))
        .map(([place, file]) => [place, exportedNames(read(file), file)]),
    ),
    strings: new Set(await readStringKeys(dir)),
    styles: new Set(
      [...files.values()]
        .filter((file) => file.endsWith(".css"))
        .flatMap((file) => styleNames(read(file))),
    ),
  }
}

const missingFrom = (names, other) =>
  [...names].filter((name) => !other.has(name)).sort()

const union = (items, field) =>
  new Set([...items.values()].flatMap((item) => [...item[field]]))

/** Записи наявних елементів, яких немає у версії `to`: запис → елементи. */
function movedOut(from, to, field) {
  const moved = new Map()
  for (const [name, item] of from) {
    const other = to.get(name)
    if (!other) continue
    for (const entry of missingFrom(item[field], other[field]))
      moved.set(entry, [...(moved.get(entry) ?? []), name])
  }
  return moved
}

function lostExports(before, after) {
  return [...before.exports].flatMap(([file, names]) => {
    const now = after.exports.get(file)
    // Файл зник цілком: він уже в переліку файлів.
    if (!now) return []
    return [...names].flatMap(([name, isValue]) => {
      if (!now.has(name)) return [`${file}: ${name}`]
      return isValue && !now.get(name)
        ? [`${file}: ${name} — було значенням, лишився тип`]
        : []
    })
  })
}

const countExports = ({ exports }) =>
  [...exports.values()].reduce((sum, names) => sum + names.size, 0)

export function compareReleases(before, after) {
  const files = union(after.items, "files")
  const packages = union(after.items, "packages")
  const onlyInElements = (moved, all) =>
    [...moved].filter(([entry]) => all.has(entry))
  return {
    counts: {
      "елементи реєстру": [before.items.size, after.items.size],
      "файли в проекті": [union(before.items, "files").size, files.size],
      "назви з export": [countExports(before), countExports(after)],
      "ключі перекладів": [before.strings.size, after.strings.size],
      "назви в стилях": [before.styles.size, after.styles.size],
    },
    lost: {
      "Елементи реєстру": missingFrom(before.items.keys(), after.items),
      "Файли в проекті": missingFrom(union(before.items, "files"), files),
      "Назви з export": lostExports(before, after),
      "Ключі перекладів": missingFrom(before.strings, after.strings),
      "Назви в стилях": missingFrom(before.styles, after.styles),
      "Пакети й діапазони": missingFrom(
        union(before.items, "packages"),
        packages,
      ),
    },
    newPackages: missingFrom(packages, union(before.items, "packages")),
    // Самі файли й пакети в кіті є, але наявний елемент їх більше не ставить чи почав ставити.
    orphans: onlyInElements(
      movedOut(before.items, after.items, "files"),
      files,
    ),
    addedPackages: [...movedOut(after.items, before.items, "packages")],
  }
}

const namedItems = (names) =>
  names.length > NAMED_ITEMS
    ? `${names.slice(0, NAMED_ITEMS).join(", ")} і ще ${String(names.length - NAMED_ITEMS)}`
    : names.join(", ")

export function reportLines(comparison) {
  const { counts, lost, newPackages, orphans, addedPackages } = comparison
  const list = (entries) => entries.map((entry) => `  - ${entry}`)
  const byItems = (entries) =>
    entries.map(([entry, names]) => `  - ${entry} ← ${namedItems(names)}`)
  const section = (title, lines) => (lines.length ? ["", title, ...lines] : [])
  const lostSections = Object.entries(lost).filter(
    ([, entries]) => entries.length,
  )
  return [
    ...Object.entries(counts).map(
      ([what, [was, now]]) => `${what}: ${String(was)} → ${String(now)}`,
    ),
    "",
    lostSections.length
      ? "ЗНИКЛО — перевірити кожне: несумісна зміна публічного API робить версію мажорною"
      : "Нічого не зникло.",
    ...lostSections.flatMap(([title, entries]) => [
      `${title} (${String(entries.length)}):`,
      ...list(entries),
    ]),
    ...section(
      "Наявний елемент більше не ставить файл (сирота в проекті, де його не ставить інший елемент):",
      byItems(orphans),
    ),
    ...section("Наявний елемент почав ставити пакет:", byItems(addedPackages)),
    ...section("Нові пакети й діапазони:", list(newPackages)),
  ]
}

async function main([from, to = "HEAD"]) {
  const tag = from ?? (await latestReleaseTag())
  const commitOf = async (ref) =>
    (await git(root, "rev-parse", "--short", `${ref}^{commit}`)).trim()
  const sha = await commitOf(to)
  // Після тегування найновіший тег — уже цей випуск: порівняння із собою завжди «чисте».
  if ((await commitOf(tag)) === sha)
    throw new Error(
      `${tag} і ${to} — той самий коміт ${sha}: назвіть попередній тег, напр. pnpm compare:release v1.9.0`,
    )
  const temp = mkdtempSync(path.join(tmpdir(), "erp-ui-compare-"))
  try {
    const releaseAt = async (ref, name) => {
      const dir = path.join(temp, name)
      await extractAt(ref, COMPARED_PATHS, dir, temp)
      return readRelease(dir)
    }
    const before = await releaseAt(tag, "before")
    const after = await releaseAt(to, "after")
    console.log(`Звірка випуску: ${tag} → ${to} (${sha})\n`)
    console.log(reportLines(compareReleases(before, after)).join("\n"))
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  await main(process.argv.slice(2))
