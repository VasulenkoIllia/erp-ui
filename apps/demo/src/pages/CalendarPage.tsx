import { useCallback, useMemo } from "react"
import { useSearchParams } from "react-router"
import { useAuthenticated } from "@/registry/lib/ra-core"

import { PageHeader } from "@/registry/erp/page-header"
import { PageSkeleton } from "@/registry/erp/page-state"
import { useMe } from "@/registry/hooks/use-me"
import type { RecordDenialText } from "@/registry/hooks/use-record-access"
import type { CalendarPerson } from "@/registry/lib/calendar-events"
import type { DataTableColumn } from "@/registry/lib/data-table-core"
import { useFormat } from "@/registry/lib/format"
import { LAYOUT_ICONS } from "@/registry/lib/icons"
import type { ListDefaults, ListTab } from "@/registry/lib/list-state"
import {
  ListCalendar,
  type ListCalendarOptions,
} from "@/registry/templates/list-calendar"
import {
  ListReport,
  useListReport,
  type ListReportContentProps,
  type ListReportLayout,
} from "@/registry/templates/list-report"

import {
  MEETING_DONE_DENIAL,
  MEETING_OWNERS,
  MEETINGS,
  type Meeting,
} from "@/data/meetings"
import { useDemoTranslation } from "@/i18n"
import { ukCalendarPage } from "@/i18n/pages"
import { MOCK_USERS } from "@/mocks/users"

import { usePageHeading } from "./heading-focus"

const usePageT = () =>
  useDemoTranslation([ukCalendarPage], { keyPrefix: "calendarPage" }).t

/** Без параметрів в адресі: усі наради за часом; подання за замовчуванням — календар. */
const CALENDAR_LIST_DEFAULTS: Omit<ListDefaults, "layouts"> = {
  tab: "all",
  sort: { field: "startsAt", order: "ASC" },
  sortFields: ["startsAt", "title"],
}

/** Ім'я людини з команди демо. */
const ownerName = (id: string | null | undefined) =>
  MOCK_USERS.find((user) => user.id === id)?.name

/** Організатори з кольорами: порядок — порядок легенди й кольорів. */
const PEOPLE: readonly CalendarPerson[] = MEETING_OWNERS.map((id) => ({
  id,
  name: ownerName(id) ?? id,
}))

/** Опції календаря — сталі модуля: нова функція на кожен рендер перебудувала б усі події. */
const MEETINGS_CALENDAR = {
  fields: { start: "startsAt", end: "endsAt", allDay: "allDay" },
  title: (meeting) => meeting.title,
  personOf: (meeting) => meeting.owner,
  people: PEOPLE,
  isRecurring: (meeting) => Boolean(meeting.seriesId),
  lockedBy: (meeting) => meeting.editedBy ?? undefined,
} satisfies Partial<ListCalendarOptions<Meeting>>

/**
 * Календар (UI08, ADR-0105) на нарадах команди демо: подання «Календар» і «Таблиця» одного списку (ADR-0091).
 * Місяць, тиждень, день і список, колір на організатора з легендою, перетягування й «Перенести…», щотижнева серія
 * (переносять у формі), проведена нарада, нарада, яку редагує колега, і лише перегляд для керівника відділу.
 * Модуль календаря (N3) і календар задач (I1b) візьмуть цей шаблон.
 */
export function CalendarPage() {
  const t = usePageT()
  const { isPending } = useAuthenticated()
  const heading = usePageHeading(t("title"))
  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        description={t("lead")}
        headingRef={heading}
      />
      {isPending ? <PageSkeleton rows={8} /> : <MeetingsList />}
    </div>
  )
}

function MeetingsList() {
  const t = usePageT()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: me } = useMe()
  const tabs = useMemo<ListTab[]>(
    () => [
      { id: "all", label: t("tabs.all"), filter: {} },
      ...(me
        ? [{ id: "mine", label: t("tabs.mine"), filter: { owner: me.id } }]
        : []),
    ],
    [t, me],
  )
  const layouts = useMemo<ListReportLayout[]>(
    () => [
      {
        id: "calendar",
        label: t("layouts.calendar"),
        icon: LAYOUT_ICONS.calendar,
        component: MeetingsCalendar,
      },
      { id: "table", label: t("layouts.table"), icon: LAYOUT_ICONS.table },
    ],
    [t],
  )
  const report = useListReport({
    resource: MEETINGS,
    params: searchParams,
    onParamsChange: setSearchParams,
    defaults: CALENDAR_LIST_DEFAULTS,
    tabs,
    layouts,
  })
  const columns = useMeetingColumns()
  return (
    <ListReport
      report={report}
      mode="pages"
      tabsLabel={t("tabsLabel")}
      searchPlaceholder={t("search")}
      tableLabel={t("tableLabel")}
      columns={columns}
      countLabel={(count, value) => t("count", { count, value })}
    />
  )
}

/** Подання «Календар»: наради за видимим періодом, колір — організатор. */
function MeetingsCalendar(props: ListReportContentProps) {
  const t = usePageT()
  const denialText = useCallback<RecordDenialText>(
    (_action, code) => (code === MEETING_DONE_DENIAL ? t("done") : undefined),
    [t],
  )
  return (
    <ListCalendar<Meeting>
      {...props}
      {...MEETINGS_CALENDAR}
      moveDenied={t("noRight")}
      denialText={denialText}
      countLabel={(count, value) => t("count", { count, value })}
    />
  )
}

/** Колонки таблиці: нарада, коли, організатор; на телефоні — картки. */
function useMeetingColumns(): DataTableColumn<Meeting>[] {
  const t = usePageT()
  const format = useFormat()
  return useMemo(
    () => [
      {
        id: "title",
        header: t("columns.title"),
        cell: (meeting) => meeting.title,
        sortField: "title",
        minWidth: 16,
        grow: 3,
        sticky: true,
        card: "title",
      },
      {
        id: "startsAt",
        header: t("columns.startsAt"),
        cell: (meeting) => (
          <span className="tabular-nums">
            {meeting.allDay
              ? format.date(meeting.startsAt, "date")
              : format.date(meeting.startsAt, "dateTime")}
          </span>
        ),
        sortField: "startsAt",
        minWidth: 11,
      },
      {
        id: "owner",
        header: t("columns.owner"),
        cell: (meeting) => ownerName(meeting.owner) ?? t("noOwner"),
        minWidth: 10,
        priority: 4,
      },
    ],
    [t, format],
  )
}
