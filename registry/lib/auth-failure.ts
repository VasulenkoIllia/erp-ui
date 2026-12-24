import type { RequestFailure } from "@/registry/lib/request-failure"

/**
 * Чому сервер не прийняв форму входу чи підтвердження: проект перетворює відповідь свого сервера на цей тип, а
 * форма показує причину текстом мовою інтерфейсу (ADR-0099, ADR-0119). Текст сервера іншою мовою людині не
 * показуємо. Запит, стан форми й тексти причин — `hooks/use-auth-request`.
 */
export type AuthFormFailure =
  /** Невірний логін (email) чи пароль. */
  | { kind: "credentials" }
  /** Код із застосунку, резервний код чи код з SMS не підійшов. */
  | { kind: "codeInvalid" }
  /** Забагато спроб; `retryAfterSeconds` — з `Retry-After`. */
  | { kind: "rateLimited"; retryAfterSeconds?: number }
  /** Посилання запрошення чи скидання пароля недійсне, застаріло чи вже використане. */
  | { kind: "linkInvalid" }
  /** Причини будь-якого запиту: немає з'єднання, помилка сервера, свій текст проекту. */
  | RequestFailure

/** Що повертає запит форми: нічого — успіх, `AuthFormFailure` — причина відмови; кинута помилка — теж відмова. */
export type AuthFormResult = Promise<AuthFormFailure | undefined | void>

/**
 * Дії, які людина не підтвердила: «Скасувати» в діалозі повторного підтвердження (`useReauth().guard` і
 * `useReauthPrompt().guard` позначають помилку). Та сама помилка без діалогу — звичайна (ADR-0032).
 */
const cancelledReauth = new WeakSet<object>()

export function markReauthCancelled(error: unknown): void {
  if (typeof error === "object" && error !== null) cancelledReauth.add(error)
}

export function isReauthCancelled(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && cancelledReauth.has(error)
  )
}
