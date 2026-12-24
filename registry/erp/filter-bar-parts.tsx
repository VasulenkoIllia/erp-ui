import * as React from "react"
import { ListFilterIcon, SearchIcon } from "lucide-react"

import { ErrorBoundary } from "@/registry/erp/error-boundary"
import { FilterChips, type FilterChipsProps } from "@/registry/erp/filter-chips"
import type { FilterPanelFormProps } from "@/registry/erp/filter-panel-parts"
import { LoadingFallback } from "@/registry/erp/page-state"
import { remPx, useElementSize } from "@/registry/hooks/use-element-size"
import {
  activeFilters,
  clearFilters,
  writeFilter,
  type FilterDefinition,
} from "@/registry/lib/filters"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukLists } from "@/registry/lib/i18n-uk-lists"
import { whenIdle, type PreloadableComponent } from "@/registry/lib/lazy"
import type { ListFilter } from "@/registry/lib/list-state"
import { cn } from "@/registry/lib/utils"
import { Badge } from "@/registry/ui/badge"
import { Button } from "@/registry/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/registry/ui/input-group"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/registry/ui/popover"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/registry/ui/sheet"

/**
 * Вигляд панелі фільтрів (UI03, ADR-0017, ADR-0120): пошук, «Фільтри» з лічильником і чипи. Без ra-core: форму панелі
 * й назву запису ресурсу дає той, хто її ставить, — `erp/filter-bar` (шар даних кіта) чи `erp/list-filters` (свій
 * сервер проекту). Поведінку описано в `erp/filter-bar`.
 */

export interface FilterBarViewProps {
  filters: readonly FilterDefinition[]
  value: ListFilter
  onValueChange: (filter: ListFilter, options?: { replace?: boolean }) => void
  /** Підказка в полі пошуку (`q`); без неї поля пошуку немає. */
  searchPlaceholder?: string
  /** Праворуч від «Фільтри»: меню видів, перемикачі подання. */
  actions?: React.ReactNode
  className?: string
  /** Форма панелі окремим чанком (`lazyWithPreload`): вантажиться, поки браузер вільний, чи при наведенні. */
  panel: FilterPanelComponent
  renderRecord?: FilterChipsProps["renderRecord"]
}

type FilterPanelComponent = PreloadableComponent<FilterPanelFormProps>

const SEARCH_DEBOUNCE_MS = 300
/** Нижче цієї ширини контейнера, rem, — шторка замість поповера і пошук окремим рядком. */
const NARROW_BELOW_REM = 40

export function FilterBarView({
  filters,
  value,
  onValueChange,
  searchPlaceholder,
  actions,
  className,
  panel,
  renderRecord,
}: FilterBarViewProps) {
  const container = React.useRef<HTMLDivElement>(null)
  const width = useElementSize(container, "width")
  const narrow = width !== null && width / remPx() < NARROW_BELOW_REM
  const trigger = React.useRef<HTMLButtonElement>(null)
  const active = activeFilters(filters, value)
  const query = typeof value.q === "string" ? value.q : ""

  const commitSearch = (q: string) => {
    const next = { ...value }
    if (q) next.q = q
    else delete next.q
    onValueChange(next, { replace: true })
  }

  return (
    <div
      ref={container}
      data-slot="filter-bar"
      className={cn("@container min-w-0 space-y-2", className)}
    >
      <div className="flex flex-wrap items-center gap-2">
        {searchPlaceholder ? (
          <SearchField
            value={query}
            placeholder={searchPlaceholder}
            onCommit={commitSearch}
            className={narrow ? "w-full" : "max-w-sm min-w-48 flex-1"}
          />
        ) : null}
        {/* Без опису фільтрів панель була б порожня: лише пошук і дії. */}
        {filters.length > 0 ? (
          <FilterPanelButton
            ref={trigger}
            panel={panel}
            narrow={narrow}
            filters={filters}
            value={value}
            activeCount={active.length}
            onApply={(next) => {
              onValueChange(next)
            }}
          />
        ) : null}
        {actions ? (
          // На вузькому контейнері дії переносяться в рядку разом із «Фільтри».
          <div
            className={
              narrow ? "contents" : "ms-auto flex min-w-0 items-center gap-2"
            }
          >
            {actions}
          </div>
        ) : null}
      </div>
      {active.length ? (
        <FilterChips
          active={active}
          onRemove={(definition, draft) => {
            onValueChange(writeFilter(definition, value, draft))
          }}
          onClear={() => {
            onValueChange(clearFilters(filters, value))
            trigger.current?.focus()
          }}
          fallbackFocus={trigger}
          renderRecord={renderRecord}
        />
      ) : null}
    </div>
  )
}

