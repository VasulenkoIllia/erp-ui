/**
 * Лист у бренді компанії (PF08, ADR-0128): тема, текст і кнопка → HTML і простий текст листа. Чисті функції без
 * React і без DOM: у браузері з них збирає перегляд `erp/email-preview`, а сервер на TypeScript надсилає той
 * самий HTML. Сервер іншою мовою бере готовий HTML з перегляду як зразок верстки.
 *
 * - Поштові програми не знають змінних CSS, `<style>` і flex: верстка таблицями, стилі в рядку, кольори — hex
 *   палітри компанії (`lib/email-colors`). Лист завжди світлий, як аркуш друку (ADR-0062).
 * - Чужого HTML тут немає: текст — документ кіта (ADR-0052) через `toRichText`, кожен рядок екрановано, посилання
 *   проходить `safeLinkHref`. HTML вхідного листа цей файл не показує й не очищає.
 * - Логотип — растровий: `https:` (адреса має жити довго й відкриватись без сесії) чи `cid:` вкладеного файла. SVG
 *   і `blob:` пошта не показує, тоді в шапці назва компанії. `data:` видно в перегляді, а Gmail його прибирає:
 *   сервер підставляє адресу чи вкладення.
 * - Поруч із HTML завжди йде простий текст (`renderEmailText`): його читають пошта без HTML і фільтри спаму.
 */
import {
  toPalette,
  PALETTES,
  type Palette,
} from "@/registry/lib/appearance-core"
import type { CompanyProfile } from "@/registry/lib/company"
import { EMAIL_COLORS, type EmailColors } from "@/registry/lib/email-colors"
import type { Language } from "@/registry/lib/i18n-core"
import {
  safeLinkHref,
  toRichText,
  type RichTextBlock,
  type RichTextInline,
  type RichTextTextNode,
} from "@/registry/lib/rich-text"

/** Вигляд листа: чий він. */
export interface EmailBrand {
  readonly companyName: string
  readonly logoUrl?: string | null
  /** Палітра компанії; немає — типова палітра кіта. */
  readonly palette?: Palette | null
  /** Рядки підвалу: повна назва, адреса, телефон. */
  readonly footer?: readonly string[]
}

export interface EmailContent {
  readonly language: Language
  readonly subject: string
  /** Рядок поруч із темою в переліку листів. */
  readonly preheader?: string
  /** Документ `lib/rich-text` чи простий текст. */
  readonly body: unknown
  /** Код входу великим шрифтом. */
  readonly code?: string
  readonly action?: { readonly label: string; readonly href: string }
  /** Дрібний текст під кнопкою: скільки діє посилання, що робити, якщо лист не вам. */
  readonly note?: string
}

/** Вигляд листа з профілю компанії (модуль A1). */
export const emailBrandOf = (
  company: Pick<
    CompanyProfile,
    | "name"
    | "legalName"
    | "logoUrl"
    | "palette"
    | "address"
    | "phone"
    | "email"
    | "website"
  >,
): EmailBrand => ({
  companyName: company.name,
  logoUrl: company.logoUrl,
  palette: toPalette(company.palette),
  footer: [
    company.legalName,
    company.address,
    [company.phone, company.email, company.website].filter(Boolean).join(", "),
  ].filter((line): line is string => Boolean(line)),
})

const FONT =
  "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:24px"
const SMALL = "font-size:13px;line-height:20px"
const PARAGRAPH_GAP = "margin:0 0 12px"

/** Рядок під кнопкою: не кожна пошта дає її натиснути. */
const LINK_FALLBACK: Readonly<Record<Language, string>> = {
  uk: "Якщо кнопка не працює, відкрийте адресу:",
  en: "If the button does not work, open this address:",
  ru: "Если кнопка не работает, откройте адрес:",
  de: "Falls die Schaltfläche nicht funktioniert, öffnen Sie diese Adresse:",
}

const HTML_ENTITIES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char] ?? char)

const RASTER_DATA = /^data:image\/(?:png|jpeg|gif);base64,[a-z0-9+/=]+$/i

