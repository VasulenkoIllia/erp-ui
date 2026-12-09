import { setupServer } from "msw/node"
import { z } from "zod"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest"

import { ApiError, createApiClient, recordBaseSchema } from "@/registry/lib/api"
import { createDataProvider } from "@/registry/lib/data-provider"
import { endOfDayIn } from "@/registry/lib/dates"
import {
  createCompanyHandlers,
  mockCompanyTimeZone,
  mockCompanyToday,
} from "@/registry/lib/mock-company"
import { createPeriodLockMocks } from "@/registry/lib/mock-period-lock"
import { resetScenarios } from "@/registry/lib/mock-scenarios"
import {
  createPlatformHandlers,
  createResourceHandlers,
  signInMock,
  type MockUser,
} from "@/registry/lib/mocks"
import {
  exceptionUntilIssue,
  PERIOD_LOCK,
  PERIOD_LOCK_EXCEPTIONS,
  PERIOD_LOCK_ID,
  periodLockToday,
  type PeriodLock,
} from "@/registry/lib/period-lock"

/** «Сьогодні» закритих періодів — день у часовому поясі компанії (ADR-0112). */

const KYIV = "Europe/Kyiv"
const NEW_YORK = "America/New_York"
const at = (iso: string) => Date.parse(iso)

describe("periodLockToday", () => {
  it("біля півночі день компанії не залежить від поясу людини чи пристрою", () => {
    // 22:30 UTC: у Києві вже 10 грудня, у Нью-Йорку ще 9-те.
    const now = new Date("2026-12-09T22:30:00Z")
    expect(periodLockToday(KYIV, now)).toBe("2026-12-10")
    expect(periodLockToday(NEW_YORK, now)).toBe("2026-12-09")
    expect(periodLockToday(KYIV, new Date("2026-12-09T21:59:59Z"))).toBe(
      "2026-12-09",
    )
  })

  it("без поясу чи з невідомим — день середовища, без винятку", () => {
    const now = new Date("2026-12-09T12:00:00Z")
    expect(periodLockToday(null, now)).toBe(periodLockToday(undefined, now))
    expect(periodLockToday("Mars/Olympus", now)).toBe(
      periodLockToday(undefined, now),
    )
  })
})

describe("exceptionUntilIssue: межа в календарних днях компанії", () => {
  it("тиждень переходу на зимовий час: дозволену дату не відхиляє", () => {
    // 20.10.2026 00:10 за Києвом; 25.10 день триває 25 годин, тож до кінця 26.10 — понад 7 × 24 год.
    const now = at("2026-10-19T21:10:00Z")
    const until = endOfDayIn("2026-10-26", KYIV)
    expect(until.getTime() - now).toBeGreaterThan(7 * 24 * 3_600_000)
    expect(exceptionUntilIssue(until.toISOString(), now, KYIV)).toBeNull()
  })

  it("тиждень переходу на літній час: восьмий день — задалеко", () => {
    // 27.03.2026 12:00 за Києвом; 29.03 день триває 23 години.
    const now = at("2026-03-27T10:00:00Z")
    expect(
      exceptionUntilIssue(
        endOfDayIn("2026-04-03", KYIV).toISOString(),
        now,
        KYIV,
      ),
    ).toBeNull()
    expect(
      exceptionUntilIssue(
        endOfDayIn("2026-04-04", KYIV).toISOString(),
        now,
        KYIV,
      ),
    ).toBe("too_far")
  })

  it("рівно тиждень від запиту приймає, як раніше, і коли це вже восьмий день", () => {
    // 28.03.2026 23:30 за Києвом; уночі перехід на літній час, тож 168 годин — це 05.04 00:30.
    const now = at("2026-03-28T21:30:00Z")
    const week = 7 * 24 * 3_600_000
    expect(periodLockToday(KYIV, new Date(now + week))).toBe("2026-04-05")
    expect(
      exceptionUntilIssue(new Date(now + week).toISOString(), now, KYIV),
    ).toBeNull()
    expect(
      exceptionUntilIssue(new Date(now + week + 1).toISOString(), now, KYIV),
    ).toBe("too_far")
  })

  it("день рахується в поясі компанії, а не в UTC", () => {
    // У Києві вже 10 грудня: 17 грудня за Києвом — сьомий день, 18-те — восьмий.
    const now = at("2026-12-09T22:30:00Z")
    expect(exceptionUntilIssue("2026-12-17T21:00:00Z", now, KYIV)).toBeNull()
    expect(exceptionUntilIssue("2026-12-17T22:30:00Z", now, KYIV)).toBe(
      "too_far",
    )
  })
})

