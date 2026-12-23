import { describe, expect, it } from "vitest"

import {
  calendarRangeFilter,
  clickedSlot,
  eventStartParts,
  isSameMove,
  movedEvent,
  periodSlot,
  personColor,
} from "@/registry/lib/calendar-events"

/** Крок UI08 (ADR-0105): події календаря без React — кольори людей, перенесення, період запиту. */

const KYIV = "Europe/Kyiv"
const people = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, name: id }))

describe("personColor", () => {
  it("колір за місцем людини, по колу з п'яти", () => {
    expect(personColor(people, "a")).toBe(1)
    expect(personColor(people, "e")).toBe(5)
    expect(personColor(people, "f")).toBe(1)
  })

  it("без людини чи невідома людина — без кольору", () => {
    expect(personColor(people, null)).toBeUndefined()
    expect(personColor(people, "x")).toBeUndefined()
  })
})

describe("eventStartParts", () => {
  it("дата й час початку в поясі календаря", () => {
    expect(
      eventStartParts({ start: "2026-12-07T22:30:00.000Z" }, KYIV),
    ).toEqual({ date: "2026-12-08", time: "00:30" })
  })

  it("на весь день — лише дата", () => {
    expect(
      eventStartParts({ start: "2026-12-08", allDay: true }, KYIV),
    ).toEqual({ date: "2026-12-08", time: "" })
  })
})

describe("movedEvent", () => {
  it("подія з часом: новий початок у поясі, тривалість та сама", () => {
    expect(
      movedEvent(
        { start: "2026-12-08T08:00:00.000Z", end: "2026-12-08T09:30:00.000Z" },
        "2026-12-10",
        "14:00",
        KYIV,
      ),
    ).toEqual({
      start: "2026-12-10T12:00:00.000Z",
      end: "2026-12-10T13:30:00.000Z",
      allDay: false,
    })
  })

  it("через перехід на літній час — та сама година на годиннику, тривалість у хвилинах", () => {
    // 29.03.2026 Київ переходить з UTC+2 на UTC+3.
    expect(
      movedEvent(
        { start: "2026-03-27T07:00:00.000Z", end: "2026-03-27T08:00:00.000Z" },
        "2026-03-30",
        "09:00",
        KYIV,
      ),
    ).toEqual({
      start: "2026-03-30T06:00:00.000Z",
      end: "2026-03-30T07:00:00.000Z",
      allDay: false,
    })
  })

  it("подія без кінця лишається без кінця", () => {
    expect(
      movedEvent(
        { start: "2026-12-08T08:00:00.000Z" },
        "2026-12-09",
        "08:00",
        KYIV,
      ).end,
    ).toBeNull()
  })

  it("на весь день: зсув на ті самі дні, кінець не включно", () => {
    expect(
      movedEvent(
        { start: "2026-12-08", end: "2026-12-11", allDay: true },
        "2026-12-30",
        "",
        KYIV,
      ),
    ).toEqual({ start: "2026-12-30", end: "2027-01-02", allDay: true })
  })
})

describe("clickedSlot (ADR-0122)", () => {
  const click = (dateStr: string, allDay = false, isMonth = false) =>
    clickedSlot({ dateStr, allDay }, { isMonth, timeZone: KYIV })

  it("година — день і час у поясі календаря, а не пристрою", () => {
    expect(click("2026-12-08T00:30:00+02:00")).toEqual({
      date: "2026-12-08",
      time: "00:30",
      allDay: false,
    })
    expect(click("2026-12-07T22:30:00Z").date).toBe("2026-12-08")
  })

  it("день місяця — без часу, але не «весь день»; рядок «весь день» — «весь день»", () => {
    expect(click("2026-12-08", true, true)).toEqual({
      date: "2026-12-08",
      time: "",
      allDay: false,
    })
    expect(click("2026-12-08", true)).toEqual({
      date: "2026-12-08",
      time: "",
      allDay: true,
    })
  })

  it("перехід часу: на літній і на зимовий — година, яку показує годинник", () => {
    expect(click("2026-03-29T00:30:00Z").time).toBe("02:30")
    expect(click("2026-03-29T01:30:00Z").time).toBe("04:30")
    // 03:30 того дня буває двічі.
    expect(click("2026-10-25T00:30:00Z").time).toBe("03:30")
    expect(click("2026-10-25T01:30:00Z").time).toBe("03:30")
    expect(click("2026-10-25T02:30:00Z").time).toBe("04:30")
  })
})

describe("periodSlot (ADR-0122)", () => {
  const december = { from: "2026-12-01", to: "2026-12-31" }
  it("сьогодні в періоді (і на його межах) — сьогодні, інакше перший день", () => {
    expect(periodSlot(december, "2026-12-23")).toEqual({
      date: "2026-12-23",
      time: "",
      allDay: false,
    })
    expect(periodSlot(december, "2026-12-31").date).toBe("2026-12-31")
    expect(periodSlot(december, "2027-01-01").date).toBe("2026-12-01")
    expect(periodSlot(december, "2026-11-30").date).toBe("2026-12-01")
  })
})

describe("isSameMove", () => {
  it("та сама мить — те саме місце, хоч запис інший", () => {
    expect(
      isSameMove(
        { start: "2026-12-08T10:00:00+02:00" },
        { start: "2026-12-08T08:00:00.000Z", end: null, allDay: false },
      ),
    ).toBe(true)
  })

  it("інший день чи з часом на весь день — нове місце", () => {
    expect(
      isSameMove(
        { start: "2026-12-08", allDay: true },
        { start: "2026-12-09", end: null, allDay: true },
      ),
    ).toBe(false)
    expect(
      isSameMove(
        { start: "2026-12-08", allDay: true },
        { start: "2026-12-08T08:00:00.000Z", end: null, allDay: false },
      ),
    ).toBe(false)
  })
})

describe("calendarRangeFilter", () => {
  const range = {
    start: "2026-11-29T22:00:00.000Z",
    end: "2027-01-10T22:00:00.000Z",
    startDate: "2026-11-30",
    endDate: "2027-01-11",
  }

  it("з кінцем — події, що перетинають період", () => {
    expect(
      calendarRangeFilter(range, { start: "startsAt", end: "endsAt" }),
    ).toEqual({
      startsAt_lt: range.end,
      endsAt_gt: range.start,
    })
  })

  it("без кінця — ті, що починаються в періоді", () => {
    expect(calendarRangeFilter(range, { start: "dueAt" })).toEqual({
      dueAt_gte: range.start,
      dueAt_lt: range.end,
    })
  })

  it("поля-дати — межами днями: мітка з датою рядком не порівнюється", () => {
    expect(
      calendarRangeFilter(range, { start: "dueDate", isDateOnly: true }),
    ).toEqual({
      dueDate_gte: "2026-11-30",
      dueDate_lt: "2027-01-11",
    })
  })
})
