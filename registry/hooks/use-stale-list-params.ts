import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { ListStateApi } from "@/registry/hooks/use-list-state"
import { devWarnOnce } from "@/registry/lib/dev-build"
import { filterKeys, type FilterDefinition } from "@/registry/lib/filters"
import { useErpUiT } from "@/registry/lib/i18n"
import { ukLists } from "@/registry/lib/i18n-uk-lists"
import { staleListParams } from "@/registry/lib/list-params"

/** Метод ra-core в ключі запиту списку: `[ресурс, "getList", параметри]`. */
const LIST_QUERY = "getList"

/** Поле сортування запиту списку з його ключа: `{ sort: { field } }`, як у `useGetList` ra-core. */
function requestSortField(request: unknown): string | undefined {
  if (typeof request !== "object" || request === null) return undefined
  const { sort } = request as { sort?: unknown }
  if (typeof sort !== "object" || sort === null) return undefined
  const { field } = sort as { field?: unknown }
  return typeof field === "string" ? field : undefined
}

/**
 * Старе поле у списку (ADR-0111): сервер відповів 422 `unknown_field` на фільтр чи сортування (збережений
 * вид або закладка з полем, якого ресурс уже не має). Хук прибирає таке поле зі стану списку й адреси,
 * список сам повторює запит, а людина бачить сповіщення.
 *
 * - Слухає кеш запитів, а не один запит: рядки таблиці, дошка, календар і лічильники вкладок питають
 *   список кожен сам, і проектне подання (`ListReportLayout`) теж. Реагує на остаточну відмову: клієнт
 *   запитів кіта (`createQueryClient`) 422 не повторює, стандартний клієнт TanStack спершу повторить.
 * - Прибирає лише фільтри панелі й сортування: поле вкладки чи постійного фільтра (`fixedFilter`)
 *   лишається, і список показує помилку, як раніше. Без нього рядки були б не ті, що їх просили.
 * - Сортування скидає, лише коли відмовив запит із тим самим сортуванням, що зараз на екрані: пізня
 *   відповідь на попереднє сортування чи запит дошки зі своїм порядком його не чіпають.
 * - У розробці пише в консоль, що прибрано і чого прибрати не вдалося.
 */
export function useStaleListParams(
  resource: string,
  list: Pick<ListStateApi, "dropStale" | "state">,
  filters: readonly FilterDefinition[],
): void {
  const queryClient = useQueryClient()
  const t = useErpUiT(ukLists)
  const onFailure = React.useEffectEvent(
    (failure: unknown, request: unknown) => {
      const unknown = staleListParams(failure)
      if (!unknown) return
      const stale = {
        filter: unknown.filter,
        sort:
          unknown.sort && list.state.sort.field === requestSortField(request),
      }
      const dropped = list.dropStale?.(stale) ?? null
      const named = [...unknown.filter, ...(unknown.sort ? ["sort"] : [])]
      devWarnOnce(
        `stale-list/${resource}/${named.join(",")}`,
        `list "${resource}": the server does not know ${named.join(", ")}; ` +
          (dropped
            ? "the panel filter or sort was removed from the list state"
            : "nothing to remove (tab filter, fixedFilter, default sort or another request): the list shows the error"),
      )
      if (!dropped) return
      if (dropped.filter.length) {
        const labelOf = (key: string) =>
          filters.find((filter) => filterKeys(filter).includes(key))?.label ??
          key
        const fields = [...new Set(dropped.filter.map(labelOf))].join(", ")
        // Сталий `id`: два списки одного ресурсу на сторінці не показують те саме двічі.
        toast.info(t("filterBar.staleFilter", { fields }), {
          id: `erp-ui:stale-filter:${resource}`,
        })
      }
      if (dropped.sort)
        toast.info(t("filterBar.staleSort"), {
          id: `erp-ui:stale-sort:${resource}`,
        })
    },
  )
  React.useEffect(
    () =>
      queryClient.getQueryCache().subscribe((event) => {
        if (event.type !== "updated" || event.action.type !== "error") return
        const key: unknown = event.query.queryKey
        if (Array.isArray(key) && key[0] === resource && key[1] === LIST_QUERY)
          onFailure(event.action.error, key[2])
      }),
    [queryClient, resource],
  )
}
