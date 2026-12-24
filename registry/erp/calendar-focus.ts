import * as React from "react"

/**
 * Частина erp/event-calendar (лінивий чанк): фокус на події переживає перемальовування (UI08, ADR-0105). Ставиться разом
 * з erp/event-calendar.
 *
 * FullCalendar малює подію новим елементом, коли змінились дані (перенесення, оновлення з сервера): фокус з
 * прибраного елемента падає на `body` (WCAG 2.4.3). Календар пам'ятає подію з фокусом і, коли її елемент зник, а
 * фокус ніде, ставить його на новий елемент тієї ж події. Поки відкрите меню чи вікно події, подія лишається
 * «своєю»: туди повертається фокус після закриття (`focusedEvent`). Людина пішла деінде — календар фокуса не
 * чіпає.
 */

const EVENT_SELECTOR = "[data-calendar-event]"
/** Меню й вікно події — поза деревом календаря (портал): фокус там не забирає подію. */
const POPUP_SELECTOR = '[role="menu"], [role="dialog"], [role="alertdialog"]'

/** Елемент події: подія на кілька тижнів має кілька частин — перша видима. */
export function eventElementOf(
  root: HTMLElement | null,
  id: string,
): HTMLElement | null {
  const parts = Array.from(
    root?.querySelectorAll<HTMLElement>(
      `[data-calendar-event="${CSS.escape(id)}"]`,
    ) ?? [],
  )
  return (
    parts.find((part) => part.getClientRects().length > 0) ?? parts[0] ?? null
  )
}

export function useKeepEventFocus(root: React.RefObject<HTMLElement | null>) {
  const focused = React.useRef<{ id: string; element: HTMLElement } | null>(
    null,
  )
  React.useEffect(() => {
    const container = root.current
    if (!container) return
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (target && container.contains(target)) {
        const element = target.closest<HTMLElement>(EVENT_SELECTOR)
        const id = element?.dataset.calendarEvent
        focused.current = element && id ? { id, element } : null
      } else if (!target?.closest(POPUP_SELECTOR)) focused.current = null
    }
    const restore = () => {
      const current = focused.current
      if (!current || current.element.isConnected) return
      const active = document.activeElement
      if (active && active !== document.body) return
      eventElementOf(container, current.id)?.focus({ preventScroll: true })
    }
    // Клік повз подію (фокус лишається на body, focusin немає) — людина пішла деінде.
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (!target?.closest(`${EVENT_SELECTOR}, ${POPUP_SELECTOR}`))
        focused.current = null
    }
    const observer = new MutationObserver(restore)
    observer.observe(container, { childList: true, subtree: true })
    document.addEventListener("focusin", onFocusIn)
    document.addEventListener("pointerdown", onPointerDown)
    return () => {
      observer.disconnect()
      document.removeEventListener("focusin", onFocusIn)
      document.removeEventListener("pointerdown", onPointerDown)
    }
  }, [root])
  /** Елемент події з фокусом зараз (новий, якщо FullCalendar її перемалював): куди повернути фокус. */
  return React.useCallback(() => {
    const current = focused.current
    return current ? eventElementOf(root.current, current.id) : null
  }, [root])
}
