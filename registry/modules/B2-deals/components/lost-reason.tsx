import { useCallback, useEffect, useRef, useState } from "react"

import {
  LazyFormDialog,
  usePreloadForm,
} from "@/components/erp/lazy-form-dialog"
import { lazyWithPreload } from "@/lib/lazy"

import { DEALS, LOST_DEAL_STATUS, type Deal } from "../contract"
import { useDealsT } from "../use-deals-t"
import type { LostValues } from "./lost-reason-dialog"

/**
 * Причина програшу на дошці (ADR-0117): питання до перенесення в «Програно». Діалог із вибором причини — окремим
 * чанком, як форми модуля (ADR-0026): він вантажиться, коли браузер вільний і людина може переносити угоди.
 */
const LostDialog = lazyWithPreload(() =>
  import("./lost-reason-dialog").then((m) => m.LostReasonDialog),
)

interface LostPrompt {
  readonly records: readonly Deal[]
  readonly resolve: (values: LostValues | null) => void
}

/**
 * Питання дошки перед перенесенням (`prepareMove`): у «Програно» — діалог причини, одна на всі вибрані угоди;
 * в інші колонки — нічого. Поки діалог відкритий, друге перенесення в «Програно» скасовується.
 */
export function useLostReasonPrompt() {
  const t = useDealsT()
  const [prompt, setPrompt] = useState<LostPrompt | null>(null)
  // Відповідь приходить поза рендером: зайнятість — у ref, як у порівнянні дошки.
  const pending = useRef<LostPrompt | null>(null)
  const finish = useCallback((values: LostValues | null) => {
    pending.current?.resolve(values)
    pending.current = null
    setPrompt(null)
  }, [])
  // Сторінку покинули з відкритим діалогом: перенесення не лишається чекати.
  useEffect(
    () => () => {
      pending.current?.resolve(null)
    },
    [],
  )
  const prepareMove = useCallback(
    (records: readonly Deal[], column: string) => {
      if (column !== LOST_DEAL_STATUS) return {}
      if (pending.current) return null
      return new Promise<LostValues | null>((resolve) => {
        pending.current = { records, resolve }
        setPrompt(pending.current)
      })
    },
    [],
  )
  usePreloadForm(LostDialog, { resource: DEALS, action: "update" })
  const cancel = useCallback(() => {
    finish(null)
  }, [finish])
  const dialog = prompt ? (
    <LazyFormDialog title={t("lost.title")} onClose={cancel}>
      <LostDialog
        records={prompt.records}
        onCancel={cancel}
        onConfirm={finish}
      />
    </LazyFormDialog>
  ) : null
  return { prepareMove, dialog }
}
