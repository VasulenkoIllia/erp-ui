import * as React from "react"

import { useApiErrorMessage } from "@/registry/hooks/use-api-error-message"
import { isApiError } from "@/registry/lib/api"
import { isReauthCancelled } from "@/registry/lib/auth-failure"
import { useErpUiT } from "@/registry/lib/i18n"
import { isChunkLoadError } from "@/registry/lib/lazy"
import {
  describeError,
  type RequestFailure,
} from "@/registry/lib/request-failure"

/**
 * Кинута помилка → причина. Помилка API кіта — за її кодом; решту (мережа, код проекту) видно в консолі:
 * `erp-ui: <request> failed`.
 */
export function thrownRequestFailure(
  error: unknown,
  apiMessage: (error: unknown) => string,
  request: string,
): RequestFailure {
  if (isApiError(error)) return { kind: "message", message: apiMessage(error) }
  console.error(`erp-ui: ${request} failed`, describeError(error))
  // Старого чанка після деплою вже немає — теж TypeError, але допоможе лише оновлення сторінки.
  if (isChunkLoadError(error))
    return { kind: "message", message: apiMessage(error) }
  return error instanceof TypeError ? { kind: "offline" } : { kind: "server" }
}

/** Чим скінчився запит проекту; `cancelled` — людина не підтвердила дію паролем (`useReauthPrompt().guard`). */
export type RequestOutcome<T> =
  | { status: "done"; answer: T }
  | { status: "failed"; message: string }
  | { status: "cancelled" }

const isFailure = (answer: unknown): answer is RequestFailure =>
  typeof answer === "object" && answer !== null && "kind" in answer

/** Текст причини; `undefined` — проект передав поле, якого в тілі відповіді не було (`body.message` з `any`). */
function messageOf(failure: RequestFailure): string | undefined {
  if (failure.kind !== "message") return undefined
  const message: unknown = failure.message
  return typeof message === "string" && message.trim() ? message : undefined
}

/**
 * Запит проекту для елемента без форми (масова дія, закріплення; ADR-0120): відповідь, текст причини відмови мовою
 * інтерфейсу чи «Скасувати» в повторному підтвердженні — це рішення людини, а не збій. `name` — для консолі.
 */
export function useRequest() {
  const t = useErpUiT()
  const apiMessage = useApiErrorMessage()
  return React.useCallback(
    async <T>(
      name: string,
      request: () => Promise<T | RequestFailure>,
    ): Promise<RequestOutcome<T>> => {
      let failure: RequestFailure
      try {
        const answer = await request()
        if (!isFailure(answer)) return { status: "done", answer }
        failure = answer
      } catch (error) {
        if (isReauthCancelled(error)) return { status: "cancelled" }
        failure = thrownRequestFailure(error, apiMessage, name)
      }
      const message = messageOf(failure)
      if (message) return { status: "failed", message }
      // Невідома причина чи порожній текст (код проекту на JS) — хоча б «Помилка сервера».
      const code = failure.kind === "offline" ? "offline" : "server"
      return { status: "failed", message: t(`apiErrors.${code}`) }
    },
    [t, apiMessage],
  )
}
