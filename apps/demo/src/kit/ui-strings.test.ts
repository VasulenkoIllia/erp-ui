import { describe, expect, it } from "vitest"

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

  it("перевірка бачить рядки обох модулів", () => {
    expect(bundles.map(([name]) => name)).toEqual(
      expect.arrayContaining([
        "A1-company/i18n/uk.json",
        "A1-company/i18n/en.json",
        "A2-users/i18n/uk.json",
        "A2-users/i18n/en.json",
        "A5-audit/i18n/uk.json",
        "A5-audit/i18n/en.json",
        "A4-import-export/i18n/uk.json",
        "A4-import-export/i18n/en.json",
        "A6-dictionaries/i18n/uk.json",
        "A6-dictionaries/i18n/en.json",
        "B1-contacts/i18n/uk.json",
        "B1-contacts/i18n/en.json",
        "N5-notifications/i18n/uk.json",
        "N5-notifications/i18n/en.json",
      ]),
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