const BASE = "http://erp.test/api/v1"
const COMPANY = "c-kyiv"
let clock = at("2026-12-09T22:30:00Z")

const periodLock = createPeriodLockMocks({
  baseUrl: BASE,
  now: () => clock,
  seeds: [{ companyId: COMPANY, lockedThrough: "2026-11-30" }],
})
const docSchema = recordBaseSchema.extend({
  companyId: z.string().nullable().optional(),
  date: z.string(),
})
type Doc = z.infer<typeof docSchema>
const rules = periodLock.forResource<Doc>({
  resource: "docs",
  dateField: "date",
})
const docs = createResourceHandlers<Doc>({
  baseUrl: BASE,
  resource: "docs",
  schema: docSchema,
  data: () => [],
  validateWrite: rules.validateWrite,
})

const admin: MockUser = {
  id: "admin",
  name: "admin",
  email: "admin@test.example",
  password: "demo",
  totpCode: "111111",
  roles: [],
  permissions: ["*"],
  companies: [{ id: COMPANY, name: "ТОВ «Київ»" }],
  companyId: COMPANY,
  factors: [],
}

const server = setupServer(
  ...createPlatformHandlers({ baseUrl: BASE, users: [admin] }),
  ...createCompanyHandlers({
    baseUrl: BASE,
    profiles: { [COMPANY]: { timezone: KYIV } },
  }),
  ...docs.handlers,
  ...periodLock.handlers,
)
const data = createDataProvider(createApiClient({ baseUrl: BASE }))

beforeAll(() => {
  server.listen()
})
beforeEach(() => {
  clock = at("2026-12-09T22:30:00Z")
  localStorage.clear()
  docs.db.reset()
  periodLock.reset()
  resetScenarios()
  signInMock("admin")
})
afterEach(() => {
  server.resetHandlers()
})
afterAll(() => {
  server.close()
})

const failure = async (promise: Promise<unknown>) => {
  const error: unknown = await promise.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(ApiError)
  return error as ApiError
}
const patchLock = (lockedThrough: string) =>
  data.update<PeriodLock>(PERIOD_LOCK, {
    id: PERIOD_LOCK_ID,
    data: { lockedThrough },
    previousData: { id: PERIOD_LOCK_ID, version: 1 } as PeriodLock,
  })

describe("мок: день компанії з її профілю", () => {
  it("пояс — із профілю компанії; збережений у налаштуваннях важить більше", () => {
    expect(mockCompanyTimeZone(COMPANY)).toBe(KYIV)
    expect(mockCompanyToday(COMPANY, new Date(clock))).toBe("2026-12-10")
    localStorage.setItem(
      `erp-ui:mock-company:${COMPANY}`,
      JSON.stringify({ timezone: NEW_YORK }),
    )
    expect(mockCompanyTimeZone(COMPANY)).toBe(NEW_YORK)
    expect(mockCompanyToday(COMPANY, new Date(clock))).toBe("2026-12-09")
    expect(mockCompanyTimeZone(null)).toBeUndefined()
  })

  it("після півночі компанії вчорашній день закривається, сьогоднішній — ні", async () => {
    // 22:30 UTC: у компанії вже 10 грудня, тож 9-те — минулий день.
    const { data: saved } = await patchLock("2026-12-09")
    expect(saved.lockedThrough).toBe("2026-12-09")
    periodLock.reset()
    const error = await failure(patchLock("2026-12-10"))
    expect(error.fieldErrors).toEqual({ lockedThrough: "future" })
  })

  it("до півночі компанії той самий день ще сьогоднішній", async () => {
    clock = at("2026-12-09T21:30:00Z")
    const error = await failure(patchLock("2026-12-09"))
    expect(error.fieldErrors).toEqual({ lockedThrough: "future" })
  })

  it("строк винятку — у календарних днях компанії", async () => {
    const grant = (until: string) =>
      data.create(PERIOD_LOCK_EXCEPTIONS, {
        data: { userId: "admin", until, reason: "Виправити акт" },
      })
    const error = await failure(grant("2026-12-17T22:30:00Z"))
    expect(error.fieldErrors).toEqual({ until: "too_far" })
    await expect(grant("2026-12-17T21:00:00Z")).resolves.toBeTruthy()
  })

  it("дата документа з часом — 422 invalid: закриття вона не обходить", async () => {
    const error = await failure(
      data.create("docs", { data: { date: "2026-11-19T10:00:00Z" } }),
    )
    expect(error.status).toBe(422)
    expect(error.fieldErrors).toEqual({ date: "invalid" })
    const locked = await failure(
      data.create("docs", { data: { date: "2026-11-19" } }),
    )
    expect(locked.fieldErrors).toEqual({ date: "period_locked" })
  })
})
