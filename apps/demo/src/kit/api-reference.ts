/**
 * Текст довідника `registry/docs/API.md` з переліку адрес (ADR-0109). Тест поруч тримає файл знімком: змінилась
 * адреса чи схема — змінюється довідник у тому самому PR.
 */
import { z } from "zod"

import { MAX_PER_PAGE } from "@/registry/lib/api"
import {
  API_ERROR_STATUS,
  CLIENT_ERROR_CODES,
  FIELD_ERROR_CODES,
} from "@/registry/lib/api-errors"
import type { Endpoint, EndpointMap } from "@/registry/lib/endpoints"
import { FEED_MAX_PER_PAGE } from "@/registry/lib/list-params"
import type { ModuleResource } from "@/registry/lib/module-core"

/** Вузол JSON Schema, як його дає `z.toJSONSchema`: лише те, що читає довідник. */
interface SchemaNode {
  readonly type?: string | readonly string[]
  readonly properties?: Readonly<Record<string, SchemaNode>>
  readonly required?: readonly string[]
  readonly items?: SchemaNode
  readonly anyOf?: readonly SchemaNode[]
  readonly oneOf?: readonly SchemaNode[]
  readonly allOf?: readonly SchemaNode[]
  readonly enum?: readonly unknown[]
  readonly const?: unknown
  readonly format?: string
  readonly additionalProperties?: SchemaNode | boolean
  readonly $ref?: string
}

export interface EndpointGroup {
  readonly title: string
  /** Звідки карта: назва константи й файл. */
  readonly source: string
  readonly endpoints: EndpointMap
}

export interface ModuleReference {
  /** Тека модуля: `K4-payments`. */
  readonly id: string
  readonly resources: readonly ModuleResource[]
  readonly endpoints: EndpointMap
}

const SHAPES = {
  record: "запис ресурсу за схемою контракту модуля",
  changes: "змінені поля запису й `version`",
  list: "список `{ data, total }`",
  file: "файл",
} as const

const unique = (values: readonly string[]) => [...new Set(values)]

const isOpen = (node: SchemaNode) =>
  typeof node.additionalProperties === "object" && !node.properties

function arrayText(items: SchemaNode | undefined, depth: number): string {
  const inner = typeText(items, depth)
  return inner.includes(" | ") ? `(${inner})[]` : `${inner}[]`
}

function objectText(node: SchemaNode, depth: number): string {
  if (isOpen(node))
    return `Record<string, ${typeText(node.additionalProperties as SchemaNode, depth + 1)}>`
  const names = Object.keys(node.properties ?? {})
  if (!names.length || depth > 0) return "object"
  const required = new Set(node.required)
  return `{ ${names.map((name) => (required.has(name) ? name : `${name}?`)).join(", ")} }`
}

/** Тип поля одним рядком: вкладений об'єкт — лише назви полів, глибше — `object`. */
function typeText(node: SchemaNode | undefined, depth = 0): string {
  if (!node || !Object.keys(node).length) return "any"
  if (node.const !== undefined) return JSON.stringify(node.const)
  if (node.enum)
    return node.enum.map((value) => JSON.stringify(value)).join(" | ")
  const variants = node.anyOf ?? node.oneOf
  if (variants)
    return unique(variants.map((variant) => typeText(variant, depth))).join(
      " | ",
    )
  if (node.allOf)
    return unique(node.allOf.map((part) => typeText(part, depth))).join(" & ")
  if (node.$ref) return "object"
  if (Array.isArray(node.type)) return node.type.join(" | ")
  if (node.type === "array") return arrayText(node.items, depth)
  if (node.type === "object") return objectText(node, depth)
  if (node.type === "string" && node.format) return `string (${node.format})`
  return typeof node.type === "string" ? node.type : "any"
}

function fieldsText(node: SchemaNode): string {
  const required = new Set(node.required)
  const fields = Object.entries(node.properties ?? {}).map(
    ([name, field]) =>
      `${required.has(name) ? name : `${name}?`}: ${typeText(field)}`,
  )
  // Поля поза схемою (розширення проекту) сервер не відкидає.
  if (node.additionalProperties && node.properties) fields.push("…")
  return fields.join(", ")
}

