import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { createApiClient } from "@/registry/lib/api"
import {
  getAppearance,
  getChosenAppearance,
  getChosenKept,
  initAppearance,
  resetAppearance,
  setAppearance,
  setBrandAppearance,
} from "@/registry/lib/appearance"
import type { MockCompanyProfile } from "@/registry/lib/mock-company"
import { createPlatformHandlers, type MockUser } from "@/registry/lib/mocks"
import { syncPreferences } from "@/registry/lib/preferences"

/** Вподобання на сервері (PF11, ADR-0123): на сервер іде лише те, що людина обрала сама. */

const BASE = "http://erp.test/api/v1"
const PREFERENCES = `${BASE}/me/preferences`
const DEBOUNCE_MS = 5
/** Запис сервера, що ще не знає `chosen`: завжди всі п'ять значень. */
const FIVE = {
  palette: "teal",
  theme: "dark",
  density: "comfortable",
  sidebar: "light",
  language: "uk",
}

type Body = Record<string, unknown>

const server = setupServer()
const client = createApiClient({ baseUrl: BASE })

/** Тіла `PUT /me/preferences`, які сервер отримав, по черзі. */
let sent: Body[] = []
let stop: (() => void) | undefined

const failed = (status: number) =>
  HttpResponse.json({ code: "server" }, { status })

/** Сервер, що зберігає `chosen`: віддає його завжди, і порожнім. `down` — статус, яким відповідає замість даних. */
function serveChosen(stored: Body = { chosen: [] }) {
  const state = { current: stored, down: 0 }
  server.use(
    http.get(PREFERENCES, () =>
      state.down ? failed(state.down) : HttpResponse.json(state.current),
    ),
    http.put(PREFERENCES, async ({ request }) => {
      if (state.down) return failed(state.down)
      state.current = (await request.json()) as Body
      sent.push(state.current)
      return HttpResponse.json(state.current)
    }),
  )
  return state
}

/** Наявний сервер: п'ять полів, кожне обов'язкове, зайвого не приймає. */
function serveFive(stored: Body = {}, getStatus = 200) {
  let current = stored
  server.use(
    http.get(PREFERENCES, () =>
      getStatus === 200 ? HttpResponse.json(current) : failed(getStatus),
    ),
    http.put(PREFERENCES, async ({ request }) => {
      const body = (await request.json()) as Body
      sent.push(body)
      const fields = Object.keys(body).sort()
      if (fields.join() !== Object.keys(FIVE).sort().join()) return failed(422)
      current = body
      return HttpResponse.json(current)
    }),
  )
}

/** Запиту немає: пауза минула, а сервер нічого не отримав. */
const settle = () =>
  new Promise((resolve) => setTimeout(resolve, DEBOUNCE_MS * 10))

const confirmed = () => {
  const raw = localStorage.getItem("erp-ui:preferences-confirmed")
  return raw ? (JSON.parse(raw) as Body) : null
}

/** Сервер зберіг вибір і підтвердив його браузеру. */
const savedOnServer = (chosen: Body) =>
  vi.waitFor(() => {
    expect(sent.at(-1)).toMatchObject(chosen)
    expect(confirmed()).toEqual(chosen)
  })

/** Вхід: вподобання з сервера, далі — палітра компанії, як у корені застосунку. */
async function signIn(companyPalette?: "teal" | "terracotta" | "indigo") {
  stop?.()
  stop = await syncPreferences(client, { debounceMs: DEBOUNCE_MS })
  setBrandAppearance(companyPalette ? { palette: companyPalette } : null)
}

/** Чистий браузер: інший пристрій або нове відкриття без кешу. */
function newBrowser(stored: Record<string, string> = {}) {
  stop?.()
  stop = undefined
  localStorage.clear()
  setBrandAppearance(null)
  for (const [key, value] of Object.entries(stored))
    localStorage.setItem(key, value)
  initAppearance()
}

/** Сховище браузера, щоб повернутися до нього після «іншого пристрою». */
const browserState = () =>
  Object.fromEntries(
    Object.keys(localStorage).map((key) => [
      key,
      localStorage.getItem(key) ?? "",
    ]),
  )

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" })
})
beforeEach(() => {
  newBrowser()
  sent = []
})
afterEach(() => {
  stop?.()
  stop = undefined
  server.resetHandlers()
})
afterAll(() => {
  server.close()
})

