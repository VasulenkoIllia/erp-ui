import { FileTextIcon, MessageSquareTextIcon } from "lucide-react"

import { InsertMenu } from "@/registry/erp/insert-menu"
import { useTemplatesFor } from "@/registry/hooks/use-message-templates"
import { useApiErrorMessage } from "@/registry/hooks/use-api-error-message"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukEmail } from "@/registry/lib/i18n-uk-email"
import { LANGUAGE_NAMES } from "@/registry/lib/language-names"
import type {
  MessageTemplate,
  MessageTemplateKind,
} from "@/registry/lib/message-templates"
import { richTextToPlain } from "@/registry/lib/rich-text"
import { Button } from "@/registry/ui/button"

/**
 * Вибір шаблону листа чи готової відповіді з пошуком за назвою (UI12, ADR-0128), частина `erp/email-composer`.
 * Показує свої для ресурсу запису й «для будь-яких»; без права читати шаблони кнопки немає.
 */
const ICONS = { email: FileTextIcon, reply: MessageSquareTextIcon } as const

export function MessageTemplateMenu({
  kind,
  resource,
  onPick,
}: {
  kind: MessageTemplateKind
  resource?: string
  onPick: (template: MessageTemplate) => void
}) {
  const t = useErpUiT(ukEmail)
  const errorText = useApiErrorMessage()
  const { templates, isPending, error, refetch, canRead, fetchStatus } =
    useTemplatesFor(kind, resource, true)
  if (!canRead) return null
  // Без мережі запит на паузі: «Завантаження» тривало б без кінця.
  const isOffline = isPending && fetchStatus === "paused"
  const statusText = () => {
    if (templates)
      return templates.length ? undefined : t(`messageTemplates.empty.${kind}`)
    if (error) return errorText(error)
    return t(isOffline ? "messageTemplates.failed" : "messageTemplates.loading")
  }
  const Icon = ICONS[kind]
  const hintOf = ({ subject, body, language }: MessageTemplate) =>
    [
      language ? LANGUAGE_NAMES[language] : undefined,
      kind === "email" ? subject : richTextToPlain(body),
    ]
      .filter(Boolean)
      .join(" · ")
  return (
    <InsertMenu
      label={t(
        kind === "email" ? "emailComposer.template" : "emailComposer.reply",
      )}
      icon={<Icon aria-hidden />}
      // Шаблон замінює весь лист: курсора в тексті немає, а заміна ще може спитати підтвердження.
      focusAfterPick={kind === "email" ? "button" : "text"}
      searchLabel={t("messageTemplates.search")}
      notFoundText={t("messageTemplates.notFound")}
      statusText={statusText()}
      groups={[
        {
          id: kind,
          items: (templates ?? []).map((template) => ({
            id: template.id,
            label: template.name,
            hint: hintOf(template),
          })),
        },
      ]}
      footer={
        !templates && (error || isOffline) ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              void refetch()
            }}
          >
            {t("messageTemplates.retry")}
          </Button>
        ) : undefined
      }
      onPick={(id) => {
        const template = templates?.find((item) => item.id === id)
        if (template) onPick(template)
      }}
    />
  )
}
