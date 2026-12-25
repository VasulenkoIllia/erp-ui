/**
 * Шаблони листів і готові відповіді компанії (ADR-0128) одним переліком: їх десятки, а не тисячі, тож пошук іде
 * в пам'яті. Без права `message-templates:read` запиту немає.
 */
import * as React from "react"

import { useCompanyId } from "@/registry/hooks/use-company"
import { useHasPermission } from "@/registry/hooks/use-me"
import { MAX_PER_PAGE } from "@/registry/lib/api"
import { companyScope } from "@/registry/lib/company-scope"
import {
  isTemplateFor,
  MESSAGE_TEMPLATES,
  type MessageTemplate,
  type MessageTemplateKind,
} from "@/registry/lib/message-templates"
import { useGetList } from "@/registry/lib/ra-core"

export function useMessageTemplates(
  kind: MessageTemplateKind,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const companyId = useCompanyId()
  const canRead = useHasPermission(MESSAGE_TEMPLATES, "read")
  const query = useGetList<MessageTemplate>(
    MESSAGE_TEMPLATES,
    {
      pagination: { page: 1, perPage: MAX_PER_PAGE },
      sort: { field: "name", order: "ASC" },
      filter: { kind },
      meta: companyScope(companyId),
    },
    { enabled: enabled && canRead },
  )
  return { ...query, canRead }
}

/** Лише ті, що підходять запису ресурсу: свої й «для будь-яких». */
export function useTemplatesFor(
  kind: MessageTemplateKind,
  resource: string | undefined,
  enabled: boolean,
) {
  const query = useMessageTemplates(kind, { enabled })
  const templates = React.useMemo(
    () => query.data?.filter((template) => isTemplateFor(template, resource)),
    [query.data, resource],
  )
  return { ...query, templates }
}
