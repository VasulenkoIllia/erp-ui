import { useGetList } from "@/lib/ra-core"
import { useMemo } from "react"

import { PageState, SectionSkeleton } from "@/components/erp/page-state"
import type { ListReportContentProps } from "@/components/templates/list-report"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { errorStateKind } from "@/lib/api"
import { useFormat } from "@/lib/format"
import { cn } from "@/lib/utils"

import { DEAL_FORECAST, isOpenDealStatus, type ForecastRow } from "../contract"
import {
  FORECAST_LATER,
  FORECAST_NONE,
  FORECAST_OVERDUE,
  probabilityOf,
  stageProbabilities,
} from "../forecast-rules"
import { useDealsModule } from "../module-context"
import { useDealsT } from "../use-deals-t"
import { useFormatAmount } from "./deal-values"
import { useDealStatuses } from "./statuses"

/** Рядків прогнозу небагато (прострочені, шість місяців, пізніше, без дати): одна сторінка з запасом. */
const FORECAST_PER_PAGE = 24

/** Перший стовпець лишається видимим, коли таблиця прокручується вбік на телефоні. */
const STICKY_CELL = "sticky left-0 bg-background"
/** Рядки прогнозу — рядки таблиці, а не дія: без підсвічування й тла, тож липка комірка того самого кольору. */
const STATIC_ROW = "hover:bg-transparent"

/** Порядок рядків дає сервер (періоди по черзі): без `sort` ra-core шле `id DESC`. */
const NO_SORT = { field: "", order: "ASC" } as const

/**
 * Подання «Прогноз» списку угод (ADR-0117): таблиця за місяцями очікуваного закриття — кількість відкритих угод, сума
 * й сума з урахуванням ймовірності стадії, «Разом» унизу; фільтри, пошук і вкладка — ті самі, що в списку. Рахує
 * сервер (`GET /deals/forecast`). Стани: завантаження, помилка з повтором, немає доступу, офлайн, порожньо (на вкладці
 * закритих угод — пояснення, що прогноз лічить лише відкриті).
 */
export function DealForecast(props: ListReportContentProps) {
  const t = useDealsT()
  const { data, isPending, error, refetch, fetchStatus } =
    useGetList<ForecastRow>(
      DEAL_FORECAST,
      {
        filter: props.filter,
        pagination: { page: 1, perPage: FORECAST_PER_PAGE },
        sort: NO_SORT,
      },
      // Ключ запиту — `deals/forecast`: оновлення угод (`deals`) його не зачіпають, тож подання щоразу питає сервер.
      { staleTime: 0, refetchOnMount: "always" },
    )
  // Без мережі запит на паузі, помилки немає: інакше скелетон лишився б назавжди.
  if (isPending && fetchStatus === "paused")
    return (
      <PageState
        kind="offline"
        compact
        onRetry={() => {
          void refetch()
        }}
      />
    )
  if (isPending) return <SectionSkeleton rows={6} />
  if (error) {
    const kind = errorStateKind(error)
    return (
      <PageState
        kind={kind}
        compact
        onRetry={
          kind === "forbidden"
            ? undefined
            : () => {
                void refetch()
              }
        }
      />
    )
  }
  const rows = data ?? []
  const count = rows.reduce((sum, row) => sum + row.count, 0)
  return (
    <section aria-label={t("forecast.label")} className="grid gap-3">
      <p className="text-muted-foreground">{t("forecast.lead")}</p>
      <ProbabilityLegend />
      {count === 0 && props.isFiltered && !isClosedOnly(props.filter) ? (
        <PageState kind="no-results" compact onReset={props.onResetFilters} />
      ) : count === 0 ? (
        <p className="rounded-md border p-4 text-muted-foreground">
          {isClosedOnly(props.filter)
            ? t("forecast.closedOnly")
            : t("forecast.empty")}
        </p>
      ) : (
        <ForecastTable rows={rows} />
      )}
    </section>
  )
}

/** Вкладка лише закритих стадій: «Виграні», «Програні». */
function isClosedOnly(filter: ListReportContentProps["filter"]) {
  const status = filter.status
  if (status === undefined) return false
  const statuses = [status].flat().map(String)
  return statuses.length > 0 && !statuses.some(isOpenDealStatus)
}

function ForecastTable({ rows }: { rows: readonly ForecastRow[] }) {
  const t = useDealsT()
  const format = useFormat()
  const formatAmount = useFormatAmount()
  const totals = rows.reduce(
    (sum, row) => ({
      count: sum.count + row.count,
      amount: sum.amount + row.amount,
      weighted: sum.weighted + row.weighted,
    }),
    { count: 0, amount: 0, weighted: 0 },
  )
  const periodOf = (id: string) =>
    id === FORECAST_OVERDUE || id === FORECAST_LATER || id === FORECAST_NONE
      ? t(`forecast.periods.${id}`)
      : format.date(`${id}-01`, "monthYear")
  const number = "text-right tabular-nums"
  return (
    // Назва самої таблиці: підпис `label` обгортка отримує, лише коли таблиця ширша за контейнер.
    <Table label={t("forecast.label")} aria-label={t("forecast.label")}>
      <TableHeader>
        <TableRow className={STATIC_ROW}>
          <TableHead className={STICKY_CELL}>
            {t("forecast.columns.period")}
          </TableHead>
          <TableHead className={number}>
            {t("forecast.columns.count")}
          </TableHead>
          <TableHead className={number}>
            {t("forecast.columns.amount")}
          </TableHead>
          <TableHead className={number}>
            {t("forecast.columns.weighted")}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow
            key={row.id}
            data-forecast-period={row.id}
            className={cn(
              STATIC_ROW,
              row.count === 0 && "text-muted-foreground",
            )}
          >
            <TableCell className={STICKY_CELL}>{periodOf(row.id)}</TableCell>
            <TableCell className={number}>{format.number(row.count)}</TableCell>
            <TableCell className={number}>{formatAmount(row.amount)}</TableCell>
            <TableCell className={number}>
              {formatAmount(row.weighted)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter className="bg-transparent">
        <TableRow className={cn(STATIC_ROW, "font-medium")}>
          <TableCell className={STICKY_CELL}>{t("forecast.total")}</TableCell>
          <TableCell className={number}>
            {format.number(totals.count)}
          </TableCell>
          <TableCell className={number}>
            {formatAmount(totals.amount)}
          </TableCell>
          <TableCell className={number}>
            {formatAmount(totals.weighted)}
          </TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  )
}

/** Ймовірності відкритих стадій словами: «Нова 10 %, Переговори 30 % і Пропозиція 60 %», перелік — за правилами мови. */
function ProbabilityLegend() {
  const t = useDealsT()
  const format = useFormat()
  const statuses = useDealStatuses()
  const { extension } = useDealsModule()
  const list = useMemo(() => {
    const probabilities = stageProbabilities(extension.deals?.probabilities)
    const items = statuses.options
      .filter(({ id }) => isOpenDealStatus(id))
      .map(({ id, label }) =>
        t("forecast.stageProbability", {
          label,
          percent: format.percent(probabilityOf(probabilities, id) / 100),
        }),
      )
    return new Intl.ListFormat(format.locale, { type: "unit" }).format(items)
  }, [statuses.options, extension.deals?.probabilities, format, t])
  return (
    <p className="text-sm text-muted-foreground">
      {t("forecast.probabilities", { list })}
    </p>
  )
}
