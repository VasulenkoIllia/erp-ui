import * as React from "react"

import { AuthFailureAlert } from "@/registry/erp/auth-failure-alert"
import { CodeField } from "@/registry/erp/code-field"
import { PasswordInput } from "@/registry/erp/password-field"
import {
  authFailureText,
  isFieldFailure,
  useAuthRequest,
} from "@/registry/hooks/use-auth-request"
import { formatMinutesSeconds } from "@/registry/hooks/use-countdown"
import {
  markReauthCancelled,
  type AuthFormResult,
} from "@/registry/lib/auth-failure"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukSignIn } from "@/registry/lib/i18n-uk-sign-in"
import { Button } from "@/registry/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/registry/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/registry/ui/field"
import { Spinner } from "@/registry/ui/spinner"

/**
 * Повторне підтвердження паролем чи кодом застосунку перед чутливою дією (ADR-0010), без ra-core й провайдера входу
 * (ADR-0119): запит робить проект. `erp/reauth-dialog` — те саме з провайдером входу кіта.
 *
 * Сервер сам просить підтвердження (відповідь на дію — «підтвердьте, що це ви»):
 *
 *   const { guard, dialog } = useReauthPrompt({
 *     needsReauth: isReauthNeeded, // (error) => error instanceof HttpError && error.code === "reauth_required"
 *     onConfirm: async (proof) => (await postReauth(proof)).ok ? undefined : { kind: "credentials" },
 *   })
 *   await guard(() => revealSecret(id)) // після підтвердження дія повторюється один раз
 *   return <>{…}{dialog}</>
 *
 * Пароль іде разом із дією — сам діалог, дія в `onConfirm`: `<ReauthPrompt lockWhileBusy open={…} onConfirm={…} … />`.
 */

/** Чим людина підтвердила: паролем або кодом із застосунку. */
export type ReauthProof = { password: string } | { code: string }

export interface ReauthPromptProps {
  open: boolean
  /** Перевірити на сервері: `credentials` чи `codeInvalid` — помилка під полем, решта причин — банером. */
  onConfirm: (proof: ReauthProof) => AuthFormResult
  onConfirmed: () => void
  onCancel: () => void
  /** Людина має застосунок кодів: можна підтвердити кодом замість пароля. */
  hasTotp?: boolean
  /**
   * Сама дія виконується в `onConfirm`: поки сервер відповідає, вікно не закрити, інакше людина вирішить, що
   * скасувала, а дія однаково виконається (як `lockWhileBusy` у `ConfirmDialog`).
   */
  lockWhileBusy?: boolean
}

export function ReauthPrompt({
  open,
  onConfirm,
  onCancel,
  ...form
}: ReauthPromptProps) {
  const isRunning = React.useRef(false)
  const confirm = async (proof: ReauthProof) => {
    isRunning.current = true
    try {
      return await onConfirm(proof)
    } finally {
      isRunning.current = false
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !(form.lockWhileBusy && isRunning.current)) onCancel()
      }}
    >
      {/* Форма живе лише у відкритому діалозі: кожне відкриття — без попереднього введення. */}
      <DialogContent>
        <ReauthForm
          open={open}
          onConfirm={confirm}
          onCancel={onCancel}
          {...form}
        />
      </DialogContent>
    </Dialog>
  )
}

