import { useId, type ReactNode } from "react"

import {
  Field,
  FieldDescription,
  FieldError,
  FieldTitle,
} from "@/registry/ui/field"

/** Група з назвою над нею: радіогрупу називає `aria-labelledby`, а не `<label for>`. */
export function DemoGroup({
  label,
  error,
  hint,
  children,
}: {
  label: string
  error?: string | null
  hint?: ReactNode
  children: (aria: {
    "aria-labelledby": string
    "aria-describedby"?: string
    "aria-invalid"?: true
  }) => ReactNode
}) {
  const id = useId()
  const message = error ?? hint
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldTitle id={`${id}-label`}>{label}</FieldTitle>
      {children({
        "aria-labelledby": `${id}-label`,
        "aria-describedby": message ? `${id}-msg` : undefined,
        "aria-invalid": error ? true : undefined,
      })}
      {error ? (
        <FieldError id={`${id}-msg`}>{error}</FieldError>
      ) : hint ? (
        <FieldDescription id={`${id}-msg`}>{hint}</FieldDescription>
      ) : null}
    </Field>
  )
}
