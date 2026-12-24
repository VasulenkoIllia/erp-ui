import { QueryClient } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import {
  CoreAdminContext,
  type DataProvider,
  type GetListParams,
} from "@/registry/lib/ra-core"
import { useCallback, useState } from "react"
import { toast } from "sonner"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/registry/lib/api"
import type { DataTableColumn } from "@/registry/lib/data-table-core"
import type { FilterDefinition } from "@/registry/lib/filters"
import type {
  ListDefaults,
  ListFilter,
  ListTab,
} from "@/registry/lib/list-state"
import { SAVED_VIEWS_RESOURCE } from "@/registry/lib/saved-views"
import { ListReport, useListReport } from "@/registry/templates/list-report"

/** Старе поле у списку (ADR-0111): 422 `unknown_field` — поле зі стану прибрано, запит повторено. */

interface Row {
  id: string
  name: string
}
const ROWS: Row[] = [
  { id: "r-1", name: "Запис 1" },
  { id: "r-2", name: "Запис 2" },
]
const COLUMNS: DataTableColumn<Row>[] = [
  { id: "name", header: "Назва", cell: (row) => row.name, card: "title" },
]
const DEFAULTS: ListDefaults = {
  tab: "all",
  sort: { field: "name", order: "ASC" },
}
/** Поля, яких сервер уже не знає. */
const UNKNOWN_FILTER = "salary_gte"
const UNKNOWN_SORT = "salary"
const FILTERS: FilterDefinition[] = [
  {
    id: "salary",
    label: "Зарплата",
    field: "salary",
    kind: "money-range",
    currency: "UAH",
  },
]

/** Сервер за правилом країв: фільтр чи сортування за невідомим полем — 422 з назвою ключа. */
function fakeServer() {
  const getList = vi.fn((resource: string, params: GetListParams) => {
    if (resource === SAVED_VIEWS_RESOURCE)
      return Promise.resolve({ data: [], total: 0 })
    const fieldErrors: Record<string, string> = {}
    if (UNKNOWN_FILTER in (params.filter as ListFilter))
      fieldErrors[UNKNOWN_FILTER] = "unknown_field"
    if (params.sort?.field === UNKNOWN_SORT) fieldErrors.sort = "unknown_field"
    if (Object.keys(fieldErrors).length)
      return Promise.reject(
        new ApiError(422, {
          code: "validation",
          message: "List parameters",
          fieldErrors,
        }),
      )
    return Promise.resolve({ data: ROWS, total: ROWS.length })
  })
  const getListSettings = () => Promise.resolve({ perPage: null })
  return {
    provider: { getList, getListSettings } as unknown as DataProvider,
    getList,
  }
}

interface PageProps {
  initial: string
  tabs?: ListTab[]
  filters?: FilterDefinition[]
  fixedFilter?: ListFilter
}

/** Кожна зміна адреси списком: параметри й чи це заміна без запису в історії. */
const navigations = vi.fn<(next: string, replace: boolean) => void>()

function Page({ initial, tabs, filters, fixedFilter }: PageProps) {
  const [params, setParams] = useState(() => new URLSearchParams(initial))
  const onParamsChange = useCallback(
    (next: URLSearchParams, options?: { replace?: boolean }) => {
      navigations(next.toString(), options?.replace === true)
      setParams(next)
    },
    [],
  )
  const report = useListReport({
    resource: "records",
    params,
    onParamsChange,
    defaults: DEFAULTS,
    ...(tabs ? { tabs } : {}),
    ...(filters ? { filters } : {}),
    ...(fixedFilter ? { fixedFilter } : {}),
  })
  return (
    <div data-testid="page" data-params={params.toString()}>
      <ListReport<Row>
        report={report}
        title="Записи"
        tableLabel="Записи компанії"
        columns={COLUMNS}
        mode="pages"
      />
    </div>
  )
}

function renderPage(props: PageProps) {
  const server = fakeServer()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <CoreAdminContext dataProvider={server.provider} queryClient={queryClient}>
      <Page {...props} />
    </CoreAdminContext>,
  )
  return { ...server, queryClient }
}

const pageParams = () =>
  new URLSearchParams(screen.getByTestId("page").dataset.params)

const info = vi.spyOn(toast, "info")

beforeAll(() => {
  Element.prototype.scrollTo = vi.fn()
})
beforeEach(() => {
  info.mockClear()
  navigations.mockClear()
  toast.dismiss()
})

const TABS: ListTab[] = [
  { id: "all", label: "Усі", filter: {} },
  { id: "named", label: "З назвою", filter: { name_ne: "" } },
]
const STALE_FILTER_TEXT = "Сервер не фільтрує за: Зарплата. Фільтр прибрано."
const STALE_SORT_TEXT =
  "Сервер не сортує за цим полем. Повернуто звичне сортування."

