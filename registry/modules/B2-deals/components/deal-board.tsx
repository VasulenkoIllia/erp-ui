import { useCallback, useMemo, type ReactNode } from "react"

import type { ConflictField } from "@/components/erp/conflict-dialog"
import { Board, type BoardColumn } from "@/components/templates/board"
import type { ListReportContentProps } from "@/components/templates/list-report"
import { useCompanyToday } from "@/hooks/use-company-today"
import { useFormat } from "@/lib/format"
import { useErpUiT } from "@/lib/i18n"
import { ukRecords } from "@/lib/i18n-uk-records"
import { RecordLabel } from "@/lib/record-label"

import {
  CLOSED_DEAL_STATUSES,
  dealSchemaFor,
  LOST_DEAL_STATUS,
  type Deal,
} from "../contract"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"
import { DealTitle } from "./deal-columns"
import { CloseDate, DealAmount, useFormatAmount } from "./deal-values"
import { useLostReasonPrompt } from "./lost-reason"
import { useDealStatuses } from "./statuses"

/**
 * Подання «Дошка» списку угод — воронка (UI07, ADR-0100, ADR-0103, ADR-0116): колонки — стадії з
 * стадіями розширення, «Виграно» й «Програно» згорнуті; сума колонки у валюті компанії від сервера (`sumOf`);
 * перенесення — зміна стадії з версією, 409 — порівняння з «Перемістити в «…»» і «Залишити як є»; швидке
 * створення в колонці — назва й стадія колонки. Перенесення в «Програно» спершу питає причину (ADR-0117), там же
 * швидкого створення немає: без причини угоду в «Програно» не збережеш.
 */
export function DealBoard(props: ListReportContentProps) {
  const t = useDealsT()
  const statuses = useDealStatuses()
  const formatAmount = useFormatAmount()
  const compare = useDealCompare()
  const columns = useMemo<BoardColumn[]>(
    () =>
      statuses.options.map((status) => ({
        id: status.id,
        label: status.label,
        collapsed: CLOSED_DEAL_STATUSES.includes(status.id),
      })),
    [statuses.options],
  )
  const sum = useMemo(
    () => ({ field: "amount", format: formatAmount }),
    [formatAmount],
  )
  const lost = useLostReasonPrompt()
  const quickCreate = useMemo(
    () => ({
      field: "title",
      label: t("deals.quickCreateLabel"),
      columns: columns
        .map(({ id }) => id)
        .filter((id) => id !== LOST_DEAL_STATUS),
    }),
    [t, columns],
  )
  const countLabel = useCallback(
    (count: number, value: string) => t("deals.count", { count, value }),
    [t],
  )
  return (
    <>
      <Board<Deal>
        {...props}
        field="status"
        columns={columns}
        cardLabel={(deal) => deal.title}
        renderCard={(deal) => <DealCard deal={deal} />}
        sum={sum}
        quickCreate={quickCreate}
        prepareMove={lost.prepareMove}
        compare={compare}
        moveDenied={t("deals.moveDenied")}
        countLabel={countLabel}
      />
      {lost.dialog}
    </>
  )
}

/**
 * Картка угоди на дошці: назва-посилання, клієнт, сума, закриття й відповідальний (порожні не показуються). «Сьогодні» компанії й валюту
 * картка бере хуками сама: дошка мемоїзує вміст картки за записом (ADR-0103).
 */
function DealCard({ deal }: { deal: Deal }) {
  const { clients } = useDealsModule()
  const { today } = useCompanyToday()
  return (
    <>
      <p className="font-medium">
        <DealTitle deal={deal} fromList />
      </p>
      {deal.clientId ? (
        <p className="text-muted-foreground">
          <RecordLabel
            resource={clients.resource}
            id={deal.clientId}
            labelField={clients.labelField}
          />
        </p>
      ) : null}
      {/* Без підписів два «Не вказано» поспіль незрозумілі: на картці дошки порожнього не показуємо. */}
      {deal.amount !== null ? (
        <p className="font-medium">
          <DealAmount amount={deal.amount} />
        </p>
      ) : null}
      {deal.closeDate ? (
        <p>
          <CloseDate
            closeDate={deal.closeDate}
            status={deal.status}
            today={today}
          />
        </p>
      ) : null}
      {deal.responsibleId ? (
        <p className="text-muted-foreground">
          <RecordLabel
            resource="users"
            id={deal.responsibleId}
            labelField="name"
          />
        </p>
      ) : null}
    </>
  )
}

/** Поля угоди в порівнянні конфлікту: ключ, підпис і показ значення. */
type ComparedField = {
  key: keyof Deal
  label: string
  show: (deal: Deal) => ReactNode
}

/**
 * Порівняння на 409 перенесення (ADR-0116): стадія, яку хотіла людина, і збережена зараз, та інші поля угоди, що
 * змінились, — словами модуля.
 */
function useDealCompare() {
  const t = useDealsT()
  const kitT = useErpUiT(ukRecords)
  const format = useFormat()
  const statuses = useDealStatuses()
  const { clients, extension } = useDealsModule()
  return useMemo(() => {
    // `current` — відповідь сервера: розбираємо схемою з полями розширення, як форма (ADR-0026).
    const schema = dealSchemaFor(extension.deals)
    const notSet = kitT("recordForm.notSet")
    const record = (resource: string, labelField: string, id: string | null) =>
      id ? (
        <RecordLabel resource={resource} id={id} labelField={labelField} />
      ) : (
        notSet
      )
    const fields: ComparedField[] = [
      {
        key: "status",
        label: t("deal.form.fields.status"),
        show: (deal) => statuses.byId.get(deal.status)?.label ?? deal.status,
      },
      {
        key: "title",
        label: t("deal.form.fields.title"),
        show: (deal) => deal.title,
      },
      {
        key: "amount",
        label: t("deal.form.fields.amount"),
        show: (deal) => <DealAmount amount={deal.amount} />,
      },
      {
        key: "clientId",
        label: t("deal.form.fields.clientId"),
        show: (deal) =>
          record(clients.resource, clients.labelField, deal.clientId),
      },
      {
        key: "closeDate",
        label: t("deal.form.fields.closeDate"),
        show: (deal) =>
          deal.closeDate ? format.date(deal.closeDate, "date") : notSet,
      },
      {
        key: "responsibleId",
        label: t("responsible.label"),
        show: (deal) => record("users", "name", deal.responsibleId ?? null),
      },
    ]
    return (wanted: Deal, current: Deal): ConflictField[] => {
      const parsed = schema.safeParse(current)
      // Запис не за контрактом — без рядків: діалог покаже лише версію.
      if (!parsed.success) return []
      const theirs = parsed.data
      return fields
        .filter(({ key }) => wanted[key] !== theirs[key])
        .map(({ key, label, show }) => ({
          key,
          label,
          mine: show(wanted),
          theirs: show(theirs),
        }))
    }
  }, [t, kitT, format, statuses, clients, extension.deals])
}
