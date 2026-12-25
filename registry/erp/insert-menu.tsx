import * as React from "react"
import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox"

import { Button } from "@/registry/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/registry/ui/combobox"

/**
 * Кнопка зі списком і пошуком «вставити в текст» (UI12, ADR-0128): змінна, шаблон листа, готова відповідь. Список
 * нічого не запам'ятовує: вибране одразу йде в `onPick`.
 */
export interface InsertChoice {
  readonly id: string
  readonly label: string
  /** Другий рядок: значення змінної, мова чи тема шаблону. */
  readonly hint?: string
}

export interface InsertGroup {
  readonly id: string
  readonly label?: string
  readonly items: readonly InsertChoice[]
}

export interface InsertMenuProps {
  label: string
  icon?: React.ReactNode
  groups: readonly InsertGroup[]
  onPick: (id: string) => void
  /** Куди фокус після вибору: `text` — його поставить вставлення, `button` — назад на кнопку. */
  focusAfterPick?: "text" | "button"
  searchLabel: string
  /** Нічого не знайдено за пошуком. */
  notFoundText: string
  /** Рядок замість списку: вантажиться, порожньо, помилка. */
  statusText?: string
  /** «Спробувати ще» під рядком помилки чи примітка під списком. */
  footer?: React.ReactNode
  disabled?: boolean
}

export function InsertMenu({
  label,
  icon,
  groups,
  onPick,
  focusAfterPick = "text",
  searchLabel,
  notFoundText,
  statusText,
  footer,
  disabled,
}: InsertMenuProps) {
  const [query, setQuery] = React.useState("")
  const isPicked = React.useRef(false)
  return (
    <Combobox
      items={groups}
      value={null}
      itemToStringLabel={(choice: InsertChoice) => choice.label}
      inputValue={query}
      onInputValueChange={setQuery}
      onOpenChange={(open) => {
        if (open) isPicked.current = false
      }}
      onValueChange={(choice: InsertChoice | null) => {
        if (!choice) return
        isPicked.current = true
        onPick(choice.id)
      }}
      autoHighlight
      disabled={disabled}
    >
      <ComboboxPrimitive.Trigger
        // Роль кнопки тут — combobox: назвою їй вміст не стає.
        aria-label={label}
        render={<Button type="button" variant="outline" size="sm" />}
      >
        {icon}
        {label}
      </ComboboxPrimitive.Trigger>
      <ComboboxContent
        aria-label={label}
        className="w-80"
        // Закрили без вибору — фокус завжди повертається на кнопку.
        finalFocus={() => focusAfterPick === "button" || !isPicked.current}
      >
        <ComboboxInput
          showTrigger={false}
          aria-label={searchLabel}
          placeholder={searchLabel}
        />
        <InsertMenuStatus text={statusText} notFoundText={notFoundText} />
        <ComboboxList>
          {(group: InsertGroup) => (
            // Групи — з Base UI напряму: частина ui/combobox, якою не користується більше ніхто, важчає на всіх сторінках.
            <ComboboxPrimitive.Group key={group.id} items={group.items}>
              {group.label ? (
                <ComboboxPrimitive.GroupLabel className="px-2 py-1.5 text-xs text-muted-foreground">
                  {group.label}
                </ComboboxPrimitive.GroupLabel>
              ) : null}
              <ComboboxPrimitive.Collection>
                {(choice: InsertChoice) => (
                  <ComboboxItem
                    key={choice.id}
                    value={choice}
                    className="items-start py-1.5 pointer-coarse:min-h-touch"
                  >
                    <span className="min-w-0">
                      <span className="block break-words">{choice.label}</span>
                      {choice.hint ? (
                        <span className="line-clamp-2 text-xs break-words text-muted-foreground">
                          {choice.hint}
                        </span>
                      ) : null}
                    </span>
                  </ComboboxItem>
                )}
              </ComboboxPrimitive.Collection>
            </ComboboxPrimitive.Group>
          )}
        </ComboboxList>
        {footer ? <div className="px-2.5 py-1.5">{footer}</div> : null}
      </ComboboxContent>
    </Combobox>
  )
}

/** Стан списку чує й скрінрідер; «нічого не знайдено» Base UI показує лише для порожнього пошуку. */
function InsertMenuStatus({
  text,
  notFoundText,
}: {
  text?: string
  notFoundText: string
}) {
  return text ? (
    <>
      <ComboboxPrimitive.Status className="px-2.5 py-1.5 text-sm text-muted-foreground">
        {text}
      </ComboboxPrimitive.Status>
      {/* Без Empty Base UI пускає Escape порожнього списку далі, і закривається діалог форми. */}
      <ComboboxPrimitive.Empty hidden />
    </>
  ) : (
    <ComboboxPrimitive.Empty className="px-2.5 py-1.5 text-sm text-muted-foreground empty:p-0">
      {notFoundText}
    </ComboboxPrimitive.Empty>
  )
}
