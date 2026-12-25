import { describe, expect, it } from "vitest"

import { API_ENDPOINTS } from "@/registry/lib/api-endpoints"
import type { Endpoint, EndpointMap } from "@/registry/lib/endpoints"
import type { ModuleResource } from "@/registry/lib/module-core"

import {
  renderApiReference,
  type EndpointGroup,
  type ModuleReference,
} from "./api-reference"

/** Назви розділів довідника: нова карта в `API_ENDPOINTS` без назви не збереться. */
const GROUPS: Record<
  keyof typeof API_ENDPOINTS,
  { readonly title: string; readonly source: string }
> = {
  auth: { title: "Вхід і сесія", source: "`AUTH_ENDPOINTS`, `lib/auth-core`" },
  inviteCheck: {
    title: "Перевірка запрошення",
    source: "`INVITE_CHECK_ENDPOINTS`, `lib/invite-check`",
  },
  account: {
    title: "Кабінет користувача",
    source: "`ACCOUNT_ENDPOINTS`, `lib/account`",
  },
  preferences: {
    title: "Вподобання",
    source: "`PREFERENCES_ENDPOINTS`, `lib/preferences-core`",
  },
  company: {
    title: "Компанія й філії",
    source: "`COMPANY_ENDPOINTS`, `lib/company`",
  },
  roles: { title: "Ролі", source: "`ROLE_ENDPOINTS`, `lib/roles`" },
  invitations: {
    title: "Запрошення",
    source: "`INVITATION_ENDPOINTS`, `lib/invitations`",
  },
  security: {
    title: "Безпека компанії й доступ користувачів",
    source: "`SECURITY_ENDPOINTS`, `lib/security-policy`",
  },
  audit: { title: "Журнал аудиту", source: "`AUDIT_ENDPOINTS`, `lib/audit`" },
  notifications: {
    title: "Сповіщення",
    source: "`NOTIFICATION_ENDPOINTS`, `lib/notifications`",
  },
  push: {
    title: "Push-сповіщення",
    source: "`PUSH_ENDPOINTS`, `lib/web-push`",
  },
  webhooks: { title: "Вебхуки", source: "`WEBHOOK_ENDPOINTS`, `lib/webhooks`" },
  realtime: {
    title: "Події в реальному часі",
    source: "`REALTIME_ENDPOINTS`, `lib/realtime`",
  },
  resources: {
    title: "Записи ресурсу",
    source: "`RESOURCE_ENDPOINTS`, `lib/resource-endpoints`",
  },
  jobs: {
    title: "Фонові задачі",
    source: "`JOB_ENDPOINTS`, `lib/resource-endpoints`",
  },
  listSettings: {
    title: "Налаштування списку",
    source: "`LIST_SETTINGS_ENDPOINTS`, `lib/resource-endpoints`",
  },
  savedViews: {
    title: "Види списку",
    source: "`SAVED_VIEW_ENDPOINTS`, `lib/saved-views`",
  },
  timeline: {
    title: "Стрічка запису",
    source: "`TIMELINE_ENDPOINTS`, `lib/timeline`",
  },
  messageTemplates: {
    title: "Шаблони листів і готові відповіді",
    source: "`MESSAGE_TEMPLATE_ENDPOINTS`, `lib/message-templates`",
  },
  trash: { title: "Кошик", source: "`TRASH_ENDPOINTS`, `lib/trash`" },
  periodLock: {
    title: "Закриття періоду",
    source: "`PERIOD_LOCK_ENDPOINTS`, `lib/period-lock`",
  },
  numbering: {
    title: "Нумерація документів",
    source: "`NUMBERING_ENDPOINTS`, `lib/numbering`",
  },
}