/**
 * Поле пошуку з паузою. Значення ззовні (вид, «Скинути», «Назад») замінює введене, а відлуння
 * власного застосування — ні: людина могла дописати літеру, поки адреса оновлювалась. Відлуння
 * пропускається один раз, тож те саме значення, що прийде ззовні пізніше, знову потрапить у поле.
 */
function SearchField({
  value,
  placeholder,
  onCommit,
  className,
}: {
  value: string
  placeholder: string
  onCommit: (value: string) => void
  className?: string
}) {
  const [text, setText] = React.useState(value)
  const [seen, setSeen] = React.useState(value)
  const [committed, setCommitted] = React.useState<string | null>(null)
  if (value !== seen) {
    setSeen(value)
    if (value === committed) setCommitted(null)
    else setText(value)
  }
  // Новий `onCommit` на кожному рендері батька (лічильники, види) не перезапускає паузу.
  const commit = React.useEffectEvent((next: string) => {
    setCommitted(next)
    onCommit(next)
  })
  React.useEffect(() => {
    const next = text.trim()
    if (next === value) return
    const timer = setTimeout(() => {
      commit(next)
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [text, value])
  return (
    <InputGroup className={className}>
      <InputGroupAddon>
        <SearchIcon aria-hidden />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
        }}
      />
    </InputGroup>
  )
}

interface FilterPanelButtonProps {
  ref: React.Ref<HTMLButtonElement>
  panel: FilterPanelComponent
  narrow: boolean
  filters: readonly FilterDefinition[]
  value: ListFilter
  activeCount: number
  onApply: (filter: ListFilter) => void
}

/** «Фільтри» з лічильником: поповер на широкому контейнері, нижня шторка на вузькому. */
function FilterPanelButton({
  ref,
  panel: FilterPanelForm,
  narrow,
  filters,
  value,
  activeCount,
  onApply,
}: FilterPanelButtonProps) {
  const t = useErpUiT(ukLists)
  const [open, setOpen] = React.useState(false)
  // Поки панель відкрита, вигляд не міняється (поворот екрана, смуга прокрутки під шторкою): інакше
  // форма перемонтується й чернетка зникне.
  const [openedNarrow, setOpenedNarrow] = React.useState(narrow)
  const sheet = open ? openedNarrow : narrow
  const onOpenChange = (next: boolean) => {
    if (next) setOpenedNarrow(narrow)
    setOpen(next)
  }
  const filtersLabel = t("filterBar.filters")
  const label = (
    <>
      <ListFilterIcon aria-hidden />
      {activeCount ? (
        <>
          {/* Скрінрідер чує одну назву «Фільтри, 2 активні», підпис і число — для очей. */}
          <span aria-hidden>{filtersLabel}</span>
          <span className="sr-only">
            {`${filtersLabel}, ${t("filterBar.activeCount", { count: activeCount })}`}
          </span>
          <Badge variant="secondary" aria-hidden className="tabular-nums">
            {activeCount}
          </Badge>
        </>
      ) : (
        filtersLabel
      )}
    </>
  )
  // Перше відкриття не чекає на мережу.
  React.useEffect(
    () =>
      whenIdle(() => {
        void FilterPanelForm.preload()
      }),
    [FilterPanelForm],
  )
  const form = (
    <ErrorBoundary className="m-4 min-h-0">
      <React.Suspense fallback={<LoadingFallback className="h-24" />}>
        <FilterPanelForm
          filters={filters}
          value={value}
          onApply={(next) => {
            setOpen(false)
            onApply(next)
          }}
        />
      </React.Suspense>
    </ErrorBoundary>
  )
  // Число на значку — для очей; скрінрідер чує «Фільтри, 2 активні» з прихованого тексту, а не з
  // `aria-label`: назва кнопки містить видимий підпис (WCAG 2.5.3, axe `label-content-name-mismatch`).
  const button = (
    <Button
      ref={ref}
      variant="outline"
      onPointerEnter={() => {
        void FilterPanelForm.preload()
      }}
      onFocus={() => {
        void FilterPanelForm.preload()
      }}
    />
  )
  if (sheet)
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger render={button}>{label}</SheetTrigger>
        <SheetContent
          side="bottom"
          className="max-h-[calc(100dvh-2rem)] gap-0" // erp-ui: allow-raw-value — відступ 1 rem від верху екрана
        >
          <SheetHeader className="pb-2">
            <SheetTitle>{t("filterBar.filters")}</SheetTitle>
          </SheetHeader>
          {form}
        </SheetContent>
      </Sheet>
    )
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger render={button}>{label}</PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-(--available-height) w-96 max-w-(--available-width) gap-0 overflow-hidden p-0"
      >
        <PopoverTitle className="px-4 pt-4 pb-2 text-base">
          {t("filterBar.filters")}
        </PopoverTitle>
        {form}
      </PopoverContent>
    </Popover>
  )
}