describe("палітра компанії — не вибір людини", () => {
  it.each([
    ["сервер із chosen", serveChosen],
    ["наявний сервер", serveFive],
  ])(
    "палітра компанії прийшла після входу — запиту немає: %s",
    async (_name, serve) => {
      serve()
      await signIn("teal")
      await settle()
      expect(sent).toEqual([])
    },
  )

  it("людина змінила тему — далі вона йде за палітрою компанії", async () => {
    serveChosen()
    await signIn("teal")
    setAppearance({ theme: "dark" })
    await savedOnServer({ theme: "dark" })
    expect(sent).toEqual([{ ...FIVE, chosen: ["theme"] }])

    // Інший пристрій; адміністратор тим часом обрав для компанії іншу палітру.
    newBrowser()
    await signIn("terracotta")
    expect(getAppearance()).toMatchObject({
      theme: "dark",
      palette: "terracotta",
    })
    expect(getChosenAppearance()).toEqual({ theme: "dark" })
  })

  it("свою палітру людина бачить і після зміни палітри компанії", async () => {
    serveChosen()
    await signIn("teal")
    setAppearance({ palette: "graphite" })
    await savedOnServer({ palette: "graphite" })
    newBrowser()
    await signIn("terracotta")
    expect(getAppearance().palette).toBe("graphite")
  })
})

describe("«Як у компанії»", () => {
  /** На комп'ютері обрано графіт, на телефоні — «Як у компанії»; повертає сховище комп'ютера. */
  async function resetOnPhone() {
    const state = serveChosen()
    await signIn("teal")
    setAppearance({ palette: "graphite", theme: "dark" })
    await savedOnServer({ palette: "graphite", theme: "dark" })
    const desktop = browserState()

    newBrowser()
    await signIn("teal")
    resetAppearance("palette")
    await savedOnServer({ theme: "dark" })
    expect(sent.at(-1)).toMatchObject({ chosen: ["theme"] })
    return { state, desktop }
  }

  it("доходить до сервера й до браузера, який пам'ятає стару палітру", async () => {
    const { desktop } = await resetOnPhone()
    newBrowser(desktop)
    expect(getAppearance().palette).toBe("graphite")
    await signIn("teal")
    expect(getAppearance()).toMatchObject({ palette: "teal", theme: "dark" })
    setAppearance({ density: "compact" })
    await savedOnServer({ theme: "dark", density: "compact" })
  })

  it("сервер лежав на вході — перед збереженням питаємо його ще раз, стара палітра не повертається", async () => {
    const { state, desktop } = await resetOnPhone()
    newBrowser(desktop)
    state.down = 503
    await signIn("teal")
    expect(getAppearance().palette).toBe("graphite")
    state.down = 0
    setAppearance({ density: "compact" })
    await savedOnServer({ theme: "dark", density: "compact" })
    expect(getAppearance().palette).toBe("teal")
  })
})

describe("вибір у браузері, якого сервер не знає", () => {
  it("мова, обрана на сторінці входу, лишається й одразу йде на сервер", async () => {
    serveChosen({ theme: "dark", chosen: ["theme"] })
    setAppearance({ language: "en" })
    await signIn("teal")
    expect(getAppearance()).toMatchObject({ language: "en", theme: "dark" })
    await savedOnServer({ theme: "dark", language: "en" })
  })

  it("обране, поки сервер відповідав, сильніше за його відповідь", async () => {
    serveChosen({ theme: "dark", chosen: ["theme"] })
    const signingIn = signIn("teal")
    setAppearance({ theme: "light" })
    await signingIn
    expect(getAppearance().theme).toBe("light")
    await savedOnServer({ theme: "light" })
  })

  it("на спільному комп'ютері наступна людина не отримує вибору попередньої", async () => {
    serveChosen()
    setAppearance({ language: "en" })
    await signIn("teal")
    setAppearance({ palette: "graphite", theme: "dark" })
    await savedOnServer({ palette: "graphite", theme: "dark", language: "en" })

    serveChosen()
    await signIn("teal")
    expect(getChosenAppearance()).toEqual({})
    expect(getAppearance().palette).toBe("teal")
  })

  it("запізніла відповідь про попередню людину вибору наступної не змінює", async () => {
    let answer: () => void = () => undefined
    server.use(
      http.get(PREFERENCES, async () => {
        await new Promise<void>((resolve) => {
          answer = resolve
        })
        return HttpResponse.json({ palette: "graphite", chosen: ["palette"] })
      }),
    )
    const previous = syncPreferences(client, { debounceMs: DEBOUNCE_MS })
    await settle()
    const answerPrevious = answer
    serveChosen({ theme: "dark", chosen: ["theme"] })
    await signIn("teal")
    answerPrevious()
    const stopPrevious = await previous
    stopPrevious()
    await settle()
    expect(getChosenAppearance()).toEqual({ theme: "dark" })
    expect(sent).toEqual([])
  })

  it.each([
    ["сервер відповів одразу", 0],
    ["сервер спершу лежав", 503],
  ])(
    "копія запису, зробленого до chosen, не повертає палітру компанії як особисту: %s",
    async (_name, down) => {
      newBrowser({ "erp-ui:appearance": JSON.stringify(FIVE) })
      const { palette, ...rest } = FIVE
      const state = serveChosen({ ...FIVE, chosen: Object.keys(rest) })
      state.down = down
      await signIn("terracotta")
      state.down = 0
      setAppearance({ density: "compact" })
      await savedOnServer({ ...rest, density: "compact" })
      expect(palette).toBe("teal")
      expect(getAppearance().palette).toBe("terracotta")
    },
  )
})