describe("старе поле фільтра чи сортування", () => {
  it("фільтр панелі: поле прибрано з адреси, рядки показано, людина бачить сповіщення", async () => {
    renderPage({ initial: `${UNKNOWN_FILTER}=1000&q=запис`, filters: FILTERS })
    expect(await screen.findByText("Запис 1")).toBeInTheDocument()
    expect(pageParams().has(UNKNOWN_FILTER)).toBe(false)
    // Решта стану лишилась: прибрано лише те, що назвав сервер.
    expect(pageParams().get("q")).toBe("запис")
    expect(info).toHaveBeenCalledTimes(1)
    expect(info).toHaveBeenCalledWith(STALE_FILTER_TEXT, expect.anything())
  })

  it("рядки й лічильники вкладок відмовляють разом: одне сповіщення й одна заміна адреси", async () => {
    const server = renderPage({
      initial: `${UNKNOWN_FILTER}=1000`,
      filters: FILTERS,
      tabs: TABS,
    })
    expect(await screen.findByText("Запис 1")).toBeInTheDocument()
    // Старе поле несли і рядки, і лічильник кожної вкладки: відмов було кілька.
    const refused = server.getList.mock.calls.filter(
      ([resource, params]) =>
        resource === "records" &&
        UNKNOWN_FILTER in (params.filter as ListFilter),
    )
    expect(refused.length).toBeGreaterThan(1)
    expect(info).toHaveBeenCalledTimes(1)
    // Адресу замінено один раз і без запису в історії: «Назад» не поверне старе поле.
    expect(navigations).toHaveBeenCalledTimes(1)
    expect(navigations.mock.calls[0]?.[1]).toBe(true)
    expect(pageParams().has(UNKNOWN_FILTER)).toBe(false)
  })

  it("сортування: повертається сортування за замовчуванням", async () => {
    renderPage({ initial: `sort=-${UNKNOWN_SORT}` })
    expect(await screen.findByText("Запис 1")).toBeInTheDocument()
    expect(pageParams().has("sort")).toBe(false)
    expect(info).toHaveBeenCalledWith(STALE_SORT_TEXT, expect.anything())
  })

  it("фільтр і сортування разом: прибрано обидва, сповіщень два", async () => {
    renderPage({
      initial: `${UNKNOWN_FILTER}=1000&sort=-${UNKNOWN_SORT}`,
      filters: FILTERS,
      tabs: TABS,
    })
    expect(await screen.findByText("Запис 1")).toBeInTheDocument()
    expect(pageParams().has(UNKNOWN_FILTER)).toBe(false)
    expect(pageParams().has("sort")).toBe(false)
    expect(info).toHaveBeenCalledTimes(2)
    expect(info).toHaveBeenCalledWith(STALE_FILTER_TEXT, expect.anything())
    expect(info).toHaveBeenCalledWith(STALE_SORT_TEXT, expect.anything())
  })

  it("відмова іншому запитові ресурсу з іншим сортуванням: сортування списку лишається", async () => {
    const { queryClient } = renderPage({ initial: "sort=-name" })
    expect(await screen.findByText("Запис 1")).toBeInTheDocument()
    // Довідник того самого ресурсу просить список за полем, якого сервер не знає.
    await queryClient
      .fetchQuery({
        queryKey: [
          "records",
          "getList",
          { sort: { field: UNKNOWN_SORT, order: "ASC" }, filter: {} },
        ],
        queryFn: () =>
          Promise.reject(
            new ApiError(422, {
              code: "validation",
              message: "List parameters",
              fieldErrors: { sort: "unknown_field" },
            }),
          ),
      })
      .catch(() => undefined)
    expect(pageParams().get("sort")).toBe("-name")
    expect(info).not.toHaveBeenCalled()
  })

  it("постійний фільтр списку не прибирається: список показує помилку", async () => {
    renderPage({
      initial: "",
      filters: FILTERS,
      fixedFilter: { [UNKNOWN_FILTER]: "1000" },
    })
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument()
    })
    expect(screen.queryByText("Запис 1")).not.toBeInTheDocument()
    expect(navigations).not.toHaveBeenCalled()
    expect(info).not.toHaveBeenCalled()
  })

  it("поле вкладки не прибирається: список показує помилку, а не інші рядки", async () => {
    const server = renderPage({
      initial: "tab=rich",
      tabs: [
        { id: "all", label: "Усі", filter: {} },
        { id: "rich", label: "Багаті", filter: { [UNKNOWN_FILTER]: "1000" } },
      ],
    })
    await waitFor(() => {
      expect(server.getList).toHaveBeenCalledWith(
        "records",
        expect.objectContaining({
          filter: expect.objectContaining({
            [UNKNOWN_FILTER]: "1000",
          }) as unknown,
        }),
      )
    })
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument()
    })
    expect(pageParams().get("tab")).toBe("rich")
    expect(screen.queryByText("Запис 1")).not.toBeInTheDocument()
    expect(info).not.toHaveBeenCalled()
  })
})
