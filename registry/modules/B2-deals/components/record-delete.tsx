import { DocumentDeleteAction } from "@/components/erp/document-delete-action"

import { DEALS, LEADS, type Deal, type Lead } from "../contract"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"

/** Тексти кнопки, підтвердження й сповіщення: ключі `deal.delete.*` і `lead.delete.*`. */
type DeleteText =
  "button" | "denied" | "done" | "trashed" | "title" | "description" | "confirm"

type Deletable =
  { entity: "deal"; record: Deal } | { entity: "lead"; record: Lead }

/**
 * «Видалити» в шапці картки угоди чи ліда (ADR-0095): кнопка кіта зі словами модуля, право `<ресурс>:delete`
 * («Свої» — свій запис). З кошиком на сервері — без підтвердження, зі «Скасувати»; без нього — підтвердження:
 * видалення назавжди.
 */
export function DealsDeleteAction({
  lockReason,
  ...target
}: Deletable & {
  /** Запис редагує інша людина (`useEditLock`). */
  lockReason: string | undefined
}) {
  const t = useDealsT()
  const { paths } = useDealsModule()
  const isDeal = target.entity === "deal"
  const key = (text: DeleteText) => `${target.entity}.delete.${text}` as const
  return (
    <DocumentDeleteAction
      resource={isDeal ? DEALS : LEADS}
      document={target.record}
      name={target.entity === "deal" ? target.record.title : target.record.name}
      listPath={isDeal ? paths.deals : paths.leads}
      lockReason={lockReason}
      texts={{
        button: t(key("button")),
        denied: t(key("denied")),
        done: t(key("done")),
        trashed: t(key("trashed")),
        title: t(key("title")),
        description: t(key("description")),
        confirm: t(key("confirm")),
      }}
    />
  )
}