describe("відповідь сервера", () => {
  it("chosen: null — сервер його не знає, вподобання діють, зайвого не отримує", async () => {
    serveFive({ ...FIVE, chosen: null })
    await signIn("terracotta")
    expect(getAppearance()).toMatchObject({ palette: "teal", theme: "dark" })
    setAppearance({ theme: "light" })
    await savedOnServer({ ...FIVE, theme: "light" })
    expect(sent).toEqual([{ ...FIVE, theme: "light" }])
  })

  it("незнайома назва в chosen решти не псує", async () => {
    serveChosen({ theme: "dark", chosen: ["theme", "font"] })
    await signIn("teal")
    expect(getChosenAppearance()).toEqual({ theme: "dark" })
  })

  it("сервер не зберіг chosen — вибір у браузері лишається", async () => {
    server.use(
      http.get(PREFERENCES, () => HttpResponse.json({ chosen: [] })),
      http.put(PREFERENCES, async ({ request }) => {
        const body = (await request.json()) as Body
        sent.push(body)
        return HttpResponse.json({ ...body, chosen: [] })
      }),
    )
    await signIn("teal")
    setAppearance({ theme: "dark" })
    await vi.waitFor(() => {
      expect(sent).toHaveLength(1)
    })
    await settle()
    await signIn("teal")
    expect(getAppearance().theme).toBe("dark")
  })

  it("повільний старіший запит не перезаписує новішого", async () => {
    const release: (() => void)[] = []
    const stored: unknown[] = []
    server.use(
      http.get(PREFERENCES, () => HttpResponse.json({ chosen: [] })),
      http.put(PREFERENCES, async ({ request }) => {
        const body = (await request.json()) as Body
        sent.push(body)
        if (sent.length === 1)
          await new Promise<void>((resolve) => release.push(resolve))
        stored.push(body.chosen)
        return HttpResponse.json(body)
      }),
    )
    await signIn("teal")
    setAppearance({ theme: "dark" })
    await vi.waitFor(() => {
      expect(release).toHaveLength(1)
    })
    setAppearance({ palette: "graphite" })
    await settle()
    release[0]?.()
    await savedOnServer({ theme: "dark", palette: "graphite" })
    expect(stored).toEqual([["theme"], ["palette", "theme"]])
  })
})

describe("чи запам'ятає сервер, що свого вибору більше немає (ADR-0124)", () => {
  it("так — сервер із chosen, ні — наявний сервер", async () => {
    serveChosen()
    await signIn()
    expect(getChosenKept()).toBe(true)

    server.resetHandlers()
    serveFive(FIVE)
    await signIn()
    expect(getChosenKept()).toBe(false)
  })

  it("сервер лежав на вході — відомо з першою відповіддю", async () => {
    serveFive()
    await signIn()
    server.resetHandlers()
    const state = serveChosen()
    state.down = 503
    await signIn()
    expect(getChosenKept()).toBe(false)

    state.down = 0
    setAppearance({ theme: "dark" })
    await vi.waitFor(() => {
      expect(getChosenKept()).toBe(true)
    })
  })
})

