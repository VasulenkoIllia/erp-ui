import { act, render, screen } from "@testing-library/react"
import type { i18n as I18n } from "i18next"
import { Suspense } from "react"
import { describe, expect, it, vi } from "vitest"

import {
  initAppearance,
  setAppearance,
  syncLanguage,
} from "@/registry/lib/appearance"
import {
  addStrings,
  createI18n,
  LANGUAGES,
  whenI18nReady,
  type Language,
} from "@/registry/lib/i18n"
import {
  useNamespaceResources,
  useNamespaceT,
  type NamespaceResources,
} from "@/registry/lib/i18n-namespaces"
import { de as kitDe } from "@/registry/lib/i18n-de"
import { en as kitEn } from "@/registry/lib/i18n-en"
import { ru as kitRu } from "@/registry/lib/i18n-ru"
import { uk as kitUk } from "@/registry/lib/i18n-uk"
import { Spinner } from "@/registry/ui/spinner"

import { createDemoI18n, DEMO_NAMESPACE } from "@/i18n"
import demoFormatsDe from "@/i18n/de/formats-page.json"
import demoEn from "@/i18n/en.json"
import demoFormatsRu from "@/i18n/ru/formats-page.json"
import * as demoPages from "@/i18n/pages"
import demoShell from "@/i18n/uk.json"

// Рядки демо українською: шапка й частини сторінок разом (ADR-0094).
const demoUk = Object.values(demoPages).reduce<Tree>(
  (all, part) => ({ ...all, ...part }),
  demoShell,
)

type Tree = { [key: string]: string | Tree }

// Glob, а не перелік: рядки нового модуля потрапляють у перевірку самі.
const moduleFiles = import.meta.glob<{ default: Tree }>(
  "../../../../registry/modules/*/i18n/*.json",
  { eager: true },
)

/** Рядки модулів кіта за мовами: `K2-invoices` → { uk, en, ru, de }. */
const moduleStrings = new Map<string, Partial<Record<string, Tree>>>()
for (const [file, bundle] of Object.entries(moduleFiles)) {
  const [, name, lng] =
    /modules\/([^/]+)\/i18n\/([^/]+)\.json$/.exec(file) ?? []
  if (!name || !lng) continue
  moduleStrings.set(name, { ...moduleStrings.get(name), [lng]: bundle.default })
}

// Хуки перекладу модулів текстом: файл мови в теці без завантажувача в хуку показав би запасну українську.
const moduleTranslators = import.meta.glob<string>(
  "../../../../registry/modules/*/use-*-t.ts",
  { query: "?raw", import: "default", eager: true },
)

function leaves(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string"
      ? [`${prefix}${key}`]
      : leaves(value, `${prefix}${key}.`),
  )
}

const SUFFIX = /_(zero|one|two|few|many|other)$/

/**
 * Ключі без форм множини мають збігатися між мовами, а кожен ключ із множиною — мати рівно ті форми, яких
 * вимагає Intl.PluralRules мови (uk і ru: one/few/many/other, en і de: one/other). Перевіряються передані мови:
 * рядки кіта й модулів — усіма, демо — українською й англійською, крім сторінки «Мови й формати» (ADR-0110).
 */
function checkParity(
  byLanguage: { uk: Tree } & Partial<Record<Language, Tree>>,
) {
  const problems: string[] = []
  const bases = (tree: Tree) =>
    new Set(leaves(tree).map((k) => k.replace(SUFFIX, "")))
  const reference = bases(byLanguage.uk)
  for (const lng of LANGUAGES) {
    const tree = byLanguage[lng]
    if (!tree) continue
    const own = bases(tree)
    for (const k of reference)
      if (!own.has(k)) problems.push(`${lng}: немає ${k}`)
    for (const k of own)
      if (!reference.has(k)) problems.push(`${lng}: зайвий ${k}`)
    const required = new Intl.PluralRules(lng).resolvedOptions()
      .pluralCategories
    const plural = new Map<string, Set<string>>()
    for (const key of leaves(tree)) {
      const m = SUFFIX.exec(key)
      if (!m?.[1]) continue
      const base = key.replace(SUFFIX, "")
      plural.set(base, (plural.get(base) ?? new Set()).add(m[1]))
    }
    for (const [base, forms] of plural) {
      const missing = required.filter((f) => !forms.has(f))
      const extra = [...forms].filter(
        (f) => !required.includes(f as Intl.LDMLPluralRule),
      )
      if (missing.length)
        problems.push(`${lng}: ${base} без _${missing.join(", _")}`)
      if (extra.length)
        problems.push(`${lng}: ${base} із зайвими _${extra.join(", _")}`)
    }
  }
  return problems
}