/** Адреса логотипа, яку покаже пошта; інакше `null`, і в шапці — назва компанії. */
export function emailLogoUrl(value: string | null | undefined): string | null {
  if (!value) return null
  if (RASTER_DATA.test(value) || /^cid:[^\s<>"]+$/i.test(value)) return value
  try {
    const { protocol, pathname, href } = new URL(value)
    return protocol === "https:" && !/\.svg$/i.test(pathname) ? href : null
  } catch {
    return null
  }
}

/* ---------------------------------- Текст листа ---------------------------------- */

function textHtml(node: RichTextTextNode, colors: EmailColors): string {
  let html = escapeHtml(node.text)
  for (const mark of node.marks ?? []) {
    if (mark.type === "link")
      html = `<a href="${escapeHtml(mark.attrs.href)}" target="_blank" rel="noopener noreferrer" style="color:${colors.primary};text-decoration:underline">${html}</a>`
    else if (mark.type === "bold") html = `<strong>${html}</strong>`
    else html = `<em>${html}</em>`
  }
  return html
}

function inlineHtml(node: RichTextInline, colors: EmailColors): string {
  switch (node.type) {
    case "text":
      return textHtml(node, colors)
    case "mention":
      return escapeHtml(`@${node.attrs.label}`)
    case "hardBreak":
      return "<br>"
  }
}

function blockHtml(block: RichTextBlock, colors: EmailColors): string {
  const blocks = (children: readonly RichTextBlock[]) =>
    children.map((child) => blockHtml(child, colors)).join("")
  switch (block.type) {
    case "paragraph": {
      const text = (block.content ?? [])
        .map((node) => inlineHtml(node, colors))
        .join("")
      // Порожній абзац — відступ, який людина зробила сама: без вмісту пошта його згорнула б.
      return `<p style="${PARAGRAPH_GAP}">${text || "&nbsp;"}</p>`
    }
    case "blockquote":
      return `<blockquote style="${PARAGRAPH_GAP};padding:0 0 0 12px;border-left:3px solid ${colors.border};color:${colors.mutedForeground}">${blocks(block.content)}</blockquote>`
    case "bulletList":
    case "orderedList": {
      const tag = block.type === "bulletList" ? "ul" : "ol"
      const start =
        block.type === "orderedList" && block.attrs
          ? ` start="${String(block.attrs.start)}"`
          : ""
      const items = block.content
        .map((item) => `<li>${blocks(item.content)}</li>`)
        .join("")
      return `<${tag}${start} style="${PARAGRAPH_GAP};padding:0 0 0 24px">${items}</${tag}>`
    }
  }
}

/* ------------------------------------ Верстка ------------------------------------ */

const TABLE = `role="presentation" cellpadding="0" cellspacing="0" border="0"`

function headerHtml(brand: EmailBrand, colors: EmailColors): string {
  const logo = emailLogoUrl(brand.logoUrl)
  const name = escapeHtml(brand.companyName)
  return logo
    ? `<img src="${escapeHtml(logo)}" alt="${name}" height="40" style="display:block;height:40px;width:auto;max-width:240px;border:0">`
    : `<span style="font-size:18px;font-weight:600;color:${colors.foreground}">${name}</span>`
}

const codeHtml = (code: string, colors: EmailColors) =>
  `<p style="margin:0 0 16px;font-size:28px;line-height:36px;font-weight:700;letter-spacing:4px;color:${colors.foreground}">${escapeHtml(code)}</p>`

function actionHtml(
  { action, language }: EmailContent,
  colors: EmailColors,
): string {
  const href = action ? safeLinkHref(action.href) : null
  if (!action || !href) return ""
  const address = escapeHtml(href)
  return (
    `<table ${TABLE} style="margin:16px 0"><tr><td bgcolor="${colors.primary}" style="border-radius:8px">` +
    `<a href="${address}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;font-weight:600;color:${colors.primaryForeground};text-decoration:none">${escapeHtml(action.label)}</a>` +
    `</td></tr></table>` +
    `<p style="${PARAGRAPH_GAP};${SMALL};color:${colors.mutedForeground};word-break:break-all">${LINK_FALLBACK[language]} <a href="${address}" target="_blank" rel="noopener noreferrer" style="color:${colors.primary}">${address}</a></p>`
  )
}

const smallHtml = (lines: readonly string[], colors: EmailColors) =>
  lines
    .map(
      (line) =>
        `<p style="margin:0 0 4px;${SMALL};color:${colors.mutedForeground}">${escapeHtml(line)}</p>`,
    )
    .join("")

/** HTML листа цілком, від `<!doctype html>`. */
export function renderEmailHtml(
  content: EmailContent,
  brand: EmailBrand,
): string {
  const colors = EMAIL_COLORS[brand.palette ?? PALETTES[0]]
  const body = toRichText(content.body)
    .content.map((block) => blockHtml(block, colors))
    .join("")
  const preheader = content.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(content.preheader)}</div>`
    : ""
  const row = (html: string, style: string) =>
    `<tr><td style="${FONT};color:${colors.foreground};${style}">${html}</td></tr>`
  return [
    "<!doctype html>",
    `<html lang="${content.language}">`,
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(content.subject)}</title></head>`,
    `<body style="margin:0;padding:0;background-color:${colors.background}">`,
    preheader,
    `<table ${TABLE} width="100%" style="background-color:${colors.background}"><tr><td align="center" style="padding:24px 12px">`,
    // Outlook не знає `max-width`: ширину йому дає своя таблиця.
    `<!--[if mso]><table ${TABLE} width="600"><tr><td><![endif]-->`,
    `<table ${TABLE} width="100%" style="max-width:600px;text-align:left">`,
    row(headerHtml(brand, colors), "padding:0 8px 16px"),
    row(
      body +
        (content.code ? codeHtml(content.code, colors) : "") +
        actionHtml(content, colors) +
        (content.note ? smallHtml([content.note], colors) : ""),
      `padding:24px;background-color:${colors.card};border:1px solid ${colors.border};border-top:4px solid ${colors.primary};border-radius:8px;word-break:break-word`,
    ),
    row(smallHtml(brand.footer ?? [], colors), "padding:16px 8px 0"),
    "</table>",
    "<!--[if mso]></td></tr></table><![endif]-->",
    "</td></tr></table>",
    "</body></html>",
  ].join("\n")
}

