/**
 * Змінні листа (UI12, ADR-0128): мітка `{customer.name}` у темі, тексті листа чи готовій відповіді. Запис
 * мітки той самий, що в шаблоні .docx (ADR-0087), тож людина вчить його раз, а перелік змінних документа
 * підходить обом.
 *
 * - Мітка — латиниця, цифри, `_` і крапки між частинами; пробіли біля дужок не рахуються. `{ну добре}` — текст.
 * - Мітка — звичайний текст, а не свій вузол документа: шаблон переживає сервер, вставлення й стару версію кіта.
 *   Оформлення може розрізати її на кілька шматків («жирна» половина), тож шукаємо її в тексті цілого абзацу.
 * - Мітка в адресі посилання (`https://pay.example/{number}`) — така сама: значення стає в адресу закодованим.
 * - Значення стає простим текстом з оформленням початку мітки; переноси рядків у ньому — розриви рядка.
 *   Мітка з порожнім чи невідомим значенням лишається в тексті: її видно, і лист із нею не йде.
 */
import {
  toRichText,
  type RichTextBlock,
  type RichTextDoc,
  type RichTextInline,
  type RichTextListItem,
  type RichTextTextNode,
} from "@/registry/lib/rich-text"

/** Значення змінних за ключем: `{ "customer.name": "ТОВ «Зоря»" }`. */
export type LetterValues = Readonly<Record<string, string>>

/** Змінна: підпис мовою інтерфейсу, значення мовою листа. */
export interface LetterVariable {
  /** Ключ мітки: `customer.name`. */
  readonly key: string
  readonly label: string
  /** Порожнє — мітка лишається в листі, доки людина не впише значення. */
  readonly value: string
  /** Довге значення: адреса, реквізити. */
  readonly isMultiline?: boolean
}

/** Група змінних. Групи шаблону .docx (`TemplateVariables.groups`, ADR-0087) підходять як є. */
export interface LetterVariableGroup {
  readonly id: string
  readonly label: string
  readonly variables: readonly LetterVariable[]
}

export const letterValuesOf = (
  groups: readonly LetterVariableGroup[],
): LetterValues =>
  Object.fromEntries(
    groups.flatMap(({ variables }) =>
      variables.map(({ key, value }) => [key, value]),
    ),
  )

const NAME = "[A-Za-z][A-Za-z0-9_]*(?:\\.[A-Za-z0-9_]+)*"
const TOKEN_SOURCE = `\\{[ \\u00a0]*(${NAME})[ \\u00a0]*\\}`

/** Місце мітки в рядку. */
export interface LetterToken {
  readonly key: string
  readonly start: number
  readonly end: number
}

/** Мітка, як її пишуть у шаблоні. */
export const letterTokenText = (key: string) => `{${key}}`

/** Усі мітки рядка в порядку появи. */
export const letterTokensIn = (text: string): readonly LetterToken[] =>
  Array.from(text.matchAll(new RegExp(TOKEN_SOURCE, "g")), (match) => ({
    key: match[1] ?? "",
    start: match.index,
    end: match.index + match[0].length,
  }))

/** Значення, яким можна замінити мітку: лише власне поле (`{constructor}` — невідома) і не порожнє. */
function valueOf(values: LetterValues, key: string): string | null {
  if (!Object.hasOwn(values, key)) return null
  const value = values[key]?.trim()
  return value ? value : null
}

/** Рядок (тема листа) із підставленими значеннями: він лишається одним рядком. */
export function fillLetterText(text: string, values: LetterValues): string {
  return text.replace(new RegExp(TOKEN_SOURCE, "g"), (token, key: string) => {
    const value = valueOf(values, key)
    return value === null ? token : value.replace(/\s+/g, " ")
  })
}

/** Мітка в адресі посилання: дужки й пробіли `URL` уже міг закодувати. */
const HREF_TOKEN_SOURCE = `(?:\\{|%7B)(?:%20)*(${NAME})(?:%20)*(?:\\}|%7D)`
const hrefTokens = () => new RegExp(HREF_TOKEN_SOURCE, "gi")

/** Адреса з підставленими значеннями: закодоване значення її частин не ділить. */
const fillHref = (href: string, values: LetterValues) =>
  href.replace(hrefTokens(), (token, key: string) => {
    const value = valueOf(values, key)
    return value === null ? token : encodeURIComponent(value)
  })