// `{{- name}}` — та сама змінна без екранування.
const PLACEHOLDER = /\{\{-?\s*([^\s},]+)[^}]*\}\}/g

const placeholders = (text: string) =>
  new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1] ?? ""))

/**
 * Змінні рядка (`{{date}}`) мають бути ті самі, що в українському: інакше переклад покаже сирий `{{…}}`
 * чи загубить значення. Форма множини може обійтися без `{{count}}` («Eine Datei»).
 */
function checkPlaceholders(
  byLanguage: { uk: Tree } & Partial<Record<Language, Tree>>,
) {
  const reference = new Map<string, Set<string>>()
  for (const [key, text] of entries(byLanguage.uk)) {
    const base = key.replace(SUFFIX, "")
    reference.set(
      base,
      new Set([...(reference.get(base) ?? []), ...placeholders(text)]),
    )
  }
  const problems: string[] = []
  for (const lng of LANGUAGES) {
    const tree = byLanguage[lng]
    if (!tree || lng === "uk") continue
    for (const [key, text] of entries(tree)) {
      const base = key.replace(SUFFIX, "")
      const expected = reference.get(base)
      if (!expected) continue
      const own = placeholders(text)
      for (const name of expected)
        if (!own.has(name) && !(name === "count" && SUFFIX.test(key)))
          problems.push(`${lng}: ${key} без {{${name}}}`)
      for (const name of own)
        if (!expected.has(name))
          problems.push(`${lng}: ${key} із зайвою {{${name}}}`)
    }
  }
  return problems
}

function entries(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string"
      ? [[`${prefix}${key}`, value] as [string, string]]
      : entries(value, `${prefix}${key}.`),
  )
}

describe("паритет рядків", () => {
  it("рядки кіта: усі мови LANGUAGES", () => {
    // Повний перелік: мова кіта без рядків — помилка компіляції, а не пропуск у checkParity.
    const kit: Record<Language, Tree> = {
      uk: kitUk,
      en: kitEn,
      ru: kitRu,
      de: kitDe,
    }
    expect(checkParity(kit)).toEqual([])
    expect(checkPlaceholders(kit)).toEqual([])
  })

  it("рядки демо", () => {
    expect(checkParity({ uk: demoUk, en: demoEn })).toEqual([])
  })

  it("сторінка «Мови й формати» демо: ru, de", () => {
    expect(
      checkParity({
        uk: demoPages.ukFormatsPage,
        ru: demoFormatsRu,
        de: demoFormatsDe,
      }),
    ).toEqual([])
  })

  it.each([...moduleStrings])(
    "рядки модуля %s: усі мови LANGUAGES",
    (_name, byLanguage) => {
      expect(Object.keys(byLanguage).sort()).toEqual([...LANGUAGES].sort())
      const { uk } = byLanguage
      if (!uk) throw new Error("немає uk.json")
      expect(checkParity({ ...byLanguage, uk })).toEqual([])
      expect(checkPlaceholders({ ...byLanguage, uk })).toEqual([])
    },
  )

  it.each(Object.entries(moduleTranslators))(
    "%s підключає рядки всіх мов LANGUAGES",
    (_file, source) => {
      for (const lng of LANGUAGES)
        expect(source).toContain(`./i18n/${lng}.json`)
    },
  )

  it("перевірка бачить рядки всіх модулів", () => {
    expect(Object.keys(moduleTranslators)).toHaveLength(moduleStrings.size)
    expect([...moduleStrings.keys()]).toEqual(
      expect.arrayContaining([
        "A1-company",
        "A2-users",
        "A4-import-export",
        "A5-audit",
        "A6-dictionaries",
        "B1-contacts",
        "B2-deals",
        "B3-sales",
        "I1-tasks",
        "K2-invoices",
        "K4-payments",
        "N1-timeline",
        "N5-notifications",
      ]),
    )
  })

  it("перевірка ловить загублену й чужу змінну рядка", () => {
    expect(
      checkPlaceholders({
        uk: { due: "До {{date}}", files_one: "{{count}} файл" },
        de: { due: "Bis {{datum}}", files_one: "Eine Datei" },
      }),
    ).toEqual(["de: due без {{date}}", "de: due із зайвою {{datum}}"])
  })

  it("перевірка ловить пропущену форму множини", () => {
    expect(
      checkParity({
        uk: { files_one: "", files_few: "", files_other: "" },
        en: { files_one: "", files_other: "" },
      }),
    ).toEqual(["uk: files без _many"])
  })
})