/* --------------------------------- Простий текст --------------------------------- */

const plainText = (node: RichTextInline): string => {
  if (node.type === "hardBreak") return "\n"
  return node.type === "mention" ? `@${node.attrs.label}` : node.text
}

const hrefOf = (node: RichTextInline | undefined) =>
  node?.type === "text"
    ? node.marks?.find((mark) => mark.type === "link")?.attrs.href
    : undefined

/** Адреса — раз після всього тексту посилання: оформлення чи підставлене значення ділить його на вузли. */
function inlineText(nodes: readonly RichTextInline[]): string {
  let text = ""
  let linkStart = 0
  for (const [index, node] of nodes.entries()) {
    const href = hrefOf(node)
    if (href !== hrefOf(nodes[index - 1])) linkStart = text.length
    text += plainText(node)
    const isLinkEnd = href !== undefined && href !== hrefOf(nodes[index + 1])
    if (isLinkEnd && safeLinkHref(text.slice(linkStart)) !== href)
      text += ` (${href})`
  }
  return text
}

/** Кожен рядок блока з відступом: перший — з позначкою пункту. */
const prefixed = (text: string, first: string, rest: string) =>
  text
    .split("\n")
    .map((line, index) => `${index ? rest : first}${line}`)
    .join("\n")

function blockText(block: RichTextBlock): string {
  switch (block.type) {
    case "paragraph":
      return inlineText(block.content ?? [])
    case "blockquote":
      return prefixed(block.content.map(blockText).join("\n"), "> ", "> ")
    case "bulletList":
    case "orderedList": {
      const start =
        block.type === "orderedList" ? (block.attrs?.start ?? 1) : null
      return block.content
        .map((item, index) => {
          const mark = start === null ? "- " : `${String(start + index)}. `
          const text = item.content.map(blockText).join("\n")
          return prefixed(text, mark, " ".repeat(mark.length))
        })
        .join("\n")
    }
  }
}

/** Простий текст того самого листа: друга частина `multipart/alternative`. */
export function renderEmailText(
  content: EmailContent,
  brand: EmailBrand,
): string {
  const href = content.action ? safeLinkHref(content.action.href) : null
  return [
    toRichText(content.body).content.map(blockText).join("\n\n"),
    content.code,
    content.action && href ? `${content.action.label}: ${href}` : undefined,
    content.note,
    (brand.footer?.length ? brand.footer : [brand.companyName]).join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n")
}
