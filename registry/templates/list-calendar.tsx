import * as React from "react"
import { keepPreviousData } from "@tanstack/react-query"
import { RefreshCwIcon } from "lucide-react"
import { useCanAccess, useGetList, type RaRecord } from "@/registry/lib/ra-core"

import {
  EventCalendar,
  type CalendarRenderLink,
} from "@/registry/erp/event-calendar"
import { PageState, SectionSkeleton } from "@/registry/erp/page-state"
import { useCompanyId } from "@/registry/hooks/use-company"
import {
  useRecordDenialReason,
  type RecordDenialText,
} from "@/registry/hooks/use-record-access"
import { errorStateKind, MAX_PER_PAGE } from "@/registry/lib/api"
import {
  calendarRangeFilter,
  type CalendarEvent,
  type CalendarFields,
  type CalendarMove,
  type CalendarPerson,
  type CalendarRange,
  type CalendarSlot,
} from "@/registry/lib/calendar-events"
import { companyScope } from "@/registry/lib/company-scope"
import { isCalendarDate } from "@/registry/lib/dates"
import { useFormat } from "@/registry/lib/format"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukCalendar } from "@/registry/lib/i18n-uk-calendar"
import { useCalendarMoves } from "@/registry/templates/list-calendar-actions"
import type { ListReportContentProps } from "@/registry/templates/list-report-layouts"
import { Button } from "@/registry/ui/button"
import { Spinner } from "@/registry/ui/spinner"

/**
 * Шаблон календаря списку — подання List Report (SPEC §7, §8.1; UI08; ADR-0091, ADR-0105). Вкладки, пошук, фільтри
 * й види — від шаблону списку; календар показує ті самі записи за видимим періодом на erp/event-calendar.
 *
 *   function MeetingsCalendar(props: ListReportContentProps) {
 *     return <ListCalendar {...props} {...meetingsCalendar} />
 *   }
 *   layouts: [{ id: "calendar", label: t("calendar"), icon: LAYOUT_ICONS.calendar, component: MeetingsCalendar }, …]
 *
 * - Запит — фільтр списку плюс видимий період (`calendarRangeFilter`: з кінцем — події, що перетинають період, без
 *   кінця — ті, що в ньому починаються), до `MAX_PER_PAGE` записів; більше — «Показано N з M» з порадою.
 * - Перенесення — зміна полів початку й кінця з версією запису чи своя дія модуля (`move`); оптимістично, 409 і 404
 *   повертають подію з поясненням. Без права `update`, з позначкою запису (`deniedActions`), коли запис редагує
 *   інший (`lockedBy`) чи це повтор серії (`isRecurring`) — причина в меню події, подію не тягнуть (SPEC §8.4).
 * - Створення (`onCreate`, ADR-0122): клік по порожньому дню чи годині й кнопка в панелі календаря; форму з цією датою
 *   відкриває модуль. Без права `create` кнопка неактивна з причиною, клік нічого не робить.
 * - Стани (SPEC §8.1): скелетон замість сітки, оновлення з видимими подіями, нічого не знайдено зі скиданням
 *   фільтрів (сітка лишається: можна перейти до іншого періоду), помилка з повтором і офлайн замість сітки (панель
 *   періоду лишається), немає доступу, «Оновлено о…», «Редагує …», лише перегляд. Вибору й масових дій календар
 *   не має: їх дає таблиця того самого списку.
 */

/**
 * Опції календаря модуля. Функції й `fields` — сталі модуля чи `useMemo`/`useCallback`: нова функція на кожен рендер
 * перебудовує всі події календаря.
 */
export interface ListCalendarOptions<T extends RaRecord> {
  /** Поля запису: початок, кінець (не включно), ознака «на весь день», поля-дати без часу. */
  fields: CalendarFields
  /** Назва події: на календарі, у меню, в оголошеннях. */
  title: (record: T) => string
  /** Людина події (`people[].id`): колір і ім'я. */
  personOf?: (record: T) => string | null | undefined
  /** Люди з кольорами в порядку легенди. */
  people?: readonly CalendarPerson[]
  /** Повтор серії (сервер розгорнув правило): переносять у формі, а не тут (ADR-0105). */
  isRecurring?: (record: T) => boolean
  /** Своє перенесення; за замовчуванням — зміна полів `fields` з версією. */
  move?: (record: T, move: CalendarMove) => Promise<unknown>
  /** Хто зараз редагує запис (SPEC §8.1, стан 15). */
  lockedBy?: (record: T) => string | undefined
  /** Причина без права `update`: «Переносити наради може організатор». */
  moveDenied?: string
  /** Створити запис на цьому місці календаря: відкрити форму з датою; без нього створення з календаря немає. */
  onCreate?: (slot: CalendarSlot) => void
  /** Кнопка створення: «Нова нарада»; за замовчуванням — «Створити». */
  createLabel?: string
  /** Причина без права `create`: «Створювати задачі може керівник». */
  createDenied?: string
  /** Слова модуля для кодів заборони запису (`deniedActions`). */
  denialText?: RecordDenialText
  /** Адреса запису для «Відкрити». */
  href?: (record: T) => string | undefined
  /** «Відкрити» для роутера: `(href) => <Link to={href} />`; без нього — `<a href>`. */
  renderLink?: CalendarRenderLink
  /** Лічильник: (12, "12") → «12 нарад»; за замовчуванням — «12 подій». */
  countLabel?: (count: number, formatted: string) => string
}

