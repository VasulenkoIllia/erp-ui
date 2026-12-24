import { QueryClient } from "@tanstack/react-query"
import { renderHook, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import i18next from "i18next"
import { afterEach, describe, expect, it, vi } from "vitest"

import { UserMenu } from "@/registry/erp/user-menu"
import {
  getAppearance,
  initAppearance,
  setAppearance,
  syncLanguage,
} from "@/registry/lib/appearance"
import {
  createI18n,
  LANGUAGES,
  projectLanguagesOf,
  projectLanguage,
  useProjectLanguages,
  whenI18nReady,
} from "@/registry/lib/i18n"
import { ME_QUERY_KEY, type ErpAuthProvider } from "@/registry/lib/auth"
import type { CompanyProfile } from "@/registry/lib/company"
import { usePrintLanguage } from "@/registry/lib/print"
import { CoreAdminContext, type DataProvider } from "@/registry/lib/ra-core"
import { createRaI18nProvider } from "@/registry/lib/ra-i18n"
import { CompanyLocaleForm } from "@/registry/modules/A1-company/components/company-locale-form"
import {
  CompanyModuleContext,
  companyPaths,
} from "@/registry/modules/A1-company/module-context"

/**
 * Мови проекту (ADR-0110, доповнення): `createI18n({ languages })` — одне джерело для перемикачів; збережена мова
 * поза переліком показується українською, а вибір людини лишається.
 */

const USER = { name: "Олена Коваль" }

afterEach(() => {
  setAppearance({ language: "uk", theme: "system" })
})

/** Підменю «Мова» з клавіатури: у jsdom його позиціонер ще має pointer-events: none. */
async function openLanguages() {
  const user = userEvent.setup()
  await user.click(
    screen.getByRole("button", { name: /Меню користувача: Олена Коваль/ }),
  )
  const menu = await screen.findByRole("menu")
  within(menu).getByRole("menuitem", { name: /Мова/ }).focus()
  await user.keyboard("{ArrowRight}")
  await screen.findByRole("menuitemradio", { name: "Українська" })
  return screen
    .getAllByRole("menuitemradio")
    .filter((item) => item.hasAttribute("lang"))
}

describe("createI18n({ languages })", () => {
  it("без опції — усі мови кіта", () => {
    expect(projectLanguagesOf(createI18n())).toEqual(LANGUAGES)
  })

  it("порядок кіта й українська завжди, навіть без неї в переліку", () => {
    expect(projectLanguagesOf(createI18n({ languages: ["de", "en"] }))).toEqual(
      ["uk", "en", "de"],
    )
  })

  it("свій екземпляр проекту: мови за першою частиною коду, українська завжди", () => {
    const own = i18next.createInstance()
    void own.init({ supportedLngs: ["en-GB", "de"], initAsync: false })
    expect(projectLanguagesOf(own)).toEqual(["uk", "en", "de"])
  })

  it("початкова мова поза переліком — українська, її рядки не вантажаться", async () => {
    // Попередній екземпляр лишив би `lang="uk"`: перевірка має бачити, що його виставив саме цей.
    document.documentElement.lang = "ru"
    const i18n = createI18n({ language: "ru", languages: ["en"] })
    await whenI18nReady(i18n)
    expect(i18n.language).toBe("uk")
    expect(document.documentElement.lang).toBe("uk")
    expect(i18n.hasResourceBundle("ru", "erp-ui")).toBe(false)
  })

  it("мова поза переліком — українська; мова з переліку — своя", async () => {
    const i18n = createI18n({ languages: ["en"] })
    await i18n.changeLanguage("de")
    expect(i18n.language).toBe("uk")
    expect(i18n.hasResourceBundle("de", "erp-ui")).toBe(false)
    await i18n.changeLanguage("en")
    expect(i18n.t("common.close", { ns: "erp-ui" })).toBe("Close")
  })

  it("projectLanguage: обрана з переліку — вона, інакше українська", () => {
    expect(projectLanguage("en", ["uk", "en"])).toBe("en")
    expect(projectLanguage("ru", ["uk", "en"])).toBe("uk")
  })

  it("useProjectLanguages — перелік екземпляра, той самий масив між рендерами", () => {
    createI18n({ languages: ["en"] })
    const { result, rerender } = renderHook(() => useProjectLanguages())
    const first = result.current
    rerender()
    expect(result.current).toEqual(["uk", "en"])
    expect(result.current).toBe(first)
  })

  it("ra-core бачить лише мови проекту", () => {
    const provider = createRaI18nProvider(createI18n({ languages: ["de"] }))
    expect(provider.getLocales?.()).toEqual([
      { locale: "uk", name: "Українська" },
      { locale: "de", name: "Deutsch" },
    ])
  })
})

describe("збережена мова поза переліком проекту", () => {
  it("syncLanguage показує українську, вибір у вподобаннях лишається", async () => {
    setAppearance({ language: "ru" })
    initAppearance()
    const i18n = createI18n({
      language: getAppearance().language,
      languages: ["en"],
    })
    const stop = syncLanguage(i18n)
    try {
      await whenI18nReady(i18n)
      expect(i18n.language).toBe("uk")
      expect(getAppearance().language).toBe("ru")
      expect(localStorage.getItem("erp-ui:appearance")).toContain('"ru"')
      // Інша зміна вигляду не просить у i18next мову поза переліком знову: зайвий `changeLanguage` перемальовував би
      // увесь застосунок на кожну зміну теми.
      const changeLanguage = vi.spyOn(i18n, "changeLanguage")
      setAppearance({ theme: "dark" })
      expect(changeLanguage).not.toHaveBeenCalled()

      setAppearance({ language: "en" })
      // Перший запуск файлу вантажить англійський чанк кіта: на повільному раннері довше за типову секунду.
      await vi.waitFor(
        () => {
          expect(i18n.language).toBe("en")
        },
        { timeout: 5000 },
      )
    } finally {
      stop()
    }
  })

  it("аркуш друку мовою поза переліком — українською, без скелета очікування", () => {
    createI18n({ languages: ["en"] })
    const { result } = renderHook(() => usePrintLanguage("de"))
    expect(result.current.language).toBe("uk")
    expect(result.current.locale).toBe("uk-UA")
    expect(result.current.isLoading).toBe(false)
  })
})

describe("UserMenu з мовами проекту", () => {
  it("підменю «Мова» — лише мови проекту, кожна з атрибутом lang", async () => {
    createI18n({ languages: ["en"] })
    render(<UserMenu user={USER} />)
    const items = await openLanguages()
    expect(items.map((item) => item.textContent)).toEqual([
      "Українська",
      "English",
    ])
    expect(items.map((item) => item.getAttribute("lang"))).toEqual(["uk", "en"])
  })

  it("збережена мова поза переліком: позначено українську; клік по ній — новий вибір людини", async () => {
    setAppearance({ language: "de" })
    createI18n({ languages: ["en"] })
    const onLanguageChange = vi.fn()
    render(<UserMenu user={USER} onLanguageChange={onLanguageChange} />)
    expect(
      screen.getByRole("button", { name: /Меню користувача/ }),
    ).toBeInTheDocument()
    const items = await openLanguages()
    expect(items[0]).toHaveAttribute("aria-checked", "true")
    expect(items[1]).toHaveAttribute("aria-checked", "false")
    const user = userEvent.setup()
    await vi.waitFor(() => {
      expect(items[0]).toHaveFocus()
    })
    expect(getAppearance().language).toBe("de")
    await user.keyboard("{Enter}")
    expect(onLanguageChange).toHaveBeenCalledExactlyOnceWith("uk")
    expect(getAppearance().language).toBe("uk")
  })

  it("одна мова проекту — пункту «Мова» немає", async () => {
    createI18n({ languages: [] })
    const user = userEvent.setup()
    render(<UserMenu user={USER} />)
    await user.click(
      screen.getByRole("button", { name: /Меню користувача: Олена Коваль/ }),
    )
    const menu = await screen.findByRole("menu")
    expect(within(menu).queryByRole("menuitem", { name: /Мова/ })).toBeNull()
    expect(
      within(menu).getByRole("menuitemradio", { name: "Темна" }),
    ).toBeInTheDocument()
  })
})

describe("A1: мова документів компанії", () => {
  /** Форма «Локалізація» з правом змінювати компанію; мова документів компанії — `language`. */
  function renderLocaleForm(language: string) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    queryClient.setQueryData(ME_QUERY_KEY, {
      id: "u1",
      name: "Олена Коваль",
      email: "olena@example.com",
      roles: [],
      permissions: ["company:update"],
      companies: [],
      companyId: null,
      factors: [],
    })
    const profile = {
      id: "c1",
      name: "Зоряна",
      baseCurrency: "UAH",
      language,
      timezone: "Europe/Kyiv",
      fiscalYearStartMonth: 1,
    } as CompanyProfile
    render(
      <CoreAdminContext
        authProvider={{} as ErpAuthProvider}
        dataProvider={{} as DataProvider}
        queryClient={queryClient}
      >
        <CompanyModuleContext.Provider
          value={{
            extension: {},
            paths: companyPaths("/m/A1"),
            preload: () => undefined,
            afterSetup: "/",
          }}
        >
          <CompanyLocaleForm profile={profile} />
        </CompanyModuleContext.Provider>
      </CoreAdminContext>,
    )
  }

  async function documentLanguages() {
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole("combobox", { name: "Мова документів" }),
    )
    await screen.findByRole("option", { name: "Українська" })
    return screen.getAllByRole("option").map((option) => option.textContent)
  }

  it("мови проекту без дубля мови компанії", async () => {
    createI18n({ languages: ["en"] })
    renderLocaleForm("uk")
    expect(await documentLanguages()).toEqual(["Українська", "English"])
  })

  it("мова компанії поза переліком лишається в списку, а не зникає мовчки", async () => {
    createI18n({ languages: ["en"] })
    renderLocaleForm("de")
    expect(
      screen.getByRole("combobox", { name: "Мова документів" }),
    ).toHaveTextContent("Deutsch")
    expect(await documentLanguages()).toEqual([
      "Українська",
      "English",
      "Deutsch",
    ])
  })
})
