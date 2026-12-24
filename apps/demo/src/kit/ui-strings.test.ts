import { describe, expect, it } from "vitest"

import { LANGUAGES } from "@/registry/lib/i18n"
import { de as kitDe } from "@/registry/lib/i18n-de"
import { en as kitEn } from "@/registry/lib/i18n-en"
import { ru as kitRu } from "@/registry/lib/i18n-ru"
import { uk as kitUk } from "@/registry/lib/i18n-uk"

import demoFormatsDe from "@/i18n/de/formats-page.json"
import demoEn from "@/i18n/en.json"
import demoFormatsRu from "@/i18n/ru/formats-page.json"
import * as demoPages from "@/i18n/pages"
import demoShell from "@/i18n/uk.json"

// Рядки демо українською: шапка й частини сторінок разом (ADR-0094).
const demoUk = Object.values(demoPages).reduce<object>(
  (all, part) => ({ ...all, ...part }),
  demoShell,
)

// Glob, а не перелік: рядки нового модуля потрапляють у перевірку самі.
const moduleBundles = import.meta.glob<{ default: unknown }>(
  "../../../../registry/modules/*/i18n/*.json",
  { eager: true },
)

const bundles: [string, unknown][] = [
  ["кіт, uk", kitUk],
  ["кіт, en", kitEn],
  ["кіт, ru", kitRu],
  ["кіт, de", kitDe],
  ["демо, uk", demoUk],
  ["демо, en", demoEn],
  ["демо, ru", demoFormatsRu],
  ["демо, de", demoFormatsDe],
  ...Object.entries(moduleBundles).map(([file, bundle]): [string, unknown] => [
    file.replace(/^.*\/modules\//, ""),
    bundle.default,
  ]),
]

/** Ключі рядків із довгим тире. Прочерк порожнього значення не текст: він дозволений. */
function dashedStrings(value: unknown, key = ""): string[] {
  if (typeof value === "string")
    return /[—–]/.test(value) && value.trim() !== "—"
      ? [`${key}: ${value}`]
      : []
  if (typeof value !== "object" || value === null) return []
  return Object.entries(value).flatMap(([childKey, child]) =>
    dashedStrings(child, key ? `${key}.${childKey}` : childKey),
  )
}

describe("тексти інтерфейсу без довгих тире", () => {
  it.each(bundles)("%s", (_name, bundle) => {
    expect(dashedStrings(bundle)).toEqual([])
  })

  it("перевірка бачить рядки всіх модулів усіма мовами", () => {
    const modules = [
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
    ]
    expect(bundles.map(([name]) => name)).toEqual(
      expect.arrayContaining(
        modules.flatMap((module) =>
          LANGUAGES.map((lng) => `${module}/i18n/${lng}.json`),
        ),
      ),
    )
  })

  it("ловить тире у вкладеному рядку, пропускає прочерк і дефіс", () => {
    expect(
      dashedStrings({
        form: { hint: "Перше — друге", range: "1–5" },
        empty: "—",
        phone: "+380-44",
        count: 3,
      }),
    ).toEqual(["form.hint: Перше — друге", "form.range: 1–5"])
  })
})