const fillLinks = (
  node: RichTextInline,
  values: LetterValues,
): RichTextInline =>
  isText(node) && node.marks
    ? {
        ...node,
        marks: node.marks.map((mark) =>
          mark.type === "link"
            ? { ...mark, attrs: { href: fillHref(mark.attrs.href, values) } }
            : mark,
        ),
      }
    : node

const isText = (node: RichTextInline): node is RichTextTextNode =>
  node.type === "text"

const textLike = (node: RichTextTextNode, text: string): RichTextTextNode => ({
  ...node,
  text,
})

/** Значення з оформленням мітки: перенос рядка в адресі — розрив рядка, а не зниклий символ. */
const valueNodes = (node: RichTextTextNode, value: string): RichTextInline[] =>
  value
    .split(/\r?\n/)
    .flatMap((line, index): RichTextInline[] => [
      ...(index ? [{ type: "hardBreak" } as const] : []),
      ...(line ? [textLike(node, line)] : []),
    ])

/** Сусідні текстові вузли з підставленими значеннями: мітку може різати межа вузлів. */
function fillTextRun(
  run: readonly RichTextTextNode[],
  values: LetterValues,
): RichTextInline[] {
  const tokens = letterTokensIn(run.map((node) => node.text).join(""))
  const filled = tokens.flatMap((token) => {
    const value = valueOf(values, token.key)
    return value === null ? [] : [{ ...token, value }]
  })
  if (!filled.length) return [...run]
  const result: RichTextInline[] = []
  let offset = 0
  for (const node of run) {
    const nodeEnd = offset + node.text.length
    let position = offset
    const keep = (until: number) => {
      const text = node.text.slice(position - offset, until - offset)
      if (text) result.push(textLike(node, text))
    }
    for (const { start, end, value } of filled) {
      if (end <= position || start >= nodeEnd) continue
      if (start >= offset) {
        keep(start)
        result.push(...valueNodes(node, value))
      }
      position = Math.min(end, nodeEnd)
    }
    keep(nodeEnd)
    offset = nodeEnd
  }
  return result
}

/** Рядкові вузли абзацу: згадка й розрив рядка ділять текст, мітка через них не проходить. */
function mapInline(
  nodes: readonly RichTextInline[],
  onRun: (run: readonly RichTextTextNode[]) => RichTextInline[],
): RichTextInline[] {
  const result: RichTextInline[] = []
  let run: RichTextTextNode[] = []
  const flush = () => {
    if (run.length) result.push(...onRun(run))
    run = []
  }
  for (const node of nodes) {
    if (isText(node)) run.push(node)
    else {
      flush()
      result.push(node)
    }
  }
  flush()
  return result
}

function mapBlock(
  block: RichTextBlock,
  onRun: (run: readonly RichTextTextNode[]) => RichTextInline[],
): RichTextBlock {
  switch (block.type) {
    case "paragraph":
      return block.content
        ? { ...block, content: mapInline(block.content, onRun) }
        : block
    case "blockquote":
      return {
        ...block,
        content: block.content.map((child) => mapBlock(child, onRun)),
      }
    case "bulletList":
    case "orderedList":
      return {
        ...block,
        content: block.content.map((item): RichTextListItem => ({
          ...item,
          content: item.content.map((child) => mapBlock(child, onRun)),
        })),
      }
  }
}

/** Текст листа з підставленими значеннями; оформлення й решта міток лишаються. */
export function fillLetterBody(
  body: unknown,
  values: LetterValues,
): RichTextDoc {
  const doc = toRichText(body)
  return {
    type: "doc",
    content: doc.content.map((block) =>
      mapBlock(block, (run) =>
        fillTextRun(run, values).map((node) => fillLinks(node, values)),
      ),
    ),
  }
}

/** Ключі міток у темі й тексті без повторів, у порядку появи: що ще не підставлено. */
export function letterTokenKeys(
  subject: string,
  body: unknown,
): readonly string[] {
  const keys = new Set(letterTokensIn(subject).map(({ key }) => key))
  for (const block of toRichText(body).content)
    mapBlock(block, (run) => {
      const text = run.map((node) => node.text).join("")
      for (const { key } of letterTokensIn(text)) keys.add(key)
      for (const mark of run.flatMap((node) => node.marks ?? []))
        if (mark.type === "link")
          for (const [, key = ""] of mark.attrs.href.matchAll(hrefTokens()))
            keys.add(key)
      return [...run]
    })
  return [...keys]
}
