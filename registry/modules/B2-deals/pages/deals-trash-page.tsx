import { z } from "zod"

import { TrashPage } from "@/components/templates/trash-page"

import { useFormatAmount } from "../components/deal-values"
import { DEALS, LEADS } from "../contract"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"

/** Що кошик бере з рядка списку угод: назва й сума. */
const dealTrashSchema = z.object({
  title: z.string(),
  amount: z.number().nullable().optional(),
})

/** Що кошик бере з рядка списку лідів: ім'я й компанія. */
const leadTrashSchema = z.object({
  name: z.string(),
  organizationName: z.string().optional(),
})

/** Кошик угод (PF16, ADR-0095): назва, під нею сума у валюті компанії; чужих на «Свої» сервер не показує. */
export function DealsTrashPage() {
  const t = useDealsT()
  const formatAmount = useFormatAmount()
  const { paths } = useDealsModule()
  return (
    <TrashPage
      resource={DEALS}
      schema={dealTrashSchema}
      rowLabel={(deal) => deal.title}
      rowDescription={(deal) =>
        typeof deal.amount === "number" ? formatAmount(deal.amount) : undefined
      }
      recordHref={paths.deal}
      listTitle={t("deals.title")}
      listPath={paths.deals}
      backLabel={t("deal.back")}
    />
  )
}

/** Кошик лідів (PF16, ADR-0095): ім'я, під ним компанія. */
export function LeadsTrashPage() {
  const t = useDealsT()
  const { paths } = useDealsModule()
  return (
    <TrashPage
      resource={LEADS}
      schema={leadTrashSchema}
      rowLabel={(lead) => lead.name}
      rowDescription={(lead) => lead.organizationName || undefined}
      recordHref={paths.lead}
      listTitle={t("leads.title")}
      listPath={paths.leads}
      backLabel={t("lead.back")}
    />
  )
}