export type ListCalendarProps<T extends RaRecord> = ListReportContentProps &
  ListCalendarOptions<T>

export function ListCalendar<T extends RaRecord>(props: ListCalendarProps<T>) {
  const { resource, fields, filter, sort, title, personOf, lockedBy, href } =
    props
  const [range, setRange] = React.useState<CalendarRange | null>(null)
  // Інший вид того самого періоду (тиждень → список тижня) — той самий запит.
  const onRangeChange = React.useCallback((next: CalendarRange) => {
    setRange((current) =>
      current?.start === next.start && current.end === next.end
        ? current
        : next,
    )
  }, [])
  const companyId = useCompanyId()
  const list = useGetList<T>(
    resource,
    {
      pagination: { page: 1, perPage: MAX_PER_PAGE },
      sort,
      filter: range ? { ...filter, ...calendarRangeFilter(range, fields) } : {},
      meta: companyScope(companyId),
    },
    { enabled: range !== null, placeholderData: keepPreviousData },
  )
  const update = useCanAccess({ resource, action: "update" })
  // Поки права вантажаться — ні перетягування, ні причини «немає права» (як на дошці).
  const isAccessPending = update.isPending
  const reasonOf = useMoveReason(
    props,
    update.canAccess === true || isAccessPending,
  )
  const create = useCreateFromCalendar(props)
  const { pending, moveEvent } = useCalendarMoves<T>({
    resource,
    fields,
    titleOf: title,
    move: props.move,
  })
  const { data } = list
  const events = React.useMemo(() => {
    const options = { fields, title, personOf, lockedBy, href }
    return (data ?? []).flatMap(
      (record) =>
        toEvent(record, options, pending.get(String(record.id)), reasonOf) ??
        [],
    )
  }, [data, pending, reasonOf, fields, title, personOf, lockedBy, href])
  const recordsById = React.useMemo(
    () => new Map((data ?? []).map((record) => [String(record.id), record])),
    [data],
  )
  const onMove = (event: CalendarEvent, next: CalendarMove) => {
    const record = recordsById.get(event.id)
    if (record) void moveEvent(record, event, next)
  }
  if (list.error && errorStateKind(list.error) === "forbidden")
    return <PageState kind="forbidden" />
  return (
    <div data-slot="list-calendar" className="min-w-0">
      <EventCalendar
        label={props.label}
        events={events}
        people={props.people}
        onRangeChange={onRangeChange}
        // Без права подія не тягнеться, а в меню — причина (SPEC §8.4), тож `onMove` є, щойно права відомі.
        onMove={isAccessPending ? undefined : onMove}
        {...create}
        renderLink={props.renderLink}
        busy={list.isFetching}
        status={<CalendarStatus {...props} list={list} />}
        state={gridState(list, range)}
      />
    </div>
  )
}

/** Створення з календаря за правом `create`; поки права вантажаться — ні кнопки, ні причини. */
function useCreateFromCalendar<T extends RaRecord>({
  resource,
  onCreate,
  createLabel,
  createDenied,
}: Pick<
  ListCalendarProps<T>,
  "resource" | "onCreate" | "createLabel" | "createDenied"
>) {
  const t = useErpUiT(ukCalendar)
  const { canAccess, isPending } = useCanAccess({
    resource,
    action: "create",
    enabled: onCreate !== undefined,
  })
  if (!onCreate || isPending) return {}
  return canAccess
    ? { onCreate, createLabel }
    : {
        createLabel,
        createDenied: createDenied ?? t("calendar.create.noRight"),
      }
}

type ListResult<T extends RaRecord> = ReturnType<typeof useGetList<T>>

/** Замість сітки: скелетон першого завантаження, помилка чи офлайн без подій. */
function gridState<T extends RaRecord>(
  list: ListResult<T>,
  range: CalendarRange | null,
): React.ReactNode {
  if (list.data) return undefined
  if (list.error) {
    const kind = errorStateKind(list.error)
    return (
      <PageState
        kind={kind}
        onRetry={() => {
          void list.refetch()
        }}
      />
    )
  }
  return range ? <SectionSkeleton rows={6} /> : undefined
}