describe("множина через i18next (SPEC §11)", () => {
  const cases: Record<Language, [number, string][]> = {
    uk: [
      [1, "1 рахунок"],
      [2, "2 рахунки"],
      [5, "5 рахунків"],
      [11, "11 рахунків"],
      [21, "21 рахунок"],
      [22, "22 рахунки"],
      [25, "25 рахунків"],
      [101, "101 рахунок"],
      [1.5, "1,5 рахунку"],
      [1234, "1 234 рахунки"],
    ],
    en: [
      [1, "1 invoice"],
      [2, "2 invoices"],
      [5, "5 invoices"],
      [11, "11 invoices"],
      [21, "21 invoices"],
      [101, "101 invoices"],
      [1234, "1,234 invoices"],
    ],
    ru: [
      [1, "1 счёт"],
      [2, "2 счёта"],
      [5, "5 счетов"],
      [11, "11 счетов"],
      [21, "21 счёт"],
      [22, "22 счёта"],
      [25, "25 счетов"],
      [101, "101 счёт"],
      [1.5, "1,5 счёта"],
      [1234, "1 234 счёта"],
    ],
    de: [
      [1, "1 Rechnung"],
      [2, "2 Rechnungen"],
      [5, "5 Rechnungen"],
      [11, "11 Rechnungen"],
      [21, "21 Rechnungen"],
      [22, "22 Rechnungen"],
      [25, "25 Rechnungen"],
      [101, "101 Rechnungen"],
      [1.5, "1,5 Rechnungen"],
      [1234, "1.234 Rechnungen"],
    ],
  }
  for (const lng of LANGUAGES) {
    it(lng, async () => {
      const i18n = createDemoI18n(lng)
      // Рядки сторінки форматів приходять із її чанком (ADR-0094).
      addStrings(i18n, DEMO_NAMESPACE, demoPages.ukFormatsPage)
      await whenI18nReady(i18n)
      for (const [count, text] of cases[lng]) {
        expect(i18n.t("formatsPage.plurals.invoices", { count })).toBe(text)
      }
    })
  }
})

