import * as React from "react"

import { AuthFailureAlert } from "@/registry/erp/auth-failure-alert"
import {
  PasswordInput,
  PasswordStrengthMeter,
} from "@/registry/erp/password-field"
import {
  authFailureText,
  useAuthRequest,
} from "@/registry/hooks/use-auth-request"
import { formatMinutesSeconds } from "@/registry/hooks/use-countdown"
import type { AuthFormFailure } from "@/registry/lib/auth-failure"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukSignIn } from "@/registry/lib/i18n-uk-sign-in"
import { PASSWORD_MIN_LENGTH } from "@/registry/lib/password"
import { cn } from "@/registry/lib/utils"
import { Button } from "@/registry/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/registry/ui/field"
import { Input } from "@/registry/ui/input"
import { Spinner } from "@/registry/ui/spinner"

/**
 * Вхід і новий пароль для проекту зі своїм сервером і своїм входом (легкий набір, ADR-0099): без ra-core
 * і провайдера входу кіта. Форма збирає поля, перевіряє їх, показує зайнятість і помилки; запит на сервер
 * і перехід після успіху робить проект у `onSubmit`. Сторінку дає `AuthCard` (erp/auth-card).
 *
 *   <AuthCard title={t("auth.title")}>
 *     <LoginForm
 *       onSubmit={async ({ identifier, password }) => {
 *         const res = await fetch("/api/auth/login", { method: "POST", … })
 *         if (res.ok) { navigate("/"); return }
 *         if (res.status === 401) return { kind: "credentials" }
 *         if (res.status === 429)
 *           return { kind: "rateLimited", retryAfterSeconds: Number(res.headers.get("Retry-After")) || undefined }
 *         return { kind: "server" }
 *       }}
 *     />
 *   </AuthCard>
 *
 * - `onSubmit` нічого не повертає — успіх: форма лишається зайнятою, доки проект переходить далі чи прибирає
 *   її. Повертає `AuthFormFailure` — форма знову доступна й показує причину своїм текстом мовою інтерфейсу
 *   (текст сервера англійською людині не показуємо). Кидає (також синхронно) — «Немає з'єднання» для збою
 *   мережі (`TypeError` від `fetch`) і «Помилка сервера» для решти; саму помилку видно в консолі.
 * - «Забагато спроб» із `retryAfterSeconds` (заголовок `Retry-After`): кнопка чекає з відліком, далі знову
 *   доступна, а текст зникає. Без секунд чи довше за годину — лише текст «Спробуйте пізніше».
 * - Порожні поля й закороткий пароль — помилка біля поля й фокус на ньому, запит не йде. Повторне натискання,
 *   поки запит іде, нічого не робить.
 */

// Тип живе в lib/auth-failure: його беруть і форми коду та повторного підтвердження (ADR-0119).
export type { AuthFormFailure }

/** Відправка форми: поки йде відлік «Забагато спроб», запит не відправляється. */
function useAuthFormSubmit<TValues>(
  onSubmit: (values: TValues) => Promise<AuthFormFailure | undefined>,
) {
  const { busy, failure, secondsLeft, run } = useAuthRequest({
    holdOnSuccess: true,
  })
  const submit = (values: TValues) => {
    if (secondsLeft === 0) void run(() => onSubmit(values))
  }
  return { busy, failure, secondsLeft, submit }
}

/** Текст поля форми за його `name`; поля немає — порожній рядок. */
function formText(form: HTMLFormElement, name: string): string {
  const field = form.elements.namedItem(name)
  return field instanceof HTMLInputElement ? field.value : ""
}

function SubmitButton({
  busy,
  secondsLeft,
  children,
}: {
  busy: boolean
  secondsLeft: number
  children: React.ReactNode
}) {
  return (
    <Button
      type="submit"
      className="w-full"
      disabled={busy || secondsLeft > 0}
      focusableWhenDisabled
      aria-busy={busy || undefined}
    >
      {busy ? <Spinner aria-hidden /> : null}
      {children}
      {secondsLeft > 0 ? (
        <span aria-hidden className="tabular-nums">
          {formatMinutesSeconds(secondsLeft)}
        </span>
      ) : null}
    </Button>
  )
}

export interface LoginFormValues {
  /** Логін чи email без пробілів на краях. */
  identifier: string
  password: string
}

type LoginField = "identifier" | "password"
const LOGIN_FIELDS: readonly LoginField[] = ["identifier", "password"]

export interface LoginFormProps {
  /** Перше поле: логін (за замовчуванням) чи email — підпис, тип поля й автозаповнення. */
  identifier?: "login" | "email"
  onSubmit: (values: LoginFormValues) => Promise<AuthFormFailure | undefined>
  /** Поруч із підписом пароля: посилання «Забули пароль?». */
  forgotPassword?: React.ReactNode
  className?: string
}

