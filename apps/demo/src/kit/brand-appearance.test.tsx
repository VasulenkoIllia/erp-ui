import { onlineManager, QueryClient } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import type * as React from "react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { useBrandAppearance } from "@/registry/erp/auth-layout"
import { useCompanyProfile } from "@/registry/hooks/use-company-profile"
import { useMe } from "@/registry/hooks/use-me"
import { ApiError } from "@/registry/lib/api"
import {
  BRAND_PALETTE_STORAGE_KEY,
  initAppearance,
  setBrandAppearance,
  subscribeAppearance,
  type Palette,
} from "@/registry/lib/appearance"
import type { ErpAuthProvider, Me } from "@/registry/lib/auth"
import { setCompanyId } from "@/registry/lib/company-scope"
import { CoreAdminContext } from "@/registry/lib/ra-core"

/** Палітра компанії й бренду на старті (ADR-0123): від першого кадру без типової палітри між відповідями сервера. */

const shown = () => document.documentElement.dataset.palette
const remembered = () => localStorage.getItem(BRAND_PALETTE_STORAGE_KEY)

/** Відповідь, яку тест дає сам, щоб перевірити будь-який порядок. */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}

const ME = { id: "u-olena", companies: [], companyId: null } as unknown as Me
type CompanyAnswer = { palette?: Palette | null }

/** Палітри на екрані по черзі: проміжна типова і є блиманням. */
let seen: (string | undefined)[] = []
let unsubscribe: () => void = () => undefined

/** Відкрити застосунок: браузер пам'ятає `last`, відповіді сервера ще в дорозі. */
function open(last: Palette | null, useRoot: () => void) {
  if (last) localStorage.setItem(BRAND_PALETTE_STORAGE_KEY, last)
  initAppearance()
  seen = [shown()]
  unsubscribe = subscribeAppearance(() => {
    if (seen.at(-1) !== shown()) seen.push(shown())
  })
  const me = deferred<Me>()
  const methods = deferred<{ branding?: { name: string; palette?: Palette } }>()
  const companies: ReturnType<typeof deferred<CompanyAnswer>>[] = []
  const authProvider = {
    getMe: () => me.promise,
    getMethods: () => methods.promise,
    company: {
      get: () => {
        const answer = deferred<CompanyAnswer>()
        companies.push(answer)
        return answer.promise
      },
    },
  } as unknown as ErpAuthProvider
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const hook = renderHook(
    () => {
      useRoot()
    },
    {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <CoreAdminContext queryClient={queryClient} authProvider={authProvider}>
          {children}
        </CoreAdminContext>
      ),
    },
  )
  return {
    ...hook,
    signedIn: () => answered(() => me.resolve(ME)),
    guest: () =>
      answered(() =>
        me.reject(new ApiError(401, { code: "unauthenticated", message: "" })),
      ),
    brand: (palette?: Palette) =>
      answered(() =>
        methods.resolve(palette ? { branding: { name: "Б", palette } } : {}),
      ),
    brandFailed: () => answered(() => methods.reject(new Error("503"))),
    company: async (answer: CompanyAnswer | Error) => {
      await waitFor(() => {
        expect(companies.length).toBeGreaterThan(0)
      })
      const last = companies.at(-1)
      await answered(() =>
        answer instanceof Error ? last?.reject(answer) : last?.resolve(answer),
      )
    },
  }
}

/** Відповідь прийшла, а черга рендерів злита. */
const answered = (answer: () => void) =>
  act(async () => {
    answer()
    await new Promise((resolve) => setTimeout(resolve, 10))
  })

/** Корінь за посібником: палітра компанії того, хто увійшов. */
function useGuideRoot() {
  const me = useMe().data
  useBrandAppearance(useCompanyProfile(Boolean(me)).data?.palette)
}

beforeEach(() => {
  localStorage.clear()
  setCompanyId("zoriana")
  setBrandAppearance(null)
})
afterEach(() => {
  unsubscribe()
  onlineManager.setOnline(true)
})