describe("мова інтерфейсу", () => {
  it("за замовчуванням українська; <html lang> слідує за мовою", async () => {
    const i18n = createI18n()
    expect(i18n.language).toBe("uk")
    expect(document.documentElement.lang).toBe("uk")
    await i18n.changeLanguage("en")
    expect(document.documentElement.lang).toBe("en")
  })

  it("непідтримувана мова падає на українську", () => {
    const i18n = createI18n({ language: "pl" as Language })
    expect(i18n.t("common.close", { ns: "erp-ui" })).toBe("Закрити")
  })

  it.each([
    ["ru", kitRu],
    ["de", kitDe],
  ] as const)(
    "%s: рядки кіта своєю мовою й форма множини за числом (ADR-0110)",
    async (lng, kit) => {
      const i18n = createI18n({ language: lng })
      await whenI18nReady(i18n)
      expect(document.documentElement.lang).toBe(lng)
      expect(i18n.t("common.close", { ns: "erp-ui" })).toBe(kit.common.close)
      const forms = kit.forms as Record<string, string>
      for (const count of [1, 2, 5, 11, 21, 22, 25, 101]) {
        const category = new Intl.PluralRules(lng).select(count)
        expect(i18n.t("forms.errorSummary", { ns: "erp-ui", count })).toBe(
          forms[`errorSummary_${category}`]?.replace(
            "{{count}}",
            String(count),
          ),
        )
      }
    },
  )

  it("стандартні підписи компонентів кіта перекладаються", async () => {
    const i18n = createI18n()
    render(<Spinner />)
    expect(screen.getByRole("status", { name: "Завантаження" })).toBeVisible()
    await act(async () => {
      await i18n.changeLanguage("en")
    })
    expect(screen.getByRole("status", { name: "Loading" })).toBeVisible()
  })
})

