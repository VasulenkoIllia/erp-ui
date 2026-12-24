import * as React from "react"
import { XIcon } from "lucide-react"

import { RecordSourceLabels } from "@/registry/erp/record-source-labels"
import {
  emptyFilter,
  filterValueText,
  type FilterDefinition,
  type FilterDraft,
  type FilterTextFormat,
  type RecordFilter,
} from "@/registry/lib/filters"
import { useFormat } from "@/registry/lib/format"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukLists } from "@/registry/lib/i18n-uk-lists"
import { Button } from "@/registry/ui/button"

export interface FilterChipsProps {
  active: { definition: FilterDefinition; draft: FilterDraft }[]
  onRemove: (definition: FilterDefinition, empty: FilterDraft) => void
  onClear: () => void
  fallbackFocus: React.RefObject<HTMLButtonElement | null>
  /** Назва запису ресурсу в чипі фільтра `record`. */
  renderRecord?: (
    definition: RecordFilter,
    ids: readonly string[],
  ) => React.ReactNode
}

/** Чипи активних фільтрів зі «Прибрати» і «Скинути фільтри» (поза списком: це не фільтр). */
export function FilterChips({
  active,
  onRemove,
  onClear,
  fallbackFocus,
  renderRecord,
}: FilterChipsProps) {
  const t = useErpUiT(ukLists)
  const format = useFormat()
  const textFormat: FilterTextFormat = {
    date: (value) => format.date(value, "medium"),
    dateRange: (from, to) => format.dateRange(from, to, "medium"),
    money: (amount, currency) => format.money({ amount, currency }),
    from: (value) => t("filterBar.fromValue", { value }),
    to: (value) => t("filterBar.toValue", { value }),
    between: (from, to) => t("filterBar.between", { from, to }),
  }
  const buttons = React.useRef(new Map<string, HTMLButtonElement>())
  const remove = (index: number) => {
    const item = active[index]
    if (!item) return
    const neighbour = active[index + 1] ?? active[index - 1]
    onRemove(item.definition, emptyFilter(item.draft))
    const next = neighbour && buttons.current.get(neighbour.definition.id)
    ;(next ?? fallbackFocus.current)?.focus()
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ul
        aria-label={t("filterBar.active")}
        className="flex min-w-0 flex-wrap gap-2"
      >
        {active.map(({ definition, draft }, index) => (
          <li
            key={definition.id}
            className="flex max-w-full min-w-0 items-center gap-1 rounded-full border bg-muted ps-3 text-sm"
          >
            <span className="truncate">
              <span className="text-muted-foreground">{`${definition.label}: `}</span>
              {definition.kind === "lookup" && draft.kind === "lookup" ? (
                <RecordSourceLabels
                  source={definition.source}
                  ids={draft.values}
                />
              ) : definition.kind === "record" &&
                draft.kind === "record" &&
                renderRecord ? (
                renderRecord(definition, draft.values)
              ) : (
                filterValueText(definition, draft, textFormat)
              )}
            </span>
            <Button
              ref={(node) => {
                if (node) buttons.current.set(definition.id, node)
                else buttons.current.delete(definition.id)
              }}
              variant="ghost"
              size="icon-sm"
              className="touch-target relative shrink-0 rounded-full"
              aria-label={t("filterBar.remove", { label: definition.label })}
              onClick={() => {
                remove(index)
              }}
            >
              <XIcon aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <Button variant="ghost" size="sm" onClick={onClear}>
        {t("filterBar.clearAll")}
      </Button>
    </div>
  )
}
