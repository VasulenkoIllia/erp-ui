import type { ReactNode } from "react"

import { RecordLink } from "@/components/erp/record-link"
import { useFormat } from "@/lib/format"
import { RecordLabel } from "@/lib/record-label"

import { DEALS, type Lead } from "../contract"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"
import { SourceRecordValue } from "./record-fields"

/**
 * Секція «Конвертовано» картки ліда (ADR-0117): коли, контакт, компанія й угода посиланнями, коли модуль знає адресу
 * їхньої картки. Видалений запис підпис показує сам (`RecordLabel`).
 */
export function LeadConverted({ lead }: { lead: Lead }) {
  const t = useDealsT()
  const format = useFormat()
  const { clients, contacts, paths } = useDealsModule()
  if (!lead.convertedAt) return null
  const rows: { key: string; label: string; value: ReactNode }[] = [
    {
      key: "contact",
      label: t("lead.converted.contact"),
      value: lead.contactId ? (
        <SourceRecordValue source={contacts} id={lead.contactId} />
      ) : null,
    },
    {
      key: "client",
      label: t("lead.converted.client"),
      value: lead.clientId ? (
        <SourceRecordValue source={clients} id={lead.clientId} />
      ) : (
        t("lead.converted.none")
      ),
    },
    {
      key: "deal",
      label: t("lead.converted.deal"),
      value: lead.dealId ? (
        <RecordLink to={paths.deal(lead.dealId)}>
          <RecordLabel resource={DEALS} id={lead.dealId} labelField="title" />
        </RecordLink>
      ) : (
        t("lead.converted.noDeal")
      ),
    },
  ]
  return (
    <div className="grid gap-3">
      <p className="text-muted-foreground">
        {t("lead.converted.at", {
          date: format.date(lead.convertedAt, "dateTime"),
        })}
      </p>
      <dl className="grid gap-x-6 gap-y-2 @md:grid-cols-[auto_1fr]">
        {rows.map((row) => (
          <div key={row.key} className="contents">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="min-w-0">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
