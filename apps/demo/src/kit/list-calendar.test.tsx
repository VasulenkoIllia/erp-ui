import { QueryClient } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useCallback, useState } from "react"
import { toast } from "sonner"
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { preloadEventCalendar } from "@/registry/erp/event-calendar"
import { ApiError, MAX_PER_PAGE } from "@/registry/lib/api"
import { instantIn, todayIn } from "@/registry/lib/dates"
import type { ListDefaults } from "@/registry/lib/list-state"
import {
  CoreAdminContext,
  type AuthProvider,
  type DataProvider,
  type GetListParams,
} from "@/registry/lib/ra-core"
import { SAVED_VIEWS_RESOURCE } from "@/registry/lib/saved-views"
import { setUserTimeZone } from "@/registry/lib/user-timezone"
import { ListCalendar } from "@/registry/templates/list-calendar"
import {
  ListReport,
  useListReport,
  type ListReportContentProps,
  type ListReportLayout,
} from "@/registry/templates/list-report"
import { Toaster } from "@/registry/ui/sonner"

import { waitForDialogFocus } from "@/test/dialog-focus"
import { allowAll, readOnly } from "./board.fixtures"

/** Крок UI08 (ADR-0105): шаблон календаря — запит за періодом, перенесення з версією, 409, причини, доступ. */

const KYIV = "Europe/Kyiv"
const TODAY = todayIn(KYIV)
const at = (time: string) => instantIn(TODAY, time, KYIV).toISOString()

interface Meeting {
  id: string
  version: number
  title: string
  startsAt: string
  endsAt: string
  owner: string
  seriesId?: string
  editedBy?: string
  deniedActions?: Record<string, string>
}

const MEETINGS: Meeting[] = [
  {
    id: "m-1",
    version: 1,
    title: "Нарада",
    startsAt: at("10:00"),
    endsAt: at("11:00"),
    owner: "u-1",
  },
  {
    id: "m-2",
    version: 1,
    title: "Планування",
    startsAt: at("12:00"),
    endsAt: at("12:30"),
    owner: "u-1",
    seriesId: "weekly",
  },
  {
    id: "m-3",
    version: 1,
    title: "Бюджет",
    startsAt: at("14:00"),
    endsAt: at("15:00"),
    owner: "u-2",
    editedBy: "Тарас Мельник",
  },
  {
    id: "m-4",
    version: 1,
    title: "Огляд",
    startsAt: at("16:00"),
    endsAt: at("17:00"),
    owner: "u-2",
    deniedActions: { update: "done" },
  },
]

function fakeServer() {
  let meetings = MEETINGS.map((meeting) => ({ ...meeting }))
  const getList = vi.fn((resource: string, params: GetListParams) => {
    if (resource === SAVED_VIEWS_RESOURCE)
      return Promise.resolve({ data: [], total: 0 })
    const filter = params.filter as Record<string, string | undefined>
    const found = meetings.filter(
      (meeting) =>
        (!filter.startsAt_lt || meeting.startsAt < filter.startsAt_lt) &&
        (!filter.endsAt_gt || meeting.endsAt > filter.endsAt_gt),
    )
    return Promise.resolve({ data: found, total: found.length })
  })
  const update = vi.fn(
    (
      _resource: string,
      {
        id,
        data,
      }: { id: string; data: Partial<Meeting>; previousData?: Meeting },
    ) => {
      const previous = meetings.find((meeting) => meeting.id === id) as Meeting
      const updated = { ...previous, ...data, version: previous.version + 1 }
      meetings = meetings.map((meeting) =>
        meeting.id === id ? updated : meeting,
      )
      return Promise.resolve({ data: updated })
    },
  )
  return {
    provider: {
      getList,
      update,
      getListSettings: () => Promise.resolve({ perPage: null }),
      saveListSettings: () => Promise.resolve({ perPage: null }),
    } as unknown as DataProvider,
    getList,
    update,
    meetingRequests: () =>
      getList.mock.calls
        .filter(([resource]) => resource === "meetings")
        .map(([, params]) => params),
  }
}

