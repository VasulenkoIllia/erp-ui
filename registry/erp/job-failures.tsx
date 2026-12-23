import * as React from "react"
import { CircleCheckIcon, TriangleAlertIcon } from "lucide-react"

import { useFormat } from "@/registry/lib/format"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukLists } from "@/registry/lib/i18n-uk-lists"
import { JOB_FAILURE_SAMPLE, type JobFailureGroup } from "@/registry/lib/jobs"
import { Button } from "@/registry/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/registry/ui/dialog"

/**
 * Підсумок і невдачі масової дії (SPEC §8.1 стан 14, ADR-0018): текст підсумку з «Подробиці», а в них — причини
 * групами з кількістю й першими записами, «Повторити (N)» у підвалі. Без ra-core: фоновій задачі сервера кіта їх
 * показує erp/job-progress, дії свого сервера — erp/selection-action (ADR-0120).
 */

/** Невдачі кількох задач (повтор і попередні): одна група на причину. */
export function mergeFailures(groups: JobFailureGroup[]): JobFailureGroup[] {
  const byCode = new Map<string, JobFailureGroup>()
  for (const group of groups) {
    const same = byCode.get(group.code)
    byCode.set(
      group.code,
      same
        ? {
            ...same,
            count: same.count + group.count,
            retryable: same.retryable && group.retryable,
            items: [...same.items, ...group.items].slice(0, JOB_FAILURE_SAMPLE),
          }
        : group,
    )
  }
  return [...byCode.values()]
}

/**
 * Події з порталу діалогу спливають у сповіщення React-деревом: без цього перетягування в діалозі
 * «змахує» його, а фокус-події сповіщення повертають фокус із діалогу.
 */
const keepInDialog = (event: React.SyntheticEvent) => {
  event.stopPropagation()
}

export interface JobFailuresProps {
  failures: JobFailureGroup[]
  /** Що робили: «Погодження рахунків». */
  title: string
  /** Причина групи за кодом мовою інтерфейсу. */
  reason: (code: string) => string
  /** «Повторити (N)», якщо повтор можливий. */
  retry?: React.ReactNode
}

export function JobFailuresDialog({
  failures,
  title,
  reason,
  retry,
  onClose,
}: JobFailuresProps & { onClose: () => void }) {
  const t = useErpUiT(ukLists)
  const format = useFormat()
  const count = failures.reduce((sum, group) => sum + group.count, 0)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        onPointerDown={keepInDialog}
        onPointerMove={keepInDialog}
        onPointerUp={keepInDialog}
        onFocus={keepInDialog}
        onBlur={keepInDialog}
      >
        <DialogHeader>
          <DialogTitle>
            {t("jobs.failuresTitle", { value: format.number(count) })}
          </DialogTitle>
          <DialogDescription>
            {title}.{" "}
            {t(
              failures.some((group) => group.retryable)
                ? "jobs.failuresDescription"
                : "jobs.failuresNotice",
            )}
          </DialogDescription>
        </DialogHeader>
        <ul className="grid gap-3">
          {failures.map((group) => {
            const rest = group.count - group.items.length
            return (
              <li key={group.code} className="grid gap-1">
                <p className="font-medium">
                  {reason(group.code)}: {format.number(group.count)}
                  {group.retryable ? (
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      · {t("jobs.canRetry")}
                    </span>
                  ) : null}
                </p>
                <p className="text-muted-foreground tabular-nums">
                  {group.items.map((item) => item.title ?? item.id).join(", ")}
                  {rest > 0
                    ? ` ${t("jobs.andMore", { value: format.number(rest) })}`
                    : null}
                </p>
              </li>
            )
          })}
        </ul>
        <DialogFooter showCloseButton closeLabel={t("jobs.close")}>
          {retry}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Фокус пішов у діалог «Подробиці» (портал поза областю сповіщень): sonner, коли фокус виходить з
 * області, повертає його на елемент, з якого в неї зайшли. Тут не треба — діалог тримає фокус сам.
 */
const keepFocusInDialog = (event: React.FocusEvent) => {
  const next = event.relatedTarget
  if (next instanceof Element && next.closest('[role="dialog"]'))
    event.stopPropagation()
}

/** Підсумок у сповіщенні: текст, а з невдачами — «Подробиці» й «Повторити (N)». */
export function JobOutcome({
  text,
  isPartial = false,
  ...props
}: JobFailuresProps & {
  /** «Погоджено 1 150 з 1 200 рахунків». */
  text: string
  /** Частину не змінено, але причин сервер не дав: попередження без «Подробиці». */
  isPartial?: boolean
}) {
  const t = useErpUiT(ukLists)
  const [details, setDetails] = React.useState(false)
  const hasDetails = props.failures.length > 0
  const isWarning = hasDetails || isPartial
  const Icon = isWarning ? TriangleAlertIcon : CircleCheckIcon
  return (
    <>
      <p className="flex items-start gap-2 text-sm">
        <Icon
          aria-hidden
          className={
            isWarning
              ? "mt-0.5 size-4 shrink-0 text-warning-foreground"
              : "mt-0.5 size-4 shrink-0 text-success-foreground"
          }
        />
        {text}
      </p>
      {hasDetails ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDetails(true)
            }}
            onBlur={keepFocusInDialog}
          >
            {t("jobs.details")}
          </Button>
          {props.retry}
        </div>
      ) : null}
      {details ? (
        <JobFailuresDialog
          {...props}
          onClose={() => {
            setDetails(false)
          }}
        />
      ) : null}
    </>
  )
}
