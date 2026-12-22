import { useQueryClient } from "@tanstack/react-query"
import { useDataProvider, type Identifier } from "@/registry/lib/ra-core"
import { toast } from "sonner"

import { useApiErrorMessage } from "@/registry/hooks/use-api-error-message"
import { usePinState, type PinApi } from "@/registry/hooks/use-pin-state"
import { isApiError } from "@/registry/lib/api"
import type { ErpDataProvider } from "@/registry/lib/data-provider"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukLists } from "@/registry/lib/i18n-uk-lists"
import {
  isPinned,
  PIN_LIMIT_CODE,
  type PinnableRecord,
} from "@/registry/lib/pins"

// Тип живе в hooks/use-pin-state, щоб кнопка для свого сервера не тягнула ra-core (ADR-0120); старий шлях лишається.
export type { PinApi }

/**
 * Закріплення запису вгорі списку цього користувача (lib/pins, ADR-0024).
 *
 * - Поки запит іде, `pinned` — стан, який людина вибрала; повторне натискання нічого не робить.
 * - Після відповіді — оголошення для скрінрідера («закріплено вгорі списку») і перечитування ресурсу:
 *   списки (порядок), картка (`pinned`). Вибраний стан тримається, доки не прийде новий запис: не
 *   вдалося перечитати — кнопка однаково показує те, що сервер зберіг.
 * - Помилка — сповіщення: межу вичерпано (`pin_limit`) — своїм текстом, інше — текстом за кодом.
 */
export function usePin(
  resource: string,
  record: { id: Identifier } & PinnableRecord,
  /** Назва запису для оголошення: «ТОВ «Ромашка» закріплено вгорі списку». */
  name: string,
): PinApi {
  const dataProvider = useDataProvider<ErpDataProvider>()
  const queryClient = useQueryClient()
  const t = useErpUiT(ukLists)
  const errorText = useApiErrorMessage()
  return usePinState({
    saved: isPinned(record),
    version: record,
    name,
    save: async (pinned) => {
      try {
        await dataProvider.setPinned(resource, record.id, pinned)
        return true
      } catch (error) {
        toast.error(
          isApiError(error) && error.code === PIN_LIMIT_CODE
            ? t("pins.limit")
            : t("pins.failed", { message: errorText(error) }),
        )
        return false
      }
    },
    onSaved: () => queryClient.invalidateQueries({ queryKey: [resource] }),
  })
}
