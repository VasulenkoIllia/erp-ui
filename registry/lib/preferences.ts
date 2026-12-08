/**
 * Вподобання користувача на сервері (PF11, SPEC §6.2): палітра, тема, щільність, сайдбар, мова.
 *
 * - `GET /me/preferences` → вподобання; `PUT /me/preferences` — зберегти.
 * - Сервер — джерело правди; localStorage (lib/appearance) — лише кеш, щоб не блимало до відповіді.
 * - `syncPreferences` після входу застосовує серверні вподобання й далі надсилає кожну зміну
 *   (з паузою, щоб серія перемикань стала одним запитом).
 */
import type { ApiClient } from "@/registry/lib/api"
import {
  getAppearance,
  pickAppearance,
  setAppearance,
  subscribeAppearance,
  type Appearance,
} from "@/registry/lib/appearance"
import { callEndpoint } from "@/registry/lib/endpoints"
import {
  PREFERENCES_ENDPOINTS,
  preferencesSchema,
  type Preferences,
} from "@/registry/lib/preferences-core"

// Схема й адреси без i18next — у `lib/preferences-core` (ADR-0093, ADR-0109); проект бере їх і звідси, як раніше.
export { PREFERENCES_ENDPOINTS, preferencesSchema }
export type { Preferences }

const same = (a: Appearance, b: Appearance) =>
  (Object.keys(a) as (keyof Appearance)[]).every((key) => a[key] === b[key])

/**
 * Застосовує вподобання з сервера й стежить за змінами. Повертає функцію зупинки
 * (викликати при виході). Помилка завантаження не ламає застосунок: лишається кеш.
 */
export async function syncPreferences(
  client: ApiClient,
  { debounceMs = 500 }: { debounceMs?: number } = {},
): Promise<() => void> {
  let saved: Appearance = getAppearance()
  try {
    const remote = await callEndpoint(client, PREFERENCES_ENDPOINTS.get)
    // Лише те, що сервер знає: решта лишається типовою (компанії, бренду).
    const patch = pickAppearance(remote)
    saved = { ...getAppearance(), ...patch }
    if (Object.keys(patch).length) setAppearance(patch)
  } catch {
    // Офлайн чи сервер недоступний — працюємо з кешем, збережемо при наступній зміні.
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  const unsubscribe = subscribeAppearance(() => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      const next = getAppearance()
      if (same(next, saved)) return
      saved = next
      callEndpoint(client, PREFERENCES_ENDPOINTS.save, { body: next }).catch(
        () => {
          // Не вдалося — спробуємо з наступною зміною; кеш уже оновлено.
        },
      )
    }, debounceMs)
  })
  return () => {
    clearTimeout(timer)
    unsubscribe()
  }
}
