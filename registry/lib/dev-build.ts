/**
 * Режим збирача для підказок розробникові й перевірок у тестах: у продакшн-збірці обидві сталі — `false`.
 * Без Vite (`import.meta.env` немає) — не розробка й не тест.
 *
 * Сталі рахуються під час виконання, тож код під ними лишається у збірці. Гілка, що має випасти зі збірки
 * разом із тим, що вона вантажить (`import()` дерева рядків у `lib/i18n`), пише умову
 * `import.meta.env.DEV` у своєму файлі: її збирач згортає на місці.
 */
// Тип свій, а не `ImportMeta`: у проекті з типами Vite і без них умова та сама.
interface BuildEnv {
  readonly MODE?: unknown
  readonly DEV?: unknown
}
const buildEnv = (import.meta as unknown as { readonly env?: BuildEnv }).env

export const isDevBuild = buildEnv?.DEV === true
export const isTestRun = buildEnv?.MODE === "test"

const warned = new Set<string>()

/** Підказка в консолі розробки: раз на `id`; у збірці — нічого. */
export function devWarnOnce(id: string, message: string): void {
  if (!isDevBuild || warned.has(id)) return
  warned.add(id)
  console.warn(`erp-ui: ${message}`)
}
