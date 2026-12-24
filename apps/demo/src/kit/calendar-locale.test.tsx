import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { createDemoI18n } from "@/i18n"
import { whenI18nReady } from "@/registry/lib/i18n"
import { Calendar } from "@/registry/ui/calendar"

describe("ui/calendar мовою інтерфейсу (ADR-0110)", () => {
  it.each([
    ["uk", "жовтень 2026", "понеділок", "Перейти до попереднього місяця"],
    ["en", "October 2026", "Monday", "Go to the Previous Month"],
    ["ru", "октябрь 2026", "понедельник", "Перейти к предыдущему месяцу"],
    ["de", "Oktober 2026", "Montag", "Zum vorherigen Monat"],
  ] as const)(
    "%s: місяць, тиждень з понеділка й підписи кнопок",
    async (language, month, monday, previous) => {
      await whenI18nReady(createDemoI18n(language))
      const { container } = render(
        <Calendar mode="single" defaultMonth={new Date(2026, 9, 1)} />,
      )
      expect(screen.getByRole("grid", { name: month })).toBeInTheDocument()
      // Заголовки днів react-day-picker ховає від дерева доступності, повну назву несе aria-label.
      expect(container.querySelector("th")).toHaveAttribute(
        "aria-label",
        monday,
      )
      expect(screen.getByRole("button", { name: previous })).toBeInTheDocument()
    },
  )
})
