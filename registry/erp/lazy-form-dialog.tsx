import * as React from "react"
import { useCanAccess } from "@/registry/lib/ra-core"

import { ErrorBoundary } from "@/registry/erp/error-boundary"
import { LoadingFallback } from "@/registry/erp/page-state"
import { whenIdle, type PreloadableComponent } from "@/registry/lib/lazy"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/registry/ui/dialog"

/**
 * Форма модуля окремим чанком (ADR-0026, ADR-0116): форма тягне react-hook-form, резолвер zod і поля вводу, тож
 * сторінка списку чи картки їх не вантажить, доки людина не відкрила форму.
 *
 *   const TaskForm = lazyWithPreload(loadTaskForm)  // динамічний імпорт файлу форми модуля
 *   export function TaskFormDialog(props: TaskFormDialogProps) {
 *     return (
 *       <LazyFormDialog title={…} onClose={props.onClose} finalFocus={props.finalFocus}>
 *         <TaskForm {...props} />
 *       </LazyFormDialog>
 *     )
 *   }
 *   usePreloadForm(TaskForm, { resource: "tasks", action: "create" })
 *
 * - `LazyFormDialog` — поки чанк вантажиться, діалог із назвою форми й спінером; не завантажився — стан помилки
 *   межі («Оновити сторінку» й «Спробувати ще»). Esc і «Закрити» його закривають. Коли форму замінює справжній
 *   діалог, фокус не повертається на кнопку під ним: інакше він на мить стрибав би з діалогу.
 * - `usePreloadForm` — чанк вантажиться, коли браузер вільний: перше відкриття не чекає на мережу. Без права на
 *   дію форму не відкрити, тож і чанк не потрібен.
 */
export function LazyFormDialog({
  title,
  onClose,
  finalFocus,
  children,
}: {
  /** Назва форми, та сама, що в діалозі самої форми: «Нова задача». */
  title: string
  onClose: () => void
  /** Куди повернути фокус після закриття: кнопка, що відкрила форму. */
  finalFocus?: React.RefObject<HTMLElement | null>
  /** Лінивий компонент форми зі своїм діалогом. */
  children: React.ReactNode
}) {
  const isClosingRef = React.useRef(false)
  const shell = (body: React.ReactNode) => (
    <Dialog
      open
      onOpenChange={(open) => {
        if (open) return
        isClosingRef.current = true
        onClose()
      }}
    >
      <DialogContent
        className="sm:max-w-2xl"
        finalFocus={() =>
          isClosingRef.current ? (finalFocus?.current ?? true) : false
        }
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  )
  return (
    <ErrorBoundary frame={shell} className="min-h-0 border-0">
      <React.Suspense fallback={shell(<LoadingFallback className="h-24" />)}>
        {children}
      </React.Suspense>
    </ErrorBoundary>
  )
}

/** Завантажити чанк форми, коли браузер вільний, якщо людина має право на дію `<ресурс>:<дія>`. */
export function usePreloadForm(
  component: Pick<PreloadableComponent<object>, "preload">,
  access: { resource: string; action: string },
) {
  const { canAccess } = useCanAccess(access)
  React.useEffect(
    () =>
      canAccess
        ? whenIdle(() => {
            void component.preload()
          })
        : undefined,
    [component, canAccess],
  )
}