const PEOPLE = [
  { id: "u-1", name: "Олена Коваль" },
  { id: "u-2", name: "Іван Петренко" },
]
const FIELDS = { start: "startsAt", end: "endsAt" }
const DEFAULTS: Omit<ListDefaults, "layouts"> = {
  tab: "all",
  sort: { field: "startsAt", order: "ASC" },
  sortFields: ["startsAt"],
}

const onCreate = vi.fn()

function MeetingsCalendar(props: ListReportContentProps) {
  return (
    <ListCalendar<Meeting>
      {...props}
      fields={FIELDS}
      title={(meeting) => meeting.title}
      personOf={(meeting) => meeting.owner}
      people={PEOPLE}
      isRecurring={(meeting) => Boolean(meeting.seriesId)}
      lockedBy={(meeting) => meeting.editedBy}
      denialText={(_action, code) =>
        code === "done" ? "Проведену нараду не переносять" : undefined
      }
      onCreate={onCreate}
    />
  )
}

const LAYOUTS: ListReportLayout[] = [
  { id: "calendar", label: "Календар", component: MeetingsCalendar },
]

function Page() {
  const [params, setParams] = useState(() => new URLSearchParams())
  const onParamsChange = useCallback((next: URLSearchParams) => {
    setParams(next)
  }, [])
  const report = useListReport({
    resource: "meetings",
    params,
    onParamsChange,
    defaults: DEFAULTS,
    layouts: LAYOUTS,
  })
  return (
    <ListReport<Meeting>
      report={report}
      title="Наради"
      tableLabel="Наради команди"
      searchPlaceholder="Пошук нарад"
      columns={[]}
    />
  )
}

function renderCalendar(
  server: ReturnType<typeof fakeServer>,
  authProvider: AuthProvider = allowAll,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <CoreAdminContext
      dataProvider={server.provider}
      authProvider={authProvider}
      queryClient={queryClient}
    >
      <Page />
      <Toaster />
    </CoreAdminContext>,
  )
}

const event = (id: string) =>
  document.querySelector<HTMLElement>(`[data-calendar-event="${id}"]`)

async function openMenu(id: string) {
  const user = userEvent.setup()
  await waitFor(() => {
    expect(event(id)).not.toBeNull()
  })
  event(id)?.focus()
  await user.keyboard("{Enter}")
  return { user, menu: await screen.findByRole("menu") }
}

beforeAll(async () => {
  await preloadEventCalendar()
})

beforeEach(() => {
  toast.dismiss()
  onCreate.mockClear()
  // Наради — за годинником Києва: календар у тому самому поясі, а не в поясі процесу (у CI — UTC).
  setUserTimeZone(KYIV)
  // Вузький контейнер — список тижня: FullCalendar у jsdom не міряє клітинок місяця.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300)
})

afterEach(() => {
  setUserTimeZone(undefined)
  vi.restoreAllMocks()
})

