import * as React from "react"

import { TRANSITION_REASON_MAX_LENGTH } from "@/registry/lib/document-lifecycle"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukDocuments } from "@/registry/lib/i18n-uk-documents"
import { Field, FieldError, FieldLabel } from "@/registry/ui/field"
import { Textarea } from "@/registry/ui/textarea"

/**
 * Поле причини дії (ADR-0057): підпис за тим, чи причина обов'язкова, межа довжини контракту, помилка
 * під полем. Діалог дії над документом і масової дії (erp/bulk-action, ADR-0066; erp/selection-action, ADR-0120).
 */
export function TransitionReasonField({
  ref,
  reason,
  value,
  error,
  onChange,
}: {
  ref?: React.Ref<HTMLTextAreaElement>
  reason: "required" | "optional"
  value: string
  error: string | null
  onChange: (value: string) => void
}) {
  const t = useErpUiT(ukDocuments)
  const id = React.useId()
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={`${id}-reason`}>
        {reason === "required"
          ? t("documentActions.reason")
          : t("documentActions.reasonOptional")}
      </FieldLabel>
      <Textarea
        ref={ref}
        id={`${id}-reason`}
        value={value}
        maxLength={TRANSITION_REASON_MAX_LENGTH}
        required={reason === "required"}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => {
          onChange(event.target.value)
        }}
      />
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </Field>
  )
}
