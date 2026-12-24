import * as React from "react"
import { FingerprintIcon } from "lucide-react"

import { AuthFailureAlert } from "@/registry/erp/auth-failure-alert"
import { CodeField } from "@/registry/erp/code-field"
import {
  authFailureText,
  isFieldFailure,
  useAuthRequest,
} from "@/registry/hooks/use-auth-request"
import {
  formatMinutesSeconds,
  useCountdown,
} from "@/registry/hooks/use-countdown"
import type { Challenge } from "@/registry/lib/auth-core"
import type { AuthFactor } from "@/registry/lib/auth-factors"
import type {
  AuthFormFailure,
  AuthFormResult,
} from "@/registry/lib/auth-failure"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukSignIn } from "@/registry/lib/i18n-uk-sign-in"
import { PasskeyCancelledError, readSmsCode } from "@/registry/lib/passkey"
import { Alert, AlertDescription } from "@/registry/ui/alert"
import { Button } from "@/registry/ui/button"
import { Checkbox } from "@/registry/ui/checkbox"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/registry/ui/field"
import { Input } from "@/registry/ui/input"
import { Spinner } from "@/registry/ui/spinner"
import { Textarea } from "@/registry/ui/textarea"

const SENDS: AuthFactor[] = ["sms", "email"]

/**
 * Крок підтвердження (ADR-0010): код із застосунку, резервний код, SMS/Viber, email або ключ доступу.
 *
 * - Код з 6 цифр — клітинки (`ui/input-otp`); код з SMS підставляє система, а Chrome на Android —
 *   WebOTP. Шостий символ надсилає форму сам.
 * - «Надіслати ще раз» стає доступним через `resendIn` секунд; інші методи — кнопками нижче.
 * - «Запам'ятати пристрій» — лише для другого кроку після пароля, якщо проект це дозволяє.
 * - «Немає доступу до жодного способу?» (`onRequestRecovery`, ADR-0012) — запит адміністратору
 *   скинути другий крок; лише після пароля.
 * - Без ra-core й провайдера входу (ADR-0119): запити робить той, хто показує форму. Свій сервер проекту повертає
 *   причину відмови (`AuthFormFailure`): `codeInvalid` — під полем, `rateLimited` із секундами — відлік на кнопці;
 *   помилку API кіта (`ApiError`) форма розбирає сама. Проект без SMS, листів і ключів передає
 *   `{ method: "totp", methods: ["totp", "backup_code"], secondFactor: true }`.
 */
