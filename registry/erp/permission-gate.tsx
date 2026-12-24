import type * as React from "react"

import { DeniedAction } from "@/registry/erp/denied-action"
import { useHasPermission, useMe } from "@/registry/hooks/use-me"
import { recordDenial } from "@/registry/lib/record-access"

/**
 * Показати вміст лише тим, кому дозволено (ADR-0003, ADR-0014): кнопки, розділи, пункти меню.
 * Це косметика інтерфейсу — сервер однаково перевіряє права (SPEC §17).
 *
 *   <PermissionGate resource="invoices" action="delete">
 *     <Button variant="destructive">Видалити</Button>
 *   </PermissionGate>
 *
 * `fallback` — що показати без права (за замовчуванням нічого); поки профіль вантажиться —
 * `loading` (за замовчуванням теж нічого, щоб кнопки не блимали). `record` — запис, над яким дія:
 * його позначка сервера (`deniedActions`, ADR-0037) теж забороняє дію; показати її неактивною з
 * причиною — `useRecordAccess` з hooks/use-record-access і `DeniedAction`.
 */
export function PermissionGate({
  resource,
  action,
  children,
  fallback = null,
  loading = null,
  record,
}: {
  resource: string
  action: string
  children: React.ReactNode
  fallback?: React.ReactNode
  loading?: React.ReactNode
  record?: unknown
}) {
  const { isPending } = useMe()
  const allowed =
    useHasPermission(resource, action) &&
    recordDenial(record, action) === undefined
  if (isPending) return <>{loading}</>
  return <>{allowed ? children : fallback}</>
}

// DeniedAction живе в erp/denied-action: їй права кіта не потрібні, причину дає той, хто показує дію (ADR-0119).
export { DeniedAction }