/** Рядок стану: кількість, «Оновлено о…» з «Оновити», межа запиту, нічого не знайдено, збій оновлення. */
function CalendarStatus<T extends RaRecord>({
  list,
  isFiltered,
  onResetFilters,
  countLabel,
}: ListCalendarProps<T> & { list: ListResult<T> }) {
  const t = useErpUiT(ukCalendar)
  const format = useFormat()
  const { data, total = data?.length, dataUpdatedAt } = list
  if (!data) return null
  const formatted = format.number(total ?? 0)
  const count =
    countLabel?.(total ?? 0, formatted) ??
    t("calendar.events", { count: total ?? 0, value: formatted })
  return (
    <div className="space-y-2">
      <div className="flex min-h-control flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <p role="status" className="flex items-center gap-2 tabular-nums">
          {list.isFetching ? <Spinner aria-hidden /> : null}
          {count}
        </p>
        {dataUpdatedAt ? (
          <span className="tabular-nums">
            {t("dataTable.updatedAt", {
              time: format.date(dataUpdatedAt, "time"),
            })}
          </span>
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          className="-mx-1"
          onClick={() => {
            void list.refetch()
          }}
        >
          <RefreshCwIcon aria-hidden />
          {t("dataTable.refresh")}
        </Button>
      </div>
      {total !== undefined && total > data.length ? (
        <p className="text-sm">
          {t("calendar.limit", {
            shown: format.number(data.length),
            total: format.number(total),
          })}
        </p>
      ) : null}
      {list.error ? (
        <PageState
          kind={errorStateKind(list.error)}
          compact
          onRetry={() => {
            void list.refetch()
          }}
        />
      ) : null}
      {total === 0 && isFiltered ? (
        <PageState kind="no-results" compact onReset={onResetFilters} />
      ) : null}
    </div>
  )
}

/** Чому подію не можна перенести: редагує інший, повтор серії, запис забороняє, немає права; `undefined` — можна. */
function useMoveReason<T extends RaRecord>(
  props: Pick<
    ListCalendarOptions<T>,
    "lockedBy" | "isRecurring" | "denialText" | "moveDenied"
  >,
  canUpdate: boolean,
) {
  const t = useErpUiT(ukCalendar)
  const recordReason = useRecordDenialReason(props.denialText)
  const { lockedBy, isRecurring, moveDenied } = props
  return React.useCallback(
    (record: T) => {
      const holder = lockedBy?.(record)
      if (holder) return t("calendar.reason.locked", { name: holder })
      if (isRecurring?.(record)) return t("calendar.reason.recurring")
      return (
        recordReason(record, "update") ??
        (canUpdate ? undefined : (moveDenied ?? t("calendar.reason.noRight")))
      )
    },
    [t, recordReason, lockedBy, isRecurring, moveDenied, canUpdate],
  )
}

/** Значення поля дати: на весь день — календарна дата, з часом — мітка; інше календар не показує. */
function eventDate(value: string, allDay: boolean): string | null {
  if (!allDay) return Number.isNaN(Date.parse(value)) ? null : value
  const date = value.slice(0, 10)
  return isCalendarDate(date) ? date : null
}

/**
 * Запис → подія календаря; подія, що переноситься, — уже на новому місці. Запис без дійсного початку (порожнє поле,
 * не те ім'я в `fields`) календар не показує.
 */
function toEvent<T extends RaRecord>(
  record: T,
  options: Pick<
    ListCalendarOptions<T>,
    "fields" | "title" | "personOf" | "lockedBy" | "href"
  >,
  pending: CalendarMove | undefined,
  reasonOf: (record: T) => string | undefined,
): CalendarEvent | null {
  const { fields } = options
  const value = (field: string | undefined) =>
    field ? (record[field] as unknown) : undefined
  const rawStart = value(fields.start)
  if (typeof rawStart !== "string") return null
  const rawEnd = value(fields.end)
  // Без поля «на весь день» — за значенням: календарна дата без часу (термін задачі).
  const allDay = fields.allDay
    ? value(fields.allDay) === true
    : isCalendarDate(rawStart)
  const start = eventDate(rawStart, allDay)
  if (!start) return null
  const end = typeof rawEnd === "string" ? eventDate(rawEnd, allDay) : null
  return {
    id: String(record.id),
    title: options.title(record),
    start: pending?.start ?? start,
    end: pending ? pending.end : end,
    allDay: pending?.allDay ?? allDay,
    personId: options.personOf?.(record) ?? null,
    moveReason: reasonOf(record),
    isMoving: pending !== undefined,
    lockedBy: options.lockedBy?.(record),
    href: options.href?.(record),
  }
}
