import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"

/**
 * Курсори (ADR-0107): руку й «заборонено» дає одне правило в registry/tokens/base.css. Сторож ловить
 * класи, що його дублюють чи перебивають: вони повертаються з перебудовою зовнішнього компонента.
 */
const root = path.resolve(import.meta.dirname, "..")

/**
 * Де клас руки потрібен: на видимому елементі немає ні тега, ні ролі, за якими його знайде правило. Повзунок і
 * порожній день чи година календаря, клік по яких створює подію (ADR-0122).
 */
const POINTER_ALLOWED = new Set([
  "registry/ui/slider.tsx",
  "registry/erp/calendar-skin.tsx",
])
/** Де стрілка свідома: стрілки прокрутки списку вибору гортають наведенням, а не натиском. */
const DEFAULT_ALLOWED = new Set(["registry/ui/select.tsx"])

/** Власні файли теки: залежності пакета (`node_modules`) і тести не рахуються. */
const sourcesOf = (dir) =>
  readdirSync(path.join(root, dir), { recursive: true })
    .map((file) => file.split(path.sep).join("/"))
    .filter(
      (file) =>
        /\.tsx?$/.test(file) &&
        !/\.test\.tsx?$/.test(file) &&
        !file.split("/").includes("node_modules"),
    )
    .map((file) => `${dir}/${file}`)

const registry = sourcesOf("registry")
const sources = [...registry, ...sourcesOf("apps/demo/src")]

/** Рядки коду файла без коментарів: у поясненнях назви класів дозволені. */
const codeLines = (file) =>
  readFileSync(path.join(root, file), "utf8")
    .split("\n")
    .filter((line) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line))

const filesWith = (found, allowed = new Set()) =>
  sources.filter(
    (file) => !allowed.has(file) && codeLines(file).some((line) => found(line)),
  )

/** Класи рядка: слова між пробілами й лапками. */
const classesOf = (line) => line.split(/[\s"'`]+/)

/**
 * Варіанти, з якими в рядку стоять і `pointer-events-none`, і `cursor-not-allowed`: елемент не ловить
 * мишу, тож його курсор не видно (`disabled:`, `has-disabled:`, `data-disabled:` …).
 */
const hiddenNotAllowed = (line) => {
  const classes = classesOf(line)
  return classes
    .filter((name) => name.endsWith(":pointer-events-none"))
    .map((name) => name.slice(0, -"pointer-events-none".length))
    .filter((variant) => classes.includes(`${variant}cursor-not-allowed`))
}

test("курсори: сторож бачить власні файли реєстру й правило", () => {
  assert.ok(registry.includes("registry/ui/button.tsx"))
  assert.ok(registry.length > 500)
  assert.deepEqual(
    sources.filter((file) => file.includes("node_modules")),
    [],
  )
  const base = readFileSync(path.join(root, "registry/tokens/base.css"), "utf8")
  assert.match(base, /cursor: pointer;/)
  assert.match(base, /cursor: not-allowed;/)
})

test("курсори: класу cursor-pointer у компонентах немає, руку дає базове правило", () => {
  // І з варіантом (hover:cursor-pointer): рука не залежить від стану.
  assert.deepEqual(
    filesWith(
      (line) =>
        classesOf(line).some((name) => /(^|:)cursor-pointer$/.test(name)),
      POINTER_ALLOWED,
    ),
    [],
  )
})

test("курсори: cursor-default не перебиває руку на пунктах меню й списків", () => {
  // З варіантом (data-readonly:cursor-default) — стан, а не скасування руки.
  assert.deepEqual(
    filesWith(
      (line) => classesOf(line).includes("cursor-default"),
      DEFAULT_ALLOWED,
    ),
    [],
  )
})

test("курсори: «заборонено» видно, мишу з того самого елемента не знято", () => {
  assert.deepEqual(
    filesWith((line) => hiddenNotAllowed(line).length > 0),
    [],
  )
})

test("курсори: сторож ловить класи з варіантами й пари в одному рядку", () => {
  assert.deepEqual(
    hiddenNotAllowed(
      '"flex has-disabled:pointer-events-none has-disabled:cursor-not-allowed"',
    ),
    ["has-disabled:"],
  )
  assert.deepEqual(
    hiddenNotAllowed(
      '"disabled:pointer-events-none aria-disabled:cursor-not-allowed"',
    ),
    [],
  )
})
