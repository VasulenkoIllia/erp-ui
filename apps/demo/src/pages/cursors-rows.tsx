import type { ReactNode } from "react"

import { Badge } from "@/registry/ui/badge"
import { Checkbox } from "@/registry/ui/checkbox"
import { Field, FieldLabel } from "@/registry/ui/field"
import { Switch } from "@/registry/ui/switch"

import { sample, type CursorKind } from "./cursors-model"

/** Рядок зразка: назва, курсор, який він показує, і живий елемент. */
export function Row({
  label,
  cursor,
  children,
}: {
  label: string
  cursor: CursorKind
  children: ReactNode
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
      {/* Назва курсора стоїть біля назви зразка й на телефоні, де сам зразок переходить у другий рядок. */}
      <span className="flex min-w-40 flex-1 flex-wrap items-center gap-2">
        <span>{label}</span>
        <Badge variant="outline" className="font-mono">
          {cursor}
        </Badge>
      </span>
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        {children}
      </div>
    </li>
  )
}

export function Rows({ children }: { children: ReactNode }) {
  return <ul className="divide-y">{children}</ul>
}

/** Прапорець чи перемикач із підписом в одному `Field`: зразок і контрол, і підпис. */
export function Toggle({
  id,
  kind,
  cursor,
  label,
  disabled,
  readOnly,
  defaultChecked,
}: {
  id: string
  kind: "checkbox" | "switch"
  cursor: CursorKind
  label: string
  disabled?: boolean
  readOnly?: boolean
  defaultChecked?: boolean
}) {
  const Control = kind === "checkbox" ? Checkbox : Switch
  return (
    <Field
      orientation="horizontal"
      data-disabled={disabled ? "true" : undefined}
    >
      <Control
        id={id}
        disabled={disabled}
        readOnly={readOnly}
        defaultChecked={defaultChecked}
        {...sample(cursor)}
      />
      <FieldLabel htmlFor={id} {...sample(cursor)}>
        {label}
      </FieldLabel>
    </Field>
  )
}