describe("наявний сервер, що чекає всі п'ять полів", () => {
  it("отримує той самий запит, що й раніше", async () => {
    serveFive({ ...FIVE, palette: "graphite" })
    await signIn("teal")
    expect(getAppearance()).toMatchObject({ palette: "graphite" })
    setAppearance({ density: "compact" })
    const next = { ...FIVE, palette: "graphite", density: "compact" }
    await savedOnServer(next)
    expect(sent).toEqual([next])
  })

  it("вподобань ще немає, і GET дає 404 — запит той самий", async () => {
    serveFive({}, 404)
    await signIn("teal")
    setAppearance({ theme: "dark" })
    await vi.waitFor(() => {
      expect(sent).toEqual([FIVE])
    })
  })

  it.each([
    ["одразу", 0],
    ["після збою на вході", 1],
  ])(
    "вподобань ще немає, і GET дає порожню 204 %s — запит той самий",
    async (_name, failures) => {
      serveFive()
      let left = failures
      server.use(
        http.get(PREFERENCES, () =>
          left-- > 0 ? failed(503) : new HttpResponse(null, { status: 204 }),
        ),
      )
      await signIn("teal")
      setAppearance({ theme: "dark" })
      await vi.waitFor(() => {
        expect(sent).toEqual([FIVE])
      })
    },
  )

  it("мова зі сторінки входу, як і раніше, іде з першою зміною", async () => {
    serveFive()
    setAppearance({ language: "en" })
    await signIn("teal")
    await settle()
    expect(sent).toEqual([])
  })
})

describe("мок-сервер", () => {
  const USER: MockUser = {
    id: "u-olena",
    name: "Олена Коваль",
    email: "olena@zoriana.example",
    password: "demo",
    totpCode: "123456",
    roles: ["accountant"],
    permissions: ["invoices:*"],
    companies: [
      { id: "zoriana", name: "ТОВ «Зоряна логістика»" },
      { id: "kovalenko", name: "ФОП Коваленко" },
    ],
    companyId: "zoriana",
    factors: [],
  }
  const serveMock = (
    profile: MockCompanyProfile,
    brandPalette?: "teal" | "indigo",
    otherCompany: MockCompanyProfile = { palette: "terracotta" },
  ) => {
    localStorage.setItem(
      "erp-ui:mock-session",
      JSON.stringify({ userId: USER.id, stage: "authenticated" }),
    )
    server.use(
      ...createPlatformHandlers({
        users: [USER],
        baseUrl: BASE,
        companyProfiles: { zoriana: profile, kovalenko: otherCompany },
        branding: brandPalette && { name: "Бренд", palette: brandPalette },
      }),
    )
  }
  const stored = async () =>
    (await (await fetch(PREFERENCES)).json()) as { chosen: string[] }
  const save = (body: Body) =>
    fetch(PREFERENCES, { method: "PUT", body: JSON.stringify(body) })
  const WITHOUT_PALETTE = ["theme", "density", "sidebar", "language"]

  it("нова людина нічого не обирала", async () => {
    serveMock({ palette: "teal" })
    expect(await stored()).toEqual({ chosen: [] })
  })

  it("віддає лише обрані значення", async () => {
    serveMock({ palette: "teal" })
    await save({ ...FIVE, chosen: ["theme"] })
    expect(await stored()).toEqual({ theme: "dark", chosen: ["theme"] })
  })

  it("палітра збіглася з іншою компанією людини — теж не її вибір", async () => {
    serveMock({ palette: "indigo" }, undefined, { palette: "teal" })
    await save(FIVE)
    expect((await stored()).chosen).toEqual(WITHOUT_PALETTE)
  })

  it.each([
    ["палітрою компанії", { palette: "teal" }, "indigo", "teal"],
    ["палітрою бренду", {}, "indigo", "indigo"],
    ["типовою", { palette: null }, undefined, "sapphire"],
  ] as const)(
    "запис без chosen: палітра збіглася з %s — людина її не обирала",
    async (_name, profile, brand, palette) => {
      serveMock(profile, brand)
      await save({ ...FIVE, palette })
      expect((await stored()).chosen).toEqual(WITHOUT_PALETTE)
      await save({ ...FIVE, palette: "graphite" })
      expect((await stored()).chosen).toEqual(["palette", ...WITHOUT_PALETTE])
    },
  )

  it("запис, збережений до chosen, обробляє раз: зміна палітри компанії його не повертає", async () => {
    serveMock({ palette: "teal" })
    localStorage.setItem(
      "erp-ui:mock-preferences:u-olena",
      JSON.stringify(FIVE),
    )
    expect((await stored()).chosen).toEqual(WITHOUT_PALETTE)
    serveMock({ palette: "indigo" })
    expect((await stored()).chosen).toEqual(WITHOUT_PALETTE)
  })
})