// Glob, а не перелік: адреси й ресурси нового модуля потрапляють у довідник самі.
const contracts = import.meta.glob<Record<string, unknown>>(
  "../../../../registry/modules/*/contract.ts",
  { eager: true },
)
const resourceFiles = import.meta.glob<Record<string, unknown>>(
  "../../../../registry/modules/*/resources.ts",
  { eager: true },
)
const libSources = import.meta.glob<string>("../../../../registry/lib/*.ts", {
  query: "?raw",
  import: "default",
  eager: true,
})
const contractSources = import.meta.glob<string>(
  "../../../../registry/modules/*/contract.ts",
  { query: "?raw", import: "default", eager: true },
)
const adrFiles = Object.keys(import.meta.glob("../../../../docs/adr/*.md"))

const moduleId = (file: string) => /modules\/([^/]+)\//.exec(file)?.[1] ?? file

const exportsNamed = (file: Record<string, unknown>, suffix: string) =>
  Object.entries(file)
    .filter(([name]) => name.endsWith(suffix))
    .map(([, value]) => value)

/** Карти адрес модуля одним об'єктом; ключ, що є у двох картах, затер би адресу — його називаємо. */
function mergeEndpointMaps(maps: readonly EndpointMap[]) {
  const endpoints: Record<string, Endpoint> = {}
  const clashes: string[] = []
  for (const map of maps)
    for (const [key, endpoint] of Object.entries(map)) {
      if (key in endpoints) clashes.push(key)
      endpoints[key] = endpoint
    }
  return { endpoints, clashes }
}

const moduleKeyClashes: string[] = []
const modules: ModuleReference[] = Object.entries(resourceFiles)
  .map(([file, exported]) => {
    const id = moduleId(file)
    const contract =
      Object.entries(contracts).find(([path]) => moduleId(path) === id)?.[1] ??
      {}
    const { endpoints, clashes } = mergeEndpointMaps(
      exportsNamed(contract, "_ENDPOINTS") as EndpointMap[],
    )
    moduleKeyClashes.push(...clashes.map((key) => `${id}.${key}`))
    return {
      id,
      resources: exportsNamed(
        exported,
        "_RESOURCES",
      ).flat() as ModuleResource[],
      endpoints,
    }
  })
  .sort((a, b) => a.id.localeCompare(b.id))

const groups: EndpointGroup[] = Object.entries(GROUPS).map(([key, group]) => ({
  ...group,
  endpoints: API_ENDPOINTS[key as keyof typeof API_ENDPOINTS],
}))

const kitEndpoints: [string, Endpoint][] = Object.entries<EndpointMap>(
  API_ENDPOINTS,
).flatMap(([group, map]) =>
  Object.entries(map).map(([key, endpoint]): [string, Endpoint] => [
    `${group}.${key}`,
    endpoint,
  ]),
)
const moduleEndpoints: [string, Endpoint][] = modules.flatMap((module) =>
  Object.entries(module.endpoints).map(
    ([key, endpoint]): [string, Endpoint] => [`${module.id}.${key}`, endpoint],
  ),
)
const allEndpoints = [...kitEndpoints, ...moduleEndpoints]

/** Сегмент шляху: слово або параметр тієї ж форми, що її розбирає `endpointPath`. */
const PATH_SHAPE = /^(\/(?:[a-z][a-z0-9-]*|:[A-Za-z][A-Za-z0-9]*))+$/

/**
 * Поля, які довідник чесно показує як `any`: відповідь браузера на запит ключа доступу (WebAuthn), її
 * будову задає стандарт, а не кіт.
 */
const ANY_FIELDS = /\b(credential|publicKey): any\b/g

/** Карта адрес оголошена літералом: без `as const` шлях стає `string`, і типи параметрів зникають. */
const MAP_DECLARED = /^export const [A-Z0-9_]+_ENDPOINTS = \{/gm
const MAP_AS_CONST = /^\} as const satisfies EndpointMap$/gm