function ReauthForm({
  open,
  onConfirm,
  onConfirmed,
  onCancel,
  hasTotp = false,
  lockWhileBusy = false,
}: ReauthPromptProps) {
  const t = useErpUiT(ukSignIn)
  const ids = React.useId()
  const [mode, setMode] = React.useState<"password" | "code">("password")
  const [value, setValue] = React.useState("")
  const [missing, setMissing] = React.useState(false)
  const { busy, failure, secondsLeft, run, clear } = useAuthRequest()
  const byPassword = mode === "password"
  const fieldId = `${ids}-${mode}`
  // «Скасувати», поки сервер ще перевіряє пароль: пізня відповідь уже нічого не підтверджує.
  const isWaiting = React.useRef(false)
  React.useEffect(() => {
    isWaiting.current = open
    return () => {
      isWaiting.current = false
    }
  }, [open])

  const submit = async () => {
    if (secondsLeft > 0) return
    if (!value) {
      setMissing(true)
      document.getElementById(fieldId)?.focus()
      return
    }
    const outcome = await run(() =>
      onConfirm(byPassword ? { password: value } : { code: value }),
    )
    if (!isWaiting.current) return
    if (outcome === "done") onConfirmed()
    else if (outcome === "failed") {
      setValue("")
      document.getElementById(fieldId)?.focus()
    }
  }
  const typeValue = (next: string) => {
    setValue(next)
    setMissing(false)
    if (isFieldFailure(failure)) clear()
  }

  let fieldMessage: string | undefined
  if (missing) fieldMessage = t("auth.fieldErrors.required")
  else if (isFieldFailure(failure))
    fieldMessage = byPassword
      ? t("auth.account.wrongCurrent")
      : t("auth.challenge.invalidCode")

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        // Діалог через портал: без зупинки подія дійшла б до форми, у якій діалог стоїть у дереві React.
        event.stopPropagation()
        void submit()
      }}
    >
      <DialogHeader>
        <DialogTitle>{t("auth.reauth.title")}</DialogTitle>
        <DialogDescription>{t("auth.reauth.description")}</DialogDescription>
      </DialogHeader>
      <AuthFailureAlert
        text={
          failure && !isFieldFailure(failure)
            ? authFailureText(t, failure)
            : undefined
        }
      />
      {byPassword ? (
        <Field data-invalid={fieldMessage ? true : undefined}>
          <FieldLabel htmlFor={fieldId}>{t("auth.password")}</FieldLabel>
          <PasswordInput
            id={fieldId}
            autoComplete="current-password"
            value={value}
            aria-invalid={fieldMessage ? true : undefined}
            aria-describedby={fieldMessage ? `${fieldId}-error` : undefined}
            onChange={(event) => {
              typeValue(event.target.value)
            }}
          />
          {fieldMessage ? (
            <FieldError id={`${fieldId}-error`}>{fieldMessage}</FieldError>
          ) : null}
        </Field>
      ) : (
        <CodeField
          id={fieldId}
          label={t("auth.reauth.code")}
          value={value}
          error={fieldMessage}
          onChange={typeValue}
        />
      )}
      {hasTotp ? (
        <Button
          type="button"
          variant="link"
          className="h-auto min-h-touch justify-start px-0"
          onClick={() => {
            setMode(byPassword ? "code" : "password")
            typeValue("")
          }}
        >
          {byPassword ? t("auth.reauth.useCode") : t("auth.reauth.usePassword")}
        </Button>
      ) : null}
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={lockWhileBusy && busy}
          onClick={onCancel}
        >
          {t("auth.account.cancel")}
        </Button>
        <Button type="submit" disabled={busy || secondsLeft > 0}>
          {busy ? <Spinner aria-hidden /> : null}
          {t("auth.reauth.submit")}
          {secondsLeft > 0 ? (
            <span aria-hidden className="tabular-nums">
              {formatMinutesSeconds(secondsLeft)}
            </span>
          ) : null}
        </Button>
      </DialogFooter>
    </form>
  )
}

export interface ReauthPromptOptions extends Pick<
  ReauthPromptProps,
  "onConfirm" | "hasTotp"
> {
  /** Чи просить сервер підтвердження цією помилкою. Стала функція (поза компонентом): від неї залежить `guard`. */
  needsReauth: (error: unknown) => boolean
}

/** Дія, що чекає на підтвердження. */
interface Waiter {
  error: unknown
  resolve: () => void
  reject: (error: unknown) => void
}

/**
 * `guard(дія)` виконує дію; якщо сервер просить підтвердження (`needsReauth`), показує діалог і після нього повторює
 * дію один раз. «Скасувати» — `guard` кидає ту саму помилку, позначену `isReauthCancelled` (lib/auth-failure): людина
 * сама відмовилась, тож це не збій. Кілька дій одразу чекають на одне підтвердження.
 */
export function useReauthPrompt({
  needsReauth,
  onConfirm,
  hasTotp,
}: ReauthPromptOptions) {
  // Черга — у ref, а не в стані: дія, що стала в неї, поки сервер перевіряє пароль, чекає на ту саму відповідь.
  const waiters = React.useRef<Waiter[]>([])
  const [open, setOpen] = React.useState(false)
  /** Кожне відкриття — нова форма. */
  const [opening, setOpening] = React.useState(0)

  const guard = React.useCallback(
    async <T,>(action: () => Promise<T>): Promise<T> => {
      try {
        return await action()
      } catch (error) {
        if (!needsReauth(error)) throw error
        await new Promise<void>((resolve, reject) => {
          if (waiters.current.length === 0) setOpening((count) => count + 1)
          waiters.current.push({ error, resolve, reject })
          setOpen(true)
        })
        return action()
      }
    },
    [needsReauth],
  )

  /** Закрити діалог і забрати всю чергу, також тих, хто став у неї щойно. */
  const settle = (finish: (waiter: Waiter) => void) => {
    setOpen(false)
    waiters.current.splice(0).forEach(finish)
  }

  const dialog = (
    <ReauthPrompt
      key={opening}
      open={open}
      hasTotp={hasTotp}
      onConfirm={onConfirm}
      onConfirmed={() => {
        settle((waiter) => {
          waiter.resolve()
        })
      }}
      onCancel={() => {
        settle((waiter) => {
          markReauthCancelled(waiter.error)
          waiter.reject(waiter.error)
        })
      }}
    />
  )
  return { guard, dialog }
}