/** Поля верхнього рівня; об'єднання — варіанти через «або». */
function schemaText(schema: z.ZodType): string {
  // Сервер віддає й приймає те, що схема бере на вході: значення до перетворень і типових.
  const node = z.toJSONSchema(schema, {
    io: "input",
    unrepresentable: "any",
  }) as SchemaNode
  const variants = node.anyOf ?? node.oneOf
  if (variants?.every((variant) => variant.properties))
    return variants.map((variant) => `{ ${fieldsText(variant)} }`).join(" або ")
  if (node.properties) return fieldsText(node) || "порожній об'єкт"
  return typeText(node)
}

const code = (text: string) => `\`${text.replaceAll("|", "\\|")}\``

function requestText(endpoint: Endpoint): string {
  if (endpoint.form)
    return `форма \`multipart/form-data\`: ${endpoint.form.map(code).join(", ")}`
  if (!endpoint.request) return "—"
  return typeof endpoint.request === "string"
    ? SHAPES[endpoint.request]
    : code(schemaText(endpoint.request))
}

function responseText(endpoint: Endpoint): string {
  if (!endpoint.response) return "—"
  return typeof endpoint.response === "string"
    ? SHAPES[endpoint.response]
    : code(schemaText(endpoint.response))
}

/** `—` — коди адреси ще не описано: чого чекати, каже ADR зі стовпця «Норма». */
const errorsText = ({ errors }: Endpoint): string =>
  errors ? errors.map(code).join(", ") : "—"

/** Довший опис, що повторюється в таблиці, пишемо раз: далі — посилання на першу адресу з ним. */
const REPEAT_MIN_LENGTH = 100

const ACCESS_NAMES = {
  guest: "без входу",
  "signing-in": "між кроками входу",
} as const satisfies Record<NonNullable<Endpoint["access"]>, string>

const COLUMN_NAMES = { request: "тіло", response: "відповідь" } as const
type Column = keyof typeof COLUMN_NAMES

function endpointTable(endpoints: EndpointMap): string[] {
  const first = new Map<string, { address: string; column: Column }>()
  const once = (text: string, address: string, column: Column) => {
    if (text.length < REPEAT_MIN_LENGTH) return text
    const seen = first.get(text)
    if (!seen) {
      first.set(text, { address, column })
      return text
    }
    // Той самий рядок: відповідь повторює тіло запиту.
    return seen.address === address
      ? "ті самі поля, що в тілі запиту"
      : `як ${COLUMN_NAMES[seen.column]} ${seen.address}`
  }
  return [
    "| Адреса | Тіло запиту | Відповідь | Помилки | Норма |",
    "| --- | --- | --- | --- | --- |",
    ...Object.values(endpoints).map((endpoint) => {
      const address = `\`${endpoint.method} ${endpoint.path}\``
      const request = once(requestText(endpoint), address, "request")
      const response = once(responseText(endpoint), address, "response")
      const access = endpoint.access
        ? ` (${ACCESS_NAMES[endpoint.access]})`
        : ""
      return `| ${address}${access} | ${request} | ${response} | ${errorsText(endpoint)} | ${endpoint.norm} |`
    }),
  ]
}

function moduleSection(module: ModuleReference): string[] {
  const lines = [`### ${module.id}`, ""]
  if (module.resources.length)
    lines.push(
      "| Ресурс | Дії права |",
      "| --- | --- |",
      ...module.resources.map(
        (resource) =>
          `| \`${resource.name}\` | ${resource.actions?.map(code).join(", ") ?? "без прав: кожен бачить лише своє"} |`,
      ),
      "",
    )
  if (Object.keys(module.endpoints).length)
    lines.push(
      "Свої адреси модуля:",
      "",
      ...endpointTable(module.endpoints),
      "",
    )
  return lines
}

const HEADER = [
  "# Довідник API",
  "",
  "> Файл кіта erp-ui: згенеровано з переліку адрес (`API_ENDPOINTS` у `lib/api-endpoints` і `contract.ts` модулів)",
  "> і оновлюється разом із кітом. Руками його не правимо. Рішення про перелік — ADR-0109 кіта.",
  "",
  "Шляхи — від початку адрес API (`API_PREFIX`, типово `/api/v1`). Запит несе компанію в `X-Company-Id` і мову в",
  "`Accept-Language`, відповідь — кінець сесії в `X-Session-Expires-At`. Формат списку, помилок і версії запису —",
  "`SPEC.md`, §17, і ADR зі стовпця «Норма». Точні правила полів (довжини, формати, залежності) — у zod-схемах",
  "поруч із картою адрес: стовпці «Тіло запиту» й «Відповідь» показують лише поля верхнього рівня, `?` позначає",
  "необов'язкове поле, `…` — поля розширення проекту.",
  "",
  "Позначка «без входу» — адреса працює без сесії; «між кроками входу» — для людини, що почала вхід. Решта, як і",
  "друга група без початого входу, без сесії відповідає 401 `unauthenticated`. Стовпець",
  "«Помилки» — коди відмов понад спільні для всіх (401 `unauthenticated`, 429 `rate_limited`, 5xx); `—` — коди",
  "адреси ще не описано, чого чекати — у ADR зі стовпця «Норма». Чи сервер так і відповідає, перевіряє набір",
  "`tools/conformance` (ADR-0126).",
  "",
]

