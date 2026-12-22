/**
 * Чому запит проекту не вдався (ADR-0120): проект перетворює відповідь свого сервера на цей тип, а елемент кіта
 * показує причину мовою інтерфейсу. Форми входу мають ті самі причини й свої (`AuthFormFailure`, lib/auth-failure),
 * тож перетворення відповіді в проекті одне. Запит і текст причини — `hooks/use-request`.
 */
export type RequestFailure =
  | { kind: "offline" }
  | { kind: "server" }
  /** Свій текст проекту мовою інтерфейсу. */
  | { kind: "message"; message: string }

/**
 * Помилка для консолі — лише назва, текст і стек: об'єкт помилки HTTP-клієнта часто несе тіло запиту, тобто пароль,
 * код чи дані клієнта, а консоль може збирати моніторинг.
 */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return typeof error
  const { name, message, stack = "" } = error
  // Стек у Safari й Firefox не містить тексту помилки.
  return stack.includes(message) && message
    ? stack
    : `${name}: ${message}\n${stack}`
}
