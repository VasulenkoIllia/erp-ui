import {
  LazyFormDialog,
  usePreloadForm as usePreloadChunk,
} from "@/components/erp/lazy-form-dialog"
import { lazyWithPreload } from "@/lib/lazy"

import { CONVERT_LEAD, DEALS, LEADS } from "../contract"
import { useDealsT } from "../use-deals-t"
import type { DealFormDialogProps } from "./deal-form"
import type { LeadConversionDialogProps } from "./lead-conversion"
import type { LeadFormDialogProps } from "./lead-form"

// Форми тягнуть react-hook-form, резолвер zod, поле суми й телефону: окремими чанками, а не в сторінці списку чи
// картки (ADR-0026, ADR-0116).
const DealForm = lazyWithPreload(() =>
  import("./deal-form").then((m) => m.DealFormDialog),
)
const LeadForm = lazyWithPreload(() =>
  import("./lead-form").then((m) => m.LeadFormDialog),
)
const LeadConversion = lazyWithPreload(() =>
  import("./lead-conversion").then((m) => m.LeadConversionDialog),
)

/** Чанк форми — коли браузер вільний і людина має право на дію: перше відкриття не чекає на мережу. */
export function usePreloadDealForm(action: "create" | "update") {
  usePreloadChunk(DealForm, { resource: DEALS, action })
}

export function usePreloadLeadForm(action: "create" | "update") {
  usePreloadChunk(LeadForm, { resource: LEADS, action })
}

export function usePreloadLeadConversion() {
  usePreloadChunk(LeadConversion, { resource: LEADS, action: CONVERT_LEAD })
}

/** Діалог змонтований, лише поки відкритий: `{editing ? <DealFormDialog … /> : null}`. */
export function DealFormDialog(props: DealFormDialogProps) {
  const t = useDealsT()
  return (
    <LazyFormDialog
      title={t(props.deal ? "deal.form.editTitle" : "deal.form.createTitle")}
      onClose={props.onClose}
      finalFocus={props.finalFocus}
    >
      <DealForm {...props} />
    </LazyFormDialog>
  )
}

/** Діалог змонтований, лише поки відкритий: `{editing ? <LeadFormDialog … /> : null}`. */
export function LeadFormDialog(props: LeadFormDialogProps) {
  const t = useDealsT()
  return (
    <LazyFormDialog
      title={t(props.lead ? "lead.form.editTitle" : "lead.form.createTitle")}
      onClose={props.onClose}
      finalFocus={props.finalFocus}
    >
      <LeadForm {...props} />
    </LazyFormDialog>
  )
}

/** Конвертація ліда (ADR-0117): діалог змонтований, лише поки відкритий. */
export function LeadConversionDialog(props: LeadConversionDialogProps) {
  const t = useDealsT()
  return (
    <LazyFormDialog
      title={t("lead.conversion.title")}
      onClose={props.onClose}
      finalFocus={props.finalFocus}
    >
      <LeadConversion {...props} />
    </LazyFormDialog>
  )
}
