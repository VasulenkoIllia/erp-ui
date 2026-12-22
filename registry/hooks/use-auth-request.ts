import * as React from "react"

import { useApiErrorMessage } from "@/registry/hooks/use-api-error-message"
import {
  formatMinutesSeconds,
  useCountdown,
} from "@/registry/hooks/use-countdown"
import { isApiError } from "@/registry/lib/api"
import {
  isReauthCancelled,
  type AuthFormFailure,
  type AuthFormResult,
} from "@/registry/lib/auth-failure"
import { useErpUiT, type ErpUiTranslate } from "@/registry/lib/i18n"
import { ukSignIn } from "@/registry/lib/i18n-uk-sign-in"
import { isChunkLoadError } from "@/registry/lib/lazy"
import { markActivity } from "@/registry/lib/session"

/** Довше за це відліку не показуємо: кнопка доступна, текст «Спробуйте пізніше». */
const MAX_RETRY_COUNTDOWN_SECONDS = 3600

/** Скільки секунд чекати після «Забагато спроб»; 0 — без відліку. */
function retrySeconds(failure: AuthFormFailure | undefined): number {
  if (failure?.kind !== "rateLimited") return 0
  const seconds = failure.retryAfterSeconds ?? 0
  return Number.isFinite(seconds) &&
    seconds > 0 &&
    seconds <= MAX_RETRY_COUNTDOWN_SECONDS
    ? Math.ceil(seconds)
    : 0
}

/** Текст причини; `t` — з рядками `lib/i18n-uk-sign-in`. */
export function authFailureText(
  t: ErpUiTranslate,
  failure: AuthFormFailure,
  identifier: "login" | "email" = "login",
): string {
  switch (failure.kind) {
    case "credentials":
      return identifier === "login"
        ? t("auth.invalidLogin")
        : t("auth.invalidCredentials")
    case "codeInvalid":
      return t("auth.challenge.invalidCode")
    case "rateLimited": {
      const seconds = retrySeconds(failure)
      return seconds
        ? t("auth.tooManyAttemptsIn", { time: formatMinutesSeconds(seconds) })
        : t("auth.tooManyAttempts")
    }
    case "linkInvalid":
      return t("auth.link.expired")
    case "offline":
      return t("apiErrors.offline")
    case "server":
      return t("apiErrors.server")
    case "message":
      if (failure.message.trim()) return failure.message
      break
  }
  // Невідома причина чи порожній текст (код проекту на JS, `as`): людина бачить хоча б «Помилка сервера».
  return t("apiErrors.server")
}

/** Відмова стосується самого поля пароля чи коду: текст — під полем, а не банером. */
export const isFieldFailure = (failure: AuthFormFailure | undefined) =>
  failure?.kind === "credentials" || failure?.kind === "codeInvalid"

/**
 * Помилка для консолі — лише назва, текст і стек: об'єкт помилки HTTP-клієнта часто несе тіло запиту, тобто пароль чи
 * код, а консоль може збирати моніторинг.
 */
function describeError(error: unknown): string {
  if (!(error instanceof Error)) return typeof error
  const { name, message, stack = "" } = error
  // Стек у Safari й Firefox не містить тексту помилки.
  return stack.includes(message) && message
    ? stack
    : `${name}: ${message}\n${stack}`
}

/** Кинута помилка → причина. Помилка API кіта — за її кодом; решту (мережа, код проекту) видно в консолі. */
function thrownFailure(
  error: unknown,
  t: ErpUiTranslate,
  apiMessage: (error: unknown) => string,
): AuthFormFailure {
  // «Скасувати» в повторному підтвердженні — рішення людини, а не збій: «Дію не виконано…», у консолі тихо.
  if (isReauthCancelled(error))
    return { kind: "message", message: t("auth.reauth.cancelled") }
  if (isApiError(error)) {
    if (error.fieldErrors?.code) return { kind: "codeInvalid" }
    if (error.status === 429) return { kind: "rateLimited" }
    return { kind: "message", message: apiMessage(error) }
  }
  console.error("erp-ui: sign-in request failed", describeError(error))
  // Старого чанка після деплою вже немає — теж TypeError, але допоможе лише оновлення сторінки.
  if (isChunkLoadError(error))
    return { kind: "message", message: apiMessage(error) }
  return error instanceof TypeError ? { kind: "offline" } : { kind: "server" }
}

/**
 * Відправити запит форми й отримати причину відмови: ту, що повернув проект, або за кинутою помилкою; undefined —
 * успіх. Для дій без своєї форми (рядок списку сесій); форма зі станом — `useAuthRequest`.
 */
export function useSettleAuthRequest() {
  const t = useErpUiT(ukSignIn)
  const apiMessage = useApiErrorMessage()
  return async (
    request: () => AuthFormResult,
  ): Promise<AuthFormFailure | undefined> => {
    try {
      const answer = await request()
      // Адаптер на JS може повернути тіло відповіді (`{ ok: true }`): відмова — лише об'єкт із причиною.
      return answer && typeof answer === "object" && "kind" in answer
        ? answer
        : undefined
    } catch (error) {
      return thrownFailure(error, t, apiMessage)
    }
  }
}

/** `skipped` — попередній запит ще триває, цей не відправлено. */
export type AuthRequestOutcome = "done" | "failed" | "skipped"

/**
 * Запит форми входу чи підтвердження: один за раз, причина відмови, відлік після «Забагато спроб» (ADR-0099,
 * ADR-0119). `holdOnSuccess` — після успіху форма лишається зайнятою, поки проект переходить далі: одноразове
 * посилання не витрачається двічі.
 */
export function useAuthRequest({ holdOnSuccess = false } = {}) {
  const settle = useSettleAuthRequest()
  const [busy, setBusy] = React.useState(false)
  const [failure, setFailure] = React.useState<AuthFormFailure>()
  const pending = React.useRef(false)
  const { secondsLeft, start } = useCountdown()

  const run = async (
    request: () => AuthFormResult,
  ): Promise<AuthRequestOutcome> => {
    if (pending.current) return "skipped"
    pending.current = true
    // Людина щойно надіслала форму входу: автовихід, що з'явиться після неї, рахує від цієї миті (lib/session).
    markActivity()
    setBusy(true)
    setFailure(undefined)
    const result = await settle(request)
    if (result || !holdOnSuccess) {
      pending.current = false
      setBusy(false)
    }
    if (!result) return "done"
    setFailure(result)
    const seconds = retrySeconds(result)
    if (seconds) start(seconds)
    return "failed"
  }

  return {
    busy,
    // Відлік скінчився — «Спробуйте через 0:30» уже неправда, а кнопка знову доступна.
    failure:
      retrySeconds(failure) > 0 && secondsLeft === 0 ? undefined : failure,
    /** Скільки ще чекати після «Забагато спроб»; 0 — можна пробувати. Інший запит чи введення відліку не знімає. */
    secondsLeft,
    run,
    clear: () => {
      setFailure(undefined)
    },
  }
}
