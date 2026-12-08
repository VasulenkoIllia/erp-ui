/**
 * Режим збирача для підказок розробникові: Vite підставляє `import.meta.env`, і в продакшн-збірці гілка
 * випадає. Без Vite (`import.meta.env` немає) — не розробка й не тест.
 */
type BuildEnv = { readonly MODE?: unknown; readonly DEV?: unknown } | undefined
// Тип свій, а не `ImportMeta`: у проекті з типами Vite і без них умова та сама.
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
