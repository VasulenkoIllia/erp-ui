import { useCallback } from "react"

import { useCompanyProfile } from "@/hooks/use-company-profile"
import type { CalendarDate } from "@/lib/dates"
import { useFormat } from "@/lib/format"
import { cn } from "@/lib/utils"

import { isOpenDealStatus } from "../contract"
import { useDealsT } from "../use-deals-t"

/** Валюта, поки профіль компанії вантажиться чи в ньому немає базової: як у документах продажу. */
const FALLBACK_CURRENCY = "UAH"

/** Валюта сум угод — базова валюта компанії (ADR-0116). */
export function useDealCurrency(): string {
  const company = useCompanyProfile()
  return company.data?.baseCurrency ?? FALLBACK_CURRENCY
}

/** Сума угоди мовою інтерфейсу у валюті компанії: «340 000,00 ₴». */
export function useFormatAmount() {
  const format = useFormat()
  const currency = useDealCurrency()
  return useCallback(
    (amount: number) => format.money({ amount, currency }),
    [format, currency],
  )
}

/** Сума угоди; без суми — «Не вказано» приглушено. Валюту бере сама: картка дошки мемоїзує вміст за записом. */
export function DealAmount({ amount }: { amount: number | null }) {
  const t = useDealsT()
  const formatAmount = useFormatAmount()
  if (amount === null)
    return <span className="text-muted-foreground">{t("deal.noAmount")}</span>
  return <span className="tabular-nums">{formatAmount(amount)}</span>
}

/**
 * Очікувана дата закриття: дата, а для відкритої угоди — «Прострочено» словом і кольором (колір не єдина ознака,
 * SPEC §10) чи «Сьогодні», за днем компанії (ADR-0112). Без дати — «Не вказано» приглушено.
 */
export function CloseDate({
  closeDate,
  status,
  today,
}: {
  closeDate: CalendarDate | null
  status: string
  /** День компанії (`useCompanyToday`); без нього — лише дата. */
  today: CalendarDate | null
}) {
  const t = useDealsT()
  const format = useFormat()
  if (closeDate === null)
    return <span className="text-muted-foreground">{t("close.none")}</span>
  const isOpen = isOpenDealStatus(status)
  const isOverdue = isOpen && today !== null && closeDate < today
  const isToday = isOpen && closeDate === today
  return (
    <span
      className={cn(
        "tabular-nums",
        isOverdue && "font-medium text-destructive-foreground",
      )}
    >
      {format.date(closeDate, "date")}
      {isOverdue || isToday ? (
        <>
          {" "}
          <span aria-hidden>·</span>{" "}
          <span className="whitespace-nowrap">
            {t(isOverdue ? "close.overdue" : "close.today")}
          </span>
        </>
      ) : null}
    </span>
  )
}