/** Вхід логіном (чи email) і паролем для свого сервера проекту (ADR-0099). */
export function LoginForm({
  identifier: kind = "login",
  onSubmit,
  forgotPassword,
  className,
}: LoginFormProps) {
  const t = useErpUiT(ukSignIn)
  const ids = React.useId()
  const [missing, setMissing] = React.useState<Record<LoginField, boolean>>({
    identifier: false,
    password: false,
  })
  const { busy, failure, secondsLeft, submit } = useAuthFormSubmit(onSubmit)
  const fieldId = (field: LoginField) => `${ids}-${field}`
  const invalid = (field: LoginField) =>
    missing[field]
      ? { "aria-invalid": true, "aria-describedby": `${fieldId(field)}-error` }
      : {}
  const typed = (field: LoginField) => () => {
    if (missing[field])
      setMissing((current) => ({ ...current, [field]: false }))
  }

  return (
    <form
      className={cn("space-y-4", className)}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        // Значення — з полів, а не зі стану: менеджер паролів може вставити їх без події введення.
        const values = {
          identifier: formText(event.currentTarget, "username").trim(),
          password: formText(event.currentTarget, "password"),
        }
        const next = {
          identifier: !values.identifier,
          password: !values.password,
        }
        setMissing(next)
        const first = LOGIN_FIELDS.find((field) => next[field])
        if (first) document.getElementById(fieldId(first))?.focus()
        else submit(values)
      }}
    >
      <AuthFailureAlert text={failure && authFailureText(t, failure, kind)} />
      <FieldGroup>
        <Field data-invalid={missing.identifier || undefined}>
          <FieldLabel htmlFor={`${ids}-identifier`}>
            {kind === "login" ? t("auth.login") : t("auth.email")}
          </FieldLabel>
          <Input
            id={fieldId("identifier")}
            name="username"
            type={kind === "login" ? "text" : "email"}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={typed("identifier")}
            {...invalid("identifier")}
          />
          {missing.identifier ? (
            <FieldError id={`${fieldId("identifier")}-error`}>
              {t("auth.fieldErrors.required")}
            </FieldError>
          ) : null}
        </Field>
        <Field data-invalid={missing.password || undefined}>
          <div className="flex items-baseline justify-between gap-2">
            <FieldLabel htmlFor={fieldId("password")}>
              {t("auth.password")}
            </FieldLabel>
            {forgotPassword}
          </div>
          <PasswordInput
            id={fieldId("password")}
            name="password"
            autoComplete="current-password"
            onChange={typed("password")}
            {...invalid("password")}
          />
          {missing.password ? (
            <FieldError id={`${fieldId("password")}-error`}>
              {t("auth.fieldErrors.required")}
            </FieldError>
          ) : null}
        </Field>
      </FieldGroup>
      <SubmitButton busy={busy} secondsLeft={secondsLeft}>
        {t("auth.signIn")}
      </SubmitButton>
    </form>
  )
}

export interface SetPasswordFormProps {
  onSubmit: (values: {
    password: string
  }) => Promise<AuthFormFailure | undefined>
  /** Мінімум довжини пароля, символів; за замовчуванням — типовий кіта. */
  minLength?: number
  /** Логін, ім'я, email — їх не повинно бути в паролі (підказка надійності). */
  context?: string[]
  /** Текст кнопки; за замовчуванням «Зберегти пароль». */
  submitLabel?: string
  /** Поля перед паролем (ім'я в запрошенні). */
  children?: React.ReactNode
  className?: string
}

/**
 * Новий пароль за посиланням запрошення чи скидання (ADR-0099): поле з «Показати пароль», підказка
 * надійності, мінімум довжини проекту. Токен із посилання читає проект (`/invite#токен`: `location.hash`) і
 * надсилає сам; недійсне посилання — `{ kind: "linkInvalid" }`.
 */
export function SetPasswordForm({
  onSubmit,
  minLength = PASSWORD_MIN_LENGTH,
  context,
  submitLabel,
  children,
  className,
}: SetPasswordFormProps) {
  const t = useErpUiT(ukSignIn)
  const ids = React.useId()
  const [password, setPassword] = React.useState("")
  const [fieldMessage, setFieldMessage] = React.useState<string>()
  const { busy, failure, secondsLeft, submit } = useAuthFormSubmit(onSubmit)

  return (
    <form
      className={cn("space-y-4", className)}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const message = !password
          ? t("auth.fieldErrors.required")
          : password.length < minLength
            ? t("auth.passwordTooShort", { min: minLength })
            : undefined
        setFieldMessage(message)
        if (message) document.getElementById(`${ids}-password`)?.focus()
        else submit({ password })
      }}
    >
      <AuthFailureAlert text={failure && authFailureText(t, failure)} />
      <FieldGroup>
        {children}
        <Field data-invalid={fieldMessage ? true : undefined}>
          <FieldLabel htmlFor={`${ids}-password`}>
            {t("auth.reset.password")}
          </FieldLabel>
          <PasswordInput
            id={`${ids}-password`}
            name="password"
            autoComplete="new-password"
            value={password}
            aria-invalid={fieldMessage ? true : undefined}
            aria-describedby={`${fieldMessage ? `${ids}-error ` : ""}${ids}-strength`}
            onChange={(event) => {
              setPassword(event.target.value)
              setFieldMessage(undefined)
            }}
          />
          {fieldMessage ? (
            <FieldError id={`${ids}-error`}>{fieldMessage}</FieldError>
          ) : null}
          <PasswordStrengthMeter
            id={`${ids}-strength`}
            password={password}
            context={context}
            minLength={minLength}
          />
        </Field>
      </FieldGroup>
      <SubmitButton busy={busy} secondsLeft={secondsLeft}>
        {submitLabel ?? t("auth.reset.submit")}
      </SubmitButton>
    </form>
  )
}
