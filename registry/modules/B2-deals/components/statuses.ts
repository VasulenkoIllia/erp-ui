import { useMemo } from "react"

import {
  useResolvedStatuses,
  type ResolvedStatuses,
  type StatusTone,
} from "@/lib/statuses"

import {
  DEAL_STATUSES,
  LEAD_SOURCES,
  LEAD_STATUSES,
  type DealStatus,
  type LeadStatus,
} from "../contract"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"

const DEAL_TONES: Record<DealStatus, StatusTone> = {
  new: "info",
  negotiation: "warning",
  proposal: "warning",
  won: "success",
  lost: "neutral",
}

const LEAD_TONES: Record<LeadStatus, StatusTone> = {
  new: "info",
  in_progress: "warning",
  qualified: "success",
  disqualified: "neutral",
}

/** Стадії угоди мовою інтерфейсу зі стадіями розширення проекту: колонки дошки й вибір у формі. */
export function useDealStatuses(): ResolvedStatuses {
  const t = useDealsT()
  const { extension } = useDealsModule()
  const statuses = useMemo(
    () =>
      DEAL_STATUSES.map((id) => ({
        id,
        label: t(`deal.statuses.${id}`),
        tone: DEAL_TONES[id],
      })),
    [t],
  )
  return useResolvedStatuses(statuses, extension.deals?.statuses)
}

/** Стани ліда мовою інтерфейсу зі станами розширення: вкладки, колонка й вибір у формі. */
export function useLeadStatuses(): ResolvedStatuses {
  const t = useDealsT()
  const { extension } = useDealsModule()
  const statuses = useMemo(
    () =>
      LEAD_STATUSES.map((id) => ({
        id,
        label: t(`lead.statuses.${id}`),
        tone: LEAD_TONES[id],
      })),
    [t],
  )
  return useResolvedStatuses(statuses, extension.leads?.statuses)
}

/** Джерела ліда мовою інтерфейсу з джерелами розширення: колонка, фільтр і вибір у формі. */
export function useLeadSources(): ResolvedStatuses {
  const t = useDealsT()
  const { extension } = useDealsModule()
  const sources = useMemo(
    () =>
      LEAD_SOURCES.map((id) => ({
        id,
        label: t(`lead.sources.${id}`),
        tone: "neutral" as const,
      })),
    [t],
  )
  return useResolvedStatuses(sources, extension.leads?.sources)
}