const codeList = (codes: readonly string[]) =>
  codes.map((code) => `\`${code}\``).join(", ")

/** Розділ «Помилки й краї» з переліку кодів (`lib/api-errors`, ADR-0111). */
function errorsSection(): string[] {
  return [
    "## Помилки й краї",
    "",
    "Відповідь-помилка — `{ code, message, fieldErrors?, providerCode?, providerMessage?, current? }` з",
    "HTTP-статусом (ADR-0002). Перелік кодів — `lib/api-errors` (ADR-0111): код пишеться малими літерами з `_`.",
    "",
    "| Код | Статус |",
    "| --- | --- |",
    ...Object.entries(API_ERROR_STATUS).map(
      ([code, status]) =>
        `| \`${code}\` | ${code === "server" ? "5xx" : String(status)} |`,
    ),
    "",
    `Коди, які ставить клієнт (сервер їх не шле): ${codeList(CLIENT_ERROR_CODES)}.`,
    "",
    `Спільні коди полів у \`fieldErrors\` (\`поле → код\`): ${codeList(Object.values(FIELD_ERROR_CODES))}. Свої коди`,
    "контракту (`period_locked`, `exceeds_debt`, `year_required`) — у шапці його файла й ADR зі стовпця «Норма».",
    "Сервер на TypeScript зводить помилку zod до коду функцією `zodFieldErrors`.",
    "",
    "Краї (ADR-0111):",
    "",
    `- \`perPage\` понад ${String(MAX_PER_PAGE)} — 422 \`validation\`, \`fieldErrors: { perPage: "too_large" }\`; сторінку сервер не обрізає.`,
    `  Службові стрічки (журнал аудиту, сповіщення, сесії, входи, доставки вебхука, стрічка запису, «Мої справи»,`,
    `  збережені види) мають стелю ${String(FEED_MAX_PER_PAGE)} і понад неї відмовляють так само.`,
    "- `page` і `perPage` — цілі від 1: не число чи дріб — 422 `invalid` біля параметра, менше 1 — `too_small`",
    "  (ADR-0126); порожній параметр — як відсутній.",
    "- Фільтр за полем, якого ресурс не має, — 422 `validation` з `unknown_field` біля ключа, як він прийшов",
    '  (`{ salary_gte: "unknown_field" }`); сортування за таким полем — `{ sort: "unknown_field" }`, сума —',
    '  `{ sumOf: "unknown_field" }`.',
    "- `q` — пошук підрядка без урахування регістру по полях пошуку ресурсу.",
    "- Сортування: порожні значення (`null`) — останніми за зростанням і першими за спаданням; рядки — за",
    "  правилами мови компанії.",
    "- `requestId` — ключ ідемпотентності в межах компанії й адреси, живе не менше доби: повтор із тим самим",
    "  тілом повертає перший результат, з іншим тілом — 409 `request_id_reused`.",
    "- Дата документа — календарний день `РРРР-ММ-ДД`; значення з часом — 422 `invalid` біля поля (ADR-0112).",
    "",
  ]
}

export function renderApiReference(
  groups: readonly EndpointGroup[],
  modules: readonly ModuleReference[],
): string {
  return [
    ...HEADER,
    ...groups.flatMap((group) => [
      `## ${group.title}`,
      "",
      `Карта: ${group.source}.`,
      "",
      ...endpointTable(group.endpoints),
      "",
    ]),
    "## Ресурси модулів",
    "",
    "Кожен ресурс відповідає на загальні адреси ресурсу (розділ «Записи ресурсу»): замість `:resource` —",
    "назва ресурсу, запис — за схемою з `contract.ts` модуля. Право — `<ресурс>:<дія>`.",
    "",
    ...modules.flatMap(moduleSection),
    ...errorsSection(),
  ]
    .join("\n")
    .replace(/\n+$/, "\n")
}
