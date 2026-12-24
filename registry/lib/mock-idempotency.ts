/**
 * Ключ ідемпотентності в моках (ADR-0111): повтор запиту з тим самим `requestId` і тим самим тілом
 * повертає перший результат, а з іншим тілом — 409 `request_id_reused`. Перший результат мок тримає сам
 * (задача імпорту, запис стрічки, оплата); тут лише відбитки тіл, з якими ключ уже приходив.
 */
import { errorResponse } from "@/registry/lib/mock-server"

/** Тіло рядком з ключами за абеткою: інший порядок полів не робить запит іншим. */
function printOf(body: unknown): string {
  const print = JSON.stringify(body, (_key, value: unknown) =>
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? Object.fromEntries(
          Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : value,
  ) as string | undefined
  // Тіла немає (`undefined`): відбиток порожній, а не відсутній.
  return print ?? ""
}

/** Файл у відбитку тіла `multipart/form-data`: назва, розмір і тип, без вмісту. */
export const filePrint = (file: File) => ({
  name: file.name,
  size: file.size,
  type: file.type,
})

export function createRequestPrints() {
  const prints = new Map<string, string>()
  return {
    /** 409, якщо ключ уже приходив з іншим тілом; `null` — ключ новий або тіло те саме. */
    conflict(key: string, body: unknown) {
      const known = prints.get(key)
      return known !== undefined && known !== printOf(body)
        ? errorResponse(409, {
            code: "request_id_reused",
            message: "requestId was already used with a different body",
          })
        : null
    },
    remember(key: string, body: unknown) {
      prints.set(key, printOf(body))
    },
    clear() {
      prints.clear()
    },
  }
}