export function ChallengeForm({
  challenge,
  onVerify,
  onSend,
  onPasskey,
  trustedDeviceDays = 0,
  onRestart,
  onRequestRecovery,
}: {
  challenge: Challenge
  onVerify: (
    method: Exclude<AuthFactor, "passkey">,
    code: string,
    trustDevice: boolean,
  ) => AuthFormResult
  /**
   * Інший метод або повторне надсилання. Без нього метод міняється в самій формі: застосунку й резервному коду
   * надсилати нічого.
   */
  onSend?: (method: AuthFactor) => Promise<Challenge | AuthFormFailure>
  onPasskey?: (trustDevice: boolean) => AuthFormResult
  trustedDeviceDays?: number
  /** «Почати спочатку» (інший акаунт, забагато спроб). */
  onRestart?: () => void
  /** Запит адміністратору відновити доступ (`provider.requestRecovery`). */
  onRequestRecovery?: (comment: string) => AuthFormResult
}) {
  const t = useErpUiT(ukSignIn)
  const ids = React.useId()
  const codeId = `${ids}-code`
  const [current, setCurrent] = React.useState(challenge)
  const [code, setCode] = React.useState("")
  const [trust, setTrust] = React.useState(false)
  // Поки сервер перемикає метод, поле старого методу вимкнене: введене в нього зникло б.
  const [switching, setSwitching] = React.useState(false)
  // Один запит за раз: `onComplete` поля й відправка форми можуть збігтися.
  const {
    busy: verifying,
    failure,
    secondsLeft: waitSeconds,
    run,
    clear,
  } = useAuthRequest()
  // Надсилання — окремий запит: його «Забагато спроб» не забороняє ввести код, що вже прийшов.
  const sending = useAuthRequest()
  const busy = verifying || sending.busy
  const resend = useCountdown(challenge.resendIn ?? 0)
  const { until: resendAt } = resend
  const secondsLeft = Math.max(resend.secondsLeft, sending.secondsLeft)
  const method = current.method
  const length = current.codeLength ?? 6
  const digitsOnly = method !== "backup_code"
  const canTrust = current.secondFactor && trustedDeviceDays > 0

  const verify = async (value: string) => {
    if (method === "passkey" || switching || waitSeconds > 0) return
    sending.clear()
    const outcome = await run(() => onVerify(method, value, trust))
    if (outcome === "failed") setCode("")
  }

  const switchTo = async (next: AuthFactor) => {
    setSwitching(true)
    // «Забагато спроб» із відліком лишається: інший спосіб нових спроб не додає.
    if (waitSeconds === 0) clear()
    const outcome = await sending.run(async () => {
      const result = onSend
        ? await onSend(next)
        : { ...current, method: next, resendIn: undefined }
      if ("kind" in result) return result
      setCurrent(result)
      setCode("")
      resend.start(result.resendIn ?? 0)
      return undefined
    })
    setSwitching(false)
    focusCode.current = outcome === "done"
  }
  // Кнопка способу, яку натиснули, зникла з переліку чи чекає відліку: фокус — на поле коду, а не на початок сторінки.
  const focusCode = React.useRef(false)
  React.useEffect(() => {
    if (switching || !focusCode.current) return
    focusCode.current = false
    document.getElementById(codeId)?.focus()
  })

  const passkey = () => {
    sending.clear()
    return run(async () => {
      try {
        return await onPasskey?.(trust)
      } catch (error) {
        const cancelled = error instanceof PasskeyCancelledError
        return {
          kind: "message",
          message: t(
            cancelled ? "auth.passkeyCancelled" : "auth.passkeyFailed",
          ),
        }
      }
    })
  }

  // Chrome на Android сам читає код з SMS, якщо лист закінчується «@домен #код». Ефект лише ставить код у
  // поле, а відправляє його `onComplete` поля один раз і зі свіжим станом («Запам'ятати пристрій» на момент
  // коду, а не той, що був, коли метод став `sms`). Код іншої довжини людина введе сама; код попередньої SMS,
  // що прийшов, поки сервер надсилає новий, не береться. Кожне нове надсилання (`resendAt`) читає SMS знову.
  const onSmsCode = React.useEffectEvent((received: string) => {
    const fits =
      received.length === length && (!digitsOnly || /^\d+$/.test(received))
    if (fits && !switching) setCode(received)
  })
  React.useEffect(() => {
    if (method !== "sms") return
    const controller = new AbortController()
    void readSmsCode(controller.signal).then((received) => {
      if (received && !controller.signal.aborted) onSmsCode(received)
    })
    return () => {
      controller.abort()
    }
  }, [method, resendAt])

  const description =
    method === "sms" || method === "email"
      ? t(`auth.challenge.${method}`, {
          destination: current.destination ?? "",
        })
      : t(`auth.challenge.${method}`)
  const others = current.methods.filter((m) => m !== method)
  const codeError =
    method !== "passkey" && isFieldFailure(failure)
      ? t("auth.challenge.invalidCode")
      : undefined
  let banner: string | undefined
  if (sending.failure) banner = authFailureText(t, sending.failure)
  else if (failure && !codeError)
    // Без секунд від сервера спроби для цього входу скінчились: далі — лише спочатку.
    banner =
      failure.kind === "rateLimited" && !waitSeconds
        ? t("auth.challenge.tooManyAttempts")
        : authFailureText(t, failure)
  const typeCode = (value: string) => {
    setCode(value)
    if (codeError) clear()
  }

  return (
    <div data-slot="challenge-form" className="space-y-4">
      <p className="text-sm text-muted-foreground">{description}</p>
      <AuthFailureAlert text={banner} />

      {method === "passkey" ? (
        <Button
          id={codeId}
          type="button"
          className="w-full"
          disabled={busy}
          onClick={() => {
            void passkey()
          }}
        >
          {busy ? <Spinner aria-hidden /> : <FingerprintIcon aria-hidden />}
          {t("auth.challenge.usePasskey")}
        </Button>
      ) : (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void verify(code)
          }}
        >
          {digitsOnly ? (
            <CodeField
              id={codeId}
              label={t("auth.challenge.code")}
              length={length}
              value={code}
              disabled={switching}
              error={codeError}
              onChange={typeCode}
              onComplete={(value) => {
                void verify(value)
              }}
            />
          ) : (
            <Field data-invalid={codeError ? true : undefined}>
              <FieldLabel htmlFor={codeId}>
                {t("auth.challenge.code")}
              </FieldLabel>
              <Input
                id={codeId}
                value={code}
                autoComplete="one-time-code"
                spellCheck={false}
                autoCapitalize="none"
                className="font-mono tracking-widest"
                disabled={switching}
                aria-invalid={codeError ? true : undefined}
                aria-describedby={codeError ? `${ids}-code-error` : undefined}
                onChange={(event) => {
                  typeCode(event.target.value)
                }}
              />
              {codeError ? (
                <FieldError id={`${ids}-code-error`}>{codeError}</FieldError>
              ) : null}
            </Field>
          )}
          {canTrust ? (
            <TrustDevice
              id={`${ids}-trust`}
              days={trustedDeviceDays}
              checked={trust}
              disabled={busy}
              onChange={setTrust}
            />
          ) : null}
          <Button
            type="submit"
            className="w-full"
            disabled={
              busy ||
              waitSeconds > 0 ||
              code.replace(/\W/g, "").length < (digitsOnly ? length : 6)
            }
          >
            {busy ? <Spinner aria-hidden /> : null}
            {t("auth.challenge.verify")}
            {waitSeconds > 0 ? (
              <span aria-hidden className="tabular-nums">
                {formatMinutesSeconds(waitSeconds)}
              </span>
            ) : null}
          </Button>
        </form>
      )}

      {method === "passkey" && canTrust ? (
        <TrustDevice
          id={`${ids}-trust`}
          days={trustedDeviceDays}
          checked={trust}
          disabled={busy}
          onChange={setTrust}
        />
      ) : null}

      {onSend && SENDS.includes(method) ? (
        <Button
          type="button"
          variant="link"
          className="h-auto min-h-touch px-0"
          disabled={busy || secondsLeft > 0}
          onClick={() => {
            void switchTo(method)
          }}
        >
          {secondsLeft > 0
            ? t("auth.challenge.resendIn", {
                time: formatMinutesSeconds(secondsLeft),
              })
            : t("auth.challenge.resend")}
        </Button>
      ) : null}

      {others.length ? (
        <div className="space-y-1">
          <p className="text-sm font-medium">
            {t("auth.challenge.otherMethod")}
          </p>
          <ul className="flex flex-wrap gap-x-4">
            {others.map((other) => (
              <li key={other}>
                <Button
                  type="button"
                  variant="link"
                  className="h-auto min-h-touch px-0"
                  disabled={busy}
                  onClick={() => {
                    void switchTo(other)
                  }}
                >
                  {t(`auth.challenge.methods.${other}`)}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {onRequestRecovery && current.secondFactor ? (
        <RecoveryRequest onRequest={onRequestRecovery} />
      ) : null}

      {onRestart ? (
        <Button
          type="button"
          variant="ghost"
          className="w-full"
          onClick={onRestart}
        >
          {t("auth.challenge.restart")}
        </Button>
      ) : null}
    </div>
  )
}

/** «Немає доступу до жодного способу?» → запит адміністратору (ADR-0012). */
function RecoveryRequest({
  onRequest,
}: {
  onRequest: (comment: string) => AuthFormResult
}) {
  const t = useErpUiT(ukSignIn)
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  const [comment, setComment] = React.useState("")
  const { busy, failure, run } = useAuthRequest()
  const [sent, setSent] = React.useState(false)
  const panel = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (open) panel.current?.focus()
  }, [open])

  if (sent)
    return (
      <Alert variant="success" role="status">
        <AlertDescription>{t("auth.recovery.sent")}</AlertDescription>
      </Alert>
    )
  if (!open)
    return (
      <Button
        type="button"
        variant="link"
        className="h-auto min-h-touch px-0"
        onClick={() => {
          setOpen(true)
        }}
      >
        {t("auth.recovery.link")}
      </Button>
    )
  return (
    <div
      ref={panel}
      tabIndex={-1}
      className="space-y-3 rounded-lg border p-3 outline-none"
      data-slot="recovery-request"
    >
      <p className="text-sm font-medium">{t("auth.recovery.link")}</p>
      <p className="text-sm text-muted-foreground">
        {t("auth.recovery.description")}
      </p>
      <AuthFailureAlert text={failure && authFailureText(t, failure)} />
      <Field>
        <FieldLabel htmlFor={`${id}-comment`}>
          {t("auth.recovery.commentLabel")}
        </FieldLabel>
        <Textarea
          id={`${id}-comment`}
          rows={2}
          maxLength={500}
          value={comment}
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            setComment(event.target.value)
          }}
        />
        <FieldDescription id={`${id}-hint`}>
          {t("auth.recovery.commentHint")}
        </FieldDescription>
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={busy}
          onClick={() => {
            void run(() => onRequest(comment.trim())).then((outcome) => {
              if (outcome === "done") setSent(true)
            })
          }}
        >
          {busy ? <Spinner aria-hidden /> : null}
          {t("auth.recovery.submit")}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setOpen(false)
          }}
        >
          {t("auth.account.cancel")}
        </Button>
      </div>
    </div>
  )
}

function TrustDevice({
  id,
  days,
  checked,
  disabled,
  onChange,
}: {
  id: string
  days: number
  checked: boolean
  /** Поки код на сервері: вибір уже пішов із запитом, змінювати його пізно. */
  disabled: boolean
  onChange: (checked: boolean) => void
}) {
  const t = useErpUiT(ukSignIn)
  return (
    <Field orientation="horizontal" data-disabled={disabled || undefined}>
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => {
          onChange(value)
        }}
      />
      <FieldLabel htmlFor={id} className="font-normal">
        {t("auth.challenge.trustDevice", { count: days })}
      </FieldLabel>
    </Field>
  )
}