describe("перелік адрес API (ADR-0109)", () => {
  const reference = renderApiReference(groups, modules)

  it("довідник registry/docs/API.md відповідає переліку", async () => {
    await expect(reference).toMatchFileSnapshot(
      "../../../../registry/docs/API.md",
    )
  })

  it("довідник не ховає поле за `any`, крім названих винятків", () => {
    expect(reference.match(ANY_FIELDS)?.length).toBeGreaterThan(0)
    const hidden = reference
      .replaceAll(ANY_FIELDS, "")
      .split("\n")
      .filter((line) => /\bany\b/.test(line))
    expect(hidden).toEqual([])
  })

  it("кожна карта адрес — літерал `as const satisfies EndpointMap`", () => {
    const sources = { ...libSources, ...contractSources }
    const loose = Object.entries(sources)
      .filter(([file]) => !file.endsWith("/api-endpoints.ts"))
      .filter(
        ([, source]) =>
          source.match(MAP_DECLARED)?.length !==
          source.match(MAP_AS_CONST)?.length,
      )
      .map(([file]) => file)
    expect(loose).toEqual([])
  })

  it("GET і DELETE не мають тіла: клієнт його не шле", () => {
    const withBody = allEndpoints
      .filter(
        ([, { method, request, form }]) =>
          (method === "GET" || method === "DELETE") && (request ?? form),
      )
      .map(([name]) => name)
    expect(withBody).toEqual([])
  })

  it("свої адреси модулів потрапили в довідник, ключі карт не затирають одна одну", () => {
    expect(moduleEndpoints.length).toBeGreaterThan(0)
    expect(moduleKeyClashes).toEqual([])
  })

  it("кожна адреса називає чинний ADR", () => {
    const numbers = new Set(
      adrFiles.map((file) => /\/(\d{4})-[^/]+\.md$/.exec(file)?.[1]),
    )
    const broken = allEndpoints
      .filter(([, endpoint]) => {
        const number = /^ADR-(\d{4})$/.exec(endpoint.norm)?.[1]
        return !number || !numbers.has(number)
      })
      .map(([name, endpoint]) => `${name}: ${endpoint.norm}`)
    expect(broken).toEqual([])
  })

  it("шлях складається з /слів і /:параметрів, без кінцевого /", () => {
    const broken = allEndpoints
      .filter(([, { path }]) => !PATH_SHAPE.test(path))
      .map(([name, { path }]) => `${name}: ${path}`)
    expect(broken).toEqual([])
  })

  it("метод і шлях не повторюються", () => {
    const seen = new Map<string, string>()
    const repeated: string[] = []
    for (const [name, { method, path }] of allEndpoints) {
      const address = `${method} ${path}`
      const first = seen.get(address)
      if (first) repeated.push(`${address}: ${first} і ${name}`)
      else seen.set(address, name)
    }
    expect(repeated).toEqual([])
  })

  it("кожна карта адрес із lib/ входить у API_ENDPOINTS", () => {
    const summary = Object.entries(libSources).find(([file]) =>
      file.endsWith("/api-endpoints.ts"),
    )?.[1]
    // Значення в тілі об'єкта (`ключ: NAME,`), а не рядок імпорту: імпортована й забута карта не пройде.
    const listed = new Set(
      [
        ...(
          /export const API_ENDPOINTS = \{([^}]*)\}/.exec(summary ?? "")?.[1] ??
          ""
        ).matchAll(/:\s*([A-Z0-9_]+_ENDPOINTS),/g),
      ].map((match) => match[1]),
    )
    const declared = Object.values(libSources).flatMap((source) =>
      [...source.matchAll(/^export const ([A-Z0-9_]+_ENDPOINTS)\b/gm)].map(
        (match) => match[1],
      ),
    )
    expect(listed.size).toBe(Object.keys(API_ENDPOINTS).length)
    expect(
      declared.filter((name) => name !== "API_ENDPOINTS" && !listed.has(name)),
    ).toEqual([])
  })

  it("своя адреса модуля починається з його ресурсу", () => {
    const stray = modules.flatMap((module) =>
      Object.entries(module.endpoints)
        .filter(
          ([, { path }]) =>
            !module.resources.some(
              ({ name }) => path === `/${name}` || path.startsWith(`/${name}/`),
            ),
        )
        .map(([key, { path }]) => `${module.id}.${key}: ${path}`),
    )
    expect(stray).toEqual([])
  })
})
