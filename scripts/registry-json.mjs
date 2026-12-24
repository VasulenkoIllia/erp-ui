/**
 * Запис реєстру (ADR-0004, ADR-0125): кореневий `registry.json` і частини, на які він посилається через `include`.
 * CLI shadcn читає файл реєстру з GitHub лише до 5 МіБ, а кожен елемент перелічує всі свої файли разом із залежностями.
 * Тож елементи шарів із `REGISTRY_PARTS` лежать у `registry.json` своєї теки, а елемент — один рядок: `git diff`
 * показує, які елементи змінились, а файл на третину коротший, ніж з відступами в два пробіли.
 */

/** Найбільший файл реєстру, який CLI shadcn читає з GitHub-джерела, байт. Межа — на кожен файл, а не на реєстр. */
export const GITHUB_SOURCE_LIMIT_BYTES = 5 * 1024 * 1024
/** Частка межі, з якої перевірка попереджає: час виділити ще одну частину, поки доставка не зупинилась. */
export const SIZE_WARN_SHARE = 0.85
/**
 * Частини реєстру: тека → шари, чиї елементи записано в її `registry.json`; решта — у корені. CLI дозволяє частині
 * лише файли її теки, без `..`: елементи `erp` беруть і `ui`, `lib`, `hooks`, тож їхня частина — уся `registry/`, а
 * тека `registry/lib` підійде шару `lib`, бо він бере файли лише свого шару.
 */
export const REGISTRY_PARTS = { registry: ["erp"] }

/** Файл реєстру: шапка й `items`, кожен елемент — окремий рядок. */
export function serializeRegistry(registry) {
  const { items, ...head } = registry
  const fields = Object.entries(head).map(
    ([key, value]) => `${JSON.stringify(key)}:${JSON.stringify(value)}`,
  )
  const lines = items.map((item) => JSON.stringify(item)).join(",\n")
  return `{${[...fields, `"items":[\n${lines}\n]`].join(",")}}\n`
}

/** Елемент у частині `dir`: шляхи його файлів — від цієї теки, як їх читає CLI. */
function itemInPart(item, dir) {
  const files = item.files.map((file) => {
    if (!file.path.startsWith(`${dir}/`))
      throw new Error(
        `${item.name}: файл ${file.path} — поза текою ${dir}/, а CLI shadcn не дає частині реєстру виходити за її теку. Перенесіть шар у REGISTRY_PARTS (scripts/registry-json.mjs) до ширшої частини чи в корінь.`,
      )
    return { ...file, path: file.path.slice(dir.length + 1) }
  })
  return { ...item, files }
}

/** Увесь реєстр → його файли `{ file, json }`: корінь з `include` першим, далі частини. */
export function registryFiles(registry, parts = REGISTRY_PARTS) {
  const { items, ...head } = registry
  const dirByLayer = new Map(
    Object.entries(parts).flatMap(([dir, layers]) =>
      layers.map((layer) => [layer, dir]),
    ),
  )
  const itemsOf = (dir) =>
    items.filter((item) => dirByLayer.get(item.meta?.layer) === dir)
  const included = Object.entries(parts).map(([dir, layers]) => {
    const partItems = itemsOf(dir)
    if (!partItems.length)
      throw new Error(
        `REGISTRY_PARTS: у частині ${dir}/ (шари ${layers.join(", ")}) немає елементів — описка в назві шару?`,
      )
    return {
      file: `${dir}/registry.json`,
      json: serializeRegistry({
        $schema: head.$schema,
        items: partItems.map((item) => itemInPart(item, dir)),
      }),
    }
  })
  const root = {
    ...head,
    include: included.map(({ file }) => file),
    items: itemsOf(undefined),
  }
  return [{ file: "registry.json", json: serializeRegistry(root) }, ...included]
}

/** Помилка, коли файл реєстру не пройде в CLI; попередження, коли до межі лишилось мало. */
export function registrySizeProblems({ file, json }) {
  const bytes = Buffer.byteLength(json)
  const size = `${(bytes / 1024 / 1024).toFixed(2)} МіБ із ${String(GITHUB_SOURCE_LIMIT_BYTES / 1024 / 1024)} МіБ`
  if (bytes > GITHUB_SOURCE_LIMIT_BYTES)
    return {
      error: `${file} — ${size}: CLI shadcn не прочитає його з GitHub. Виділіть ще одну частину в REGISTRY_PARTS (scripts/registry-json.mjs).`,
      warning: null,
    }
  if (bytes > GITHUB_SOURCE_LIMIT_BYTES * SIZE_WARN_SHARE)
    return {
      error: null,
      warning: `${file} — ${size}: до межі CLI shadcn лишилось мало, час виділити ще одну частину в REGISTRY_PARTS (scripts/registry-json.mjs).`,
    }
  return { error: null, warning: null }
}
