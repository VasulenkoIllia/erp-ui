/**
 * Вподобання користувача на сервері (PF11, SPEC §6.2): палітра, тема, щільність, сайдбар, мова.
 *
 * - `GET /me/preferences` → вподобання; `PUT /me/preferences` — зберегти.
 * - Сервер — джерело правди; localStorage (lib/appearance) — лише кеш, щоб не блимало до відповіді.
 * - `syncPreferences` після входу застосовує серверні вподобання й далі надсилає кожну зміну
 *   (з паузою, щоб серія перемикань стала одним запитом).
 * - Надсилаємо, лише коли людина щось обрала сама: палітра компанії, що прийшла після входу, — не її вибір
 *   (ADR-0123). `chosen` у запиті каже серверу, які з п'яти значень обрано; сервер, що сам його не віддає,
 *   отримує п'ять значень, як раніше.
 */
import { isApiError, type ApiClient } from "@/registry/lib/api"
import {
  getAppearance,
  getChosenAppearance,
  pickAppearance,
  setChosenAppearance,
  setChosenKept,
  subscribeAppearance,
  type Appearance,
} from "@/registry/lib/appearance"
import { callEndpoint, type EndpointResult } from "@/registry/lib/endpoints"
import {
  PREFERENCES_ENDPOINTS,
  preferencesSchema,
  type Preferences,
} from "@/registry/lib/preferences-core"

// Схема й адреси без i18next — у `lib/preferences-core` (ADR-0093, ADR-0109); проект бере їх і звідси, як раніше.
export { PREFERENCES_ENDPOINTS, preferencesSchema }
export type { Preferences }

type Key = keyof Appearance
type Chosen = Partial<Appearance>
type RemotePreferences = EndpointResult<typeof PREFERENCES_ENDPOINTS.get>

const KEYS = preferencesSchema.keyof().options
const REQUEST_TIMEOUT_MS = 15_000

/** Вибір, який сервер підтвердив востаннє в цьому браузері (можливо, іншої людини). */
const CONFIRMED_STORAGE_KEY = "erp-ui:preferences-confirmed"

const same = (a: Chosen, b: Chosen) => KEYS.every((key) => a[key] === b[key])

/** Вибір, зібраний за ключами; `undefined` — людина цього не обирала. */
const collect = (valueOf: (key: Key) => unknown) =>
  Object.fromEntries(
    KEYS.map((key) => [key, valueOf(key)] as const).filter(
      ([, value]) => value !== undefined,
    ),
  ) as Chosen

function readConfirmed(local: Chosen): Chosen {
  try {
    const raw = localStorage.getItem(CONFIRMED_STORAGE_KEY)
    if (raw) return pickAppearance(JSON.parse(raw))
  } catch {
    // Сховище недоступне чи зіпсоване: як без позначки.
  }
  // Позначки ще немає, а в кеші всі п'ять значень: це копія запису, зробленого до `chosen`, а не вибір людини.
  return KEYS.every((key) => local[key] !== undefined) ? local : {}
}

function storeConfirmed(chosen: Chosen): void {
  try {
    localStorage.setItem(CONFIRMED_STORAGE_KEY, JSON.stringify(chosen))
  } catch {
    // Без сховища повернення «Як у компанії» з іншого пристрою побачить лише чистий браузер.
  }
}

/** Що з відповіді сервера — вибір людини. Без `chosen` — усе, що він назвав, як раніше. */
function chosenOn(remote: RemotePreferences): Chosen {
  const { chosen } = remote
  const values = pickAppearance(remote)
  return chosen
    ? collect((key) => (chosen.includes(key) ? values[key] : undefined))
    : values
}

/**
 * Вибір із сервера поверх кешу браузера. Значення з кешу, якого сервер не вважає обраним, лишається, тільки коли
 * сервер його ще не бачив (мова, обрана на сторінці входу). Підтверджене раніше означає одне з двох: людина
 * повернулась до типового на іншому пристрої або на цьому комп'ютері працював хтось інший.
 */