describe("ListCalendar", () => {
  it("записи за видимим періодом одним запитом і кількість подій", async () => {
    const server = fakeServer()
    renderCalendar(server)
    expect(await screen.findByText("4 події")).toHaveAttribute("role", "status")
    const params = server.meetingRequests().at(-1)
    expect(params?.pagination).toEqual({ page: 1, perPage: MAX_PER_PAGE })
    expect(Object.keys(params?.filter as object).sort()).toEqual([
      "endsAt_gt",
      "startsAt_lt",
    ])
  })

  it("запис без дійсного початку календар не показує", async () => {
    const server = fakeServer()
    const broken = { ...MEETINGS[0], id: "m-9", startsAt: "" }
    server.getList.mockImplementation((resource: string) =>
      Promise.resolve(
        resource === SAVED_VIEWS_RESOURCE
          ? { data: [], total: 0 }
          : { data: [MEETINGS[0], broken], total: 2 },
      ),
    )
    renderCalendar(server)
    await waitFor(() => {
      expect(event("m-1")).not.toBeNull()
    })
    expect(event("m-9")).toBeNull()
  })

  it("«Перенести…»: зміна полів з версією, оголошення", async () => {
    const server = fakeServer()
    renderCalendar(server)
    const { user, menu } = await openMenu("m-1")
    within(menu).getByRole("menuitem", { name: "Перенести…" }).focus()
    await user.keyboard("{Enter}")
    await waitForDialogFocus()
    const time = screen.getByRole("textbox", { name: "Час" })
    await user.clear(time)
    await user.type(time, "0900")
    await user.click(screen.getByRole("button", { name: "Перенести" }))

    await waitFor(() => {
      expect(server.update).toHaveBeenCalledWith(
        "meetings",
        expect.objectContaining({
          id: "m-1",
          data: { startsAt: at("09:00"), endsAt: at("10:00") },
        }),
      )
    })
    expect(server.update.mock.lastCall?.[1].previousData?.version).toBe(1)
    await waitFor(() => {
      expect(document.getElementById("erp-ui-announcer")).toHaveTextContent(
        "«Нарада» перенесено на",
      )
    })
  })

  it("409: подію змінив інший — повідомлення, календар оновлено", async () => {
    const server = fakeServer()
    server.update.mockRejectedValueOnce(
      new ApiError(409, { code: "conflict", message: "Conflict" }),
    )
    renderCalendar(server)
    const { user, menu } = await openMenu("m-1")
    within(menu).getByRole("menuitem", { name: "Перенести…" }).focus()
    await user.keyboard("{Enter}")
    await waitForDialogFocus()
    const time = screen.getByRole("textbox", { name: "Час" })
    await user.clear(time)
    await user.type(time, "0900")
    const requests = server.meetingRequests().length
    await user.click(screen.getByRole("button", { name: "Перенести" }))
    expect(
      await screen.findByText(/щойно змінив інший користувач/),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(server.meetingRequests().length).toBeGreaterThan(requests)
    })
  })

  it.each([
    ["m-2", "Подія повторюється: змініть її у формі"],
    ["m-3", "Подію зараз редагує Тарас Мельник"],
    ["m-4", "Проведену нараду не переносять"],
  ])("%s: причина в меню замість «Перенести…»", async (id, reason) => {
    renderCalendar(fakeServer())
    const { menu } = await openMenu(id)
    expect(
      within(menu).getByRole("menuitem", { name: reason }),
    ).toHaveAttribute("aria-disabled", "true")
    expect(
      within(menu).queryByRole("menuitem", { name: "Перенести…" }),
    ).toBeNull()
  })

  it("без права update — «Немає права переносити події»", async () => {
    renderCalendar(fakeServer(), readOnly())
    const { menu } = await openMenu("m-1")
    expect(
      within(menu).getByRole("menuitem", {
        name: "Немає права переносити події",
      }),
    ).toBeInTheDocument()
  })

  it("«Створити» — за правом create: з ним день модулю, без нього причина (ADR-0122)", async () => {
    const user = userEvent.setup()
    const { unmount } = renderCalendar(fakeServer())
    await user.click(await screen.findByRole("button", { name: /^Створити, / }))
    expect(onCreate).toHaveBeenCalledExactlyOnceWith({
      date: TODAY,
      time: "",
      allDay: false,
    })
    unmount()

    renderCalendar(fakeServer(), readOnly())
    const denied = await screen.findByRole("button", { name: "Створити" })
    expect(denied).toHaveAccessibleDescription("Немає права створювати")
    await user.click(denied)
    expect(onCreate).toHaveBeenCalledTimes(1)
  })

  it("403 на запит — «Немає доступу» замість календаря", async () => {
    const server = fakeServer()
    server.getList.mockImplementation((resource: string) =>
      resource === SAVED_VIEWS_RESOURCE
        ? Promise.resolve({ data: [], total: 0 })
        : Promise.reject(
            new ApiError(403, { code: "forbidden", message: "Forbidden" }),
          ),
    )
    renderCalendar(server)
    expect(await screen.findByText("Немає доступу")).toBeInTheDocument()
  })
})