describe("довантаження мови (ADR-0009)", () => {
  const english = { app: { hello: "Hello" } }
  const ukrainian = { app: { hello: "Привіт" } }
  // Простір імен `app` тестовий — його немає в типах рядків демо.
  const hello = (i18n: I18n) => (i18n.t as (key: string) => string)("hello")

  /** Рядки проекту англійською, що спершу не вантажаться `failures` разів (офлайн). */
  function flakyEnglish(failures: number) {
    let attempts = 0
    return vi.fn(() => {
      attempts += 1
      return attempts <= failures
        ? Promise.reject(new Error("offline"))
        : Promise.resolve(english)
    })
  }

  it("рядки інших мов не в пам'яті, доки мову не обрали", async () => {
    const load = flakyEnglish(0)
    const i18n = createI18n({
      resources: { uk: ukrainian, en: load },
      defaultNamespace: "app",
    })
    expect(load).not.toHaveBeenCalled()
    expect(i18n.hasResourceBundle("en", "erp-ui")).toBe(false)
    await i18n.changeLanguage("en")
    expect(hello(i18n)).toBe("Hello")
    expect(i18n.t("common.close", { ns: "erp-ui" })).toBe("Close")
  })

  it("збій повторюється сам, і мова приходить", async () => {
    const load = flakyEnglish(1)
    const i18n = createI18n({
      resources: { uk: ukrainian, en: load },
      defaultNamespace: "app",
    })
    await i18n.changeLanguage("en")
    expect(load).toHaveBeenCalledTimes(2)
    expect(hello(i18n)).toBe("Hello")
  })

  it("після всіх повторів — запасна українська, а наступна зміна мови вантажить знову", async () => {
    const load = flakyEnglish(3)
    const i18n = createI18n({
      resources: { uk: ukrainian, en: load },
      defaultNamespace: "app",
    })
    await i18n.changeLanguage("en")
    expect(load).toHaveBeenCalledTimes(3)
    expect(hello(i18n)).toBe("Привіт")

    await i18n.changeLanguage("en")
    expect(load).toHaveBeenCalledTimes(4)
    expect(hello(i18n)).toBe("Hello")
  })

  it("зависла мережа не тримає перший кадр довше за таймаут", async () => {
    const i18n = createI18n({
      language: "en",
      resources: {
        uk: ukrainian,
        en: () => new Promise<never>(() => undefined),
      },
      defaultNamespace: "app",
    })
    await expect(whenI18nReady(i18n, 50)).resolves.toBeUndefined()
    // Рядки ще в дорозі: рендер іде запасною українською, без призупинення useTranslation.
    expect(i18n.isInitialized).toBe(true)
    expect(i18n.language).toBe("uk")
    expect(hello(i18n)).toBe("Привіт")
  })

  it("не прийшла частина мови — уся мова запасна, і <html lang> теж", async () => {
    const i18n = createI18n({
      resources: { uk: ukrainian, en: flakyEnglish(3) },
      defaultNamespace: "app",
    })
    await i18n.changeLanguage("en")
    expect(i18n.resolvedLanguage).toBe("uk")
    expect(document.documentElement.lang).toBe("uk")
    // Рядки кіта прийшли б, але без рядків проекту мова не показується наполовину.
    expect(i18n.t("common.close", { ns: "erp-ui" })).toBe("Закрити")
  })

  it("швидке «English → Українська» лишає українську, хоч англійська прийшла пізніше", async () => {
    initAppearance()
    let release: ((bundle: typeof english) => void) | undefined
    const i18n = createI18n({
      resources: {
        uk: ukrainian,
        en: () =>
          new Promise((resolve) => {
            release = resolve
          }),
      },
      defaultNamespace: "app",
    })
    const stop = syncLanguage(i18n)
    setAppearance({ language: "en" })
    setAppearance({ language: "uk" })
    await vi.waitFor(() => {
      expect(release).toBeDefined()
    })
    release?.(english)
    await vi.waitFor(() => {
      expect(i18n.hasResourceBundle("en", "app")).toBe(true)
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(i18n.language).toBe("uk")
    expect(document.documentElement.lang).toBe("uk")
    stop()
  })
})

describe("рядки модуля у своєму просторі імен (ADR-0025)", () => {
  const NAMESPACE = "test-module"
  const moduleUk = { title: "Контакти" }
  const moduleEn = vi.fn(() => Promise.resolve({ title: "Contacts" }))
  const resources: NamespaceResources = { uk: moduleUk, en: moduleEn }

  function ModuleTitle() {
    useNamespaceResources(NAMESPACE, resources)
    const t = useNamespaceT<typeof moduleUk>(NAMESPACE)
    return <h1>{t("title")}</h1>
  }

  it("сторінка модуля відкрита українською — після «English» приходять його англійські рядки", async () => {
    const i18n = createI18n()
    render(
      <Suspense fallback={<Spinner />}>
        <ModuleTitle />
      </Suspense>,
    )
    expect(screen.getByRole("heading", { name: "Контакти" })).toBeVisible()
    expect(moduleEn).not.toHaveBeenCalled()
    await act(async () => {
      await i18n.changeLanguage("en")
    })
    expect(
      await screen.findByRole("heading", { name: "Contacts" }),
    ).toBeVisible()
    expect(moduleEn).toHaveBeenCalledTimes(1)
  })

  it("застосунок стартує англійською — сторінка модуля одразу з англійськими рядками", async () => {
    const enOnly = vi.fn(() => Promise.resolve({ title: "People" }))
    const own: NamespaceResources = { uk: { title: "Люди" }, en: enOnly }
    function Title() {
      useNamespaceResources("test-module-en", own)
      const t = useNamespaceT<{ title: string }>("test-module-en")
      return <h1>{t("title")}</h1>
    }
    const i18n = createI18n({ language: "en" })
    await whenI18nReady(i18n)
    // React у тестах повторює рендер після `use()` лише в act, який чекають.
    await act(async () => {
      render(
        <Suspense fallback={<Spinner />}>
          <Title />
        </Suspense>,
      )
      await Promise.resolve()
    })
    expect(await screen.findByRole("heading", { name: "People" })).toBeVisible()
  })

  it.each([
    ["ru", "Люди (ru)"],
    ["de", "Personen"],
  ] as const)(
    "застосунок стартує мовою %s — сторінка модуля одразу з її рядками",
    async (language, title) => {
      const namespace = `test-module-${language}`
      const own: NamespaceResources = {
        uk: { title: "Люди" },
        [language]: () => Promise.resolve({ title }),
      }
      function Title() {
        useNamespaceResources(namespace, own)
        const t = useNamespaceT<{ title: string }>(namespace)
        return <h1>{t("title")}</h1>
      }
      const i18n = createI18n({ language })
      await whenI18nReady(i18n)
      await act(async () => {
        render(
          <Suspense fallback={<Spinner />}>
            <Title />
          </Suspense>,
        )
        await Promise.resolve()
      })
      expect(await screen.findByRole("heading", { name: title })).toBeVisible()
    },
  )
})
