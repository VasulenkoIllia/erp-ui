import * as React from "react"

import { SegmentedControl } from "@/registry/erp/segmented-control"
import {
  renderEmailHtml,
  type EmailBrand,
  type EmailContent,
} from "@/registry/lib/email-html"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukEmail } from "@/registry/lib/i18n-uk-email"
import { cn } from "@/registry/lib/utils"

/**
 * Перегляд листа в бренді компанії (PF08, ADR-0128): той самий HTML, що піде отримувачу, на ширині комп'ютера
 * й телефона.
 *
 * - Ізоляція: iframe із `sandbox` без скриптів і CSP, що дозволяє лише зображення й стилі в рядку. HTML будує
 *   `renderEmailHtml` з документа кіта; чужого HTML (вхідного листа) цей компонент не показує.
 * - `allow-same-origin` — лише щоб виміряти висоту: скриптів у кадрі немає, тож права сторінки він не дає.
 * - Аркуш світлий в обох темах, як лист у пошті.
 */
export interface EmailPreviewProps {
  content: EmailContent
  brand: EmailBrand
  className?: string
}

const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`

/** Лист не потребує своєї прокрутки: кадр завжди на висоту вмісту. */
const MIN_HEIGHT_PX = 240

type PreviewWidth = "desktop" | "phone"

export function EmailPreview({ content, brand, className }: EmailPreviewProps) {
  const t = useErpUiT(ukEmail)
  const [width, setWidth] = React.useState<PreviewWidth>("desktop")
  const [height, setHeight] = React.useState(MIN_HEIGHT_PX)
  const frame = React.useRef<HTMLIFrameElement>(null)
  const observer = React.useRef<ResizeObserver>(undefined)
  const html = React.useMemo(
    () => renderEmailHtml(content, brand).replace("<head>", `<head>${CSP}`),
    [content, brand],
  )
  React.useEffect(
    () => () => {
      observer.current?.disconnect()
    },
    [],
  )
  // Кадр завантажився наново (новий вміст): стежимо вже за його тілом.
  const watchHeight = () => {
    observer.current?.disconnect()
    const body = frame.current?.contentDocument?.body
    if (!body) return
    const measure = () => {
      setHeight(Math.max(MIN_HEIGHT_PX, Math.ceil(body.scrollHeight)))
    }
    observer.current = new ResizeObserver(measure)
    observer.current.observe(body)
    measure()
  }
  return (
    <div
      data-slot="email-preview"
      className={cn("@container min-w-0 space-y-3", className)}
    >
      <SegmentedControl
        aria-label={t("emailPreview.width")}
        // На вузькому контейнері обидві ширини однакові: перемикати нічого.
        className="hidden @lg:flex"
        value={width}
        onValueChange={setWidth}
        options={[
          { value: "desktop", label: t("emailPreview.desktop") },
          { value: "phone", label: t("emailPreview.phone") },
        ]}
      />
      <div className="overflow-hidden rounded-lg border bg-muted">
        <iframe
          ref={frame}
          title={t("emailPreview.frame", {
            subject: content.subject || t("emailPreview.noSubject"),
          })}
          sandbox="allow-same-origin"
          srcDoc={html}
          onLoad={watchHeight}
          style={{ height }}
          className={cn(
            "bg-white mx-auto block w-full border-0", // erp-ui: allow-raw-value — аркуш листа білий в обох темах, як друк
            width === "phone" && "@lg:max-w-sm",
          )}
        />
      </div>
    </div>
  )
}