describe("useBrandAppearance на старті", () => {
  it("палітра компанії, яку браузер пам'ятає, не змінюється, хоч би в якому порядку прийшли відповіді", async () => {
    const app = open("teal", useGuideRoot)
    await app.brand("indigo")
    await app.signedIn()
    await app.company({ palette: "teal" })
    expect(seen).toEqual(["teal"])
    expect(remembered()).toBe("teal")
  })

  it("палітру компанії змінили — одразу нова, без типової між ними", async () => {
    const app = open("teal", useGuideRoot)
    await app.signedIn()
    await app.brand()
    await app.company({ palette: "terracotta" })
    expect(seen).toEqual(["teal", "terracotta"])
    expect(remembered()).toBe("terracotta")
  })

  it.each([
    ["null", { palette: null }],
    ["без поля", {}],
  ])(
    "у компанії палітри вже немає (%s) — діє бренд, запам'ятоване оновлено",
    async (_name, answer) => {
      const app = open("teal", useGuideRoot)
      await app.brand("indigo")
      await app.signedIn()
      await app.company(answer)
      expect(seen).toEqual(["teal", "indigo"])
      expect(remembered()).toBe("indigo")
    },
  )

  it("ні компанія, ні бренд палітри не мають — типова, запам'ятоване забуто", async () => {
    const app = open("teal", useGuideRoot)
    await app.brand()
    await app.signedIn()
    await app.company({ palette: null })
    expect(seen).toEqual(["teal", "sapphire"])
    expect(remembered()).toBeNull()
  })

  it("гість бачить палітру бренду, а не компанії, з якої вийшли", async () => {
    const app = open("teal", useGuideRoot)
    await app.brand("indigo")
    expect(seen).toEqual(["teal"])
    await app.guest()
    expect(seen).toEqual(["teal", "indigo"])
  })

  it("профіль компанії не завантажився — діє бренд, як і раніше", async () => {
    const app = open("teal", useGuideRoot)
    await app.brand("indigo")
    await app.signedIn()
    await app.company(new Error("503"))
    expect(shown()).toBe("indigo")
  })

  it("збій профілю компанії чи бренду запам'ятованої палітри не стирає", async () => {
    const app = open("teal", useGuideRoot)
    await app.brand()
    await app.signedIn()
    await app.company(new Error("503"))
    expect(seen).toEqual(["teal"])
    expect(remembered()).toBe("teal")
  })

  it("бренд не завантажився, а в компанії палітри немає — лишається, що було", async () => {
    const app = open("teal", useGuideRoot)
    await app.brandFailed()
    await app.guest()
    expect(seen).toEqual(["teal"])
    expect(remembered()).toBe("teal")
  })
})

describe("useBrandAppearance: інші корені", () => {
  it("перемкнули компанію — попередня палітра лишається до відповіді нової", async () => {
    const app = open(null, useGuideRoot)
    await app.brand()
    await app.signedIn()
    await app.company({ palette: "teal" })
    await answered(() => setCompanyId("kovalenko"))
    expect(seen).toEqual(["sapphire", "teal"])
    await app.company({ palette: "terracotta" })
    expect(seen).toEqual(["sapphire", "teal", "terracotta"])
  })

  it("перемкнули компанію без мережі — запит на паузі, палітра лишається", async () => {
    const app = open(null, useGuideRoot)
    await app.brand("indigo")
    await app.signedIn()
    await app.company({ palette: "teal" })
    onlineManager.setOnline(false)
    await answered(() => setCompanyId("kovalenko"))
    expect(shown()).toBe("teal")
    expect(remembered()).toBe("teal")
  })

  it("без палітри компанії в аргументі — бренд і після входу", async () => {
    const app = open(null, () => {
      useMe()
      useBrandAppearance()
    })
    await app.signedIn()
    await app.brand("indigo")
    expect(seen).toEqual(["sapphire", "indigo"])
  })

  it("проект, що профілю не запитує, — бренд, щойно прийшла відповідь", async () => {
    const app = open(null, () => useBrandAppearance())
    await app.brand("indigo")
    expect(seen).toEqual(["sapphire", "indigo"])
  })
})
