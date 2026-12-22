import * as React from "react"
import { REGEXP_ONLY_DIGITS } from "input-otp"

import { Field, FieldError, FieldLabel } from "@/registry/ui/field"
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/registry/ui/input-otp"

export interface CodeFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  /** Введено останню цифру: форма відправляє код сама. */
  onComplete?: (value: string) => void
  /** Скільки цифр у коді; за замовчуванням 6. */
  length?: number
  /** Текст помилки під полем. */
  error?: string
  disabled?: boolean
  ref?: React.Ref<HTMLInputElement>
}

/**
 * Поле коду з цифр клітинками: із застосунку, SMS чи листа (ADR-0010). Для скрінрідера, вставки й автозаповнення —
 * одне справжнє поле. Без ra-core (ADR-0119).
 */
export function CodeField({
  id,
  label,
  value,
  onChange,
  onComplete,
  length = 6,
  error,
  disabled,
  ref,
}: CodeFieldProps) {
  const half = Math.ceil(length / 2)
  const slots = (from: number, to: number) =>
    Array.from({ length: to - from }, (_, i) => (
      <InputOTPSlot key={from + i} index={from + i} />
    ))
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputOTP
        ref={ref}
        id={id}
        maxLength={length}
        pattern={REGEXP_ONLY_DIGITS}
        inputMode="numeric"
        value={value}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={onChange}
        onComplete={onComplete}
      >
        <InputOTPGroup>{slots(0, half)}</InputOTPGroup>
        <InputOTPSeparator />
        <InputOTPGroup>{slots(half, length)}</InputOTPGroup>
      </InputOTP>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </Field>
  )
}