function mergeChosen(local: Chosen, remote: RemotePreferences): Chosen {
  const fromServer = chosenOn(remote)
  if (!remote.chosen) return { ...local, ...fromServer }
  const confirmed = readConfirmed(local)
  return collect(
    (key) =>
      fromServer[key] ??
      (local[key] === confirmed[key] ? undefined : local[key]),
  )
}

/** Останній запуск `syncPreferences`: запізніла відповідь про попередню людину вже не її, і її відкидаємо. */
let latestRun = 0

/** Сервер зараз не відповідає: спробуємо ще. Інша відмова (404, відповідь не за схемою) — його стала поведінка. */
const isUnavailable = (error: unknown) =>
  isApiError(error) &&
  (error.status === 0 || error.status === 429 || error.status >= 500)

/**
 * Застосовує вподобання з сервера й стежить за змінами. Повертає функцію зупинки
 * (викликати при виході). Помилка завантаження не ламає застосунок: лишається кеш.
 */
export async function syncPreferences(
  client: ApiClient,
  { debounceMs = 500 }: { debounceMs?: number } = {},
): Promise<() => void> {
  /** Вибір на старті: змінене після нього людина обрала вже зараз, і воно сильніше за відповідь сервера. */
  const start = getChosenAppearance()
  let saved = start
  let isLoaded = false
  let isChosenKnown = false
  let isStopped = false
  const run = ++latestRun

  const load = async () => {
    let remote: RemotePreferences
    try {
      const answer = await callEndpoint(client, PREFERENCES_ENDPOINTS.get, {
        timeoutMs: REQUEST_TIMEOUT_MS,
      })
      // Порожня відповідь (204) схеми не проходить і приходить `undefined`: вподобань ще немає.
      remote = answer ?? {}
    } catch (error) {
      // Без відповіді невідомо, що людина обрала на інших пристроях: перед збереженням спитаємо ще раз.
      isLoaded = !isUnavailable(error)
      return
    }
    if (isStopped || run !== latestRun) return
    isLoaded = true
    isChosenKnown = Boolean(remote.chosen)
    setChosenKept(isChosenKnown)
    const local = getChosenAppearance()
    const merged = mergeChosen(start, remote)
    // Серверу без `chosen` вибір із кешу не надсилаємо до першої зміни, як раніше.
    saved = isChosenKnown ? chosenOn(remote) : merged
    storeConfirmed(chosenOn(remote))
    const next = collect((key) =>
      local[key] === start[key] ? merged[key] : local[key],
    )
    if (!same(next, local)) setChosenAppearance(next)
  }

  const save = async () => {
    if (!isLoaded) await load()
    const next = getChosenAppearance()
    if (!isLoaded || isStopped || same(next, saved)) return
    saved = next
    const body: Preferences = getAppearance()
    const chosen = KEYS.filter((key) => next[key] !== undefined)
    try {
      const stored = await callEndpoint(client, PREFERENCES_ENDPOINTS.save, {
        body: isChosenKnown ? { ...body, chosen } : body,
        timeoutMs: REQUEST_TIMEOUT_MS,
      })
      // Підтверджено лише те, що сервер назвав обраним сам: інакше наступний вхід вважав би вибір скинутим.
      const isConfirmed = KEYS.every(
        (key) => stored.chosen?.includes(key) === chosen.includes(key),
      )
      if (!isChosenKnown || isConfirmed) storeConfirmed(next)
    } catch {
      // Не вдалося — спробуємо з наступною зміною; кеш уже оновлено.
    }
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  // Зміни йдуть по черзі: старіший запит не перезапише новішого.
  let queue = Promise.resolve()
  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      queue = queue.then(save, save)
    }, debounceMs)
  }

  await load()
  const unsubscribe = subscribeAppearance(schedule)
  // Обране до входу чи поки сервер відповідав: він цього ще не знає.
  if (!same(getChosenAppearance(), saved)) schedule()
  return () => {
    isStopped = true
    clearTimeout(timer)
    unsubscribe()
  }
}
