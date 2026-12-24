import { z } from "zod"

import { recordBaseSchema } from "@/registry/lib/api"
import { addDays, instantIn, isoWeekday, todayIn } from "@/registry/lib/dates"

import { COMPANIES } from "@/fixtures"

/**
 * Наради демо для сторінки «Календар» (UI08, ADR-0105): події команди з часом і на весь день, щотижнева серія,
 * нарада, яку редагує колега, і проведена нарада, яку сервер не дає переносити. Не модуль календаря (N3): лише
 * записи, на яких видно всі стани календаря. Дати — відносно сьогодні в поясі компанії.
 */
export const MEETINGS = "meetings"

/** Проведену нараду не переносять: позначка сервера на записі (ADR-0037). */
export const MEETING_DONE_DENIAL = "done"

/** Пояс компанії демо: у ньому стоять години нарад. */
export const MEETINGS_TIME_ZONE = "Europe/Kyiv"

export const meetingSchema = recordBaseSchema.extend({
  companyId: z.string().nullable().optional(),
  title: z.string().trim().min(1).max(120),
  /** Початок: мітка ISO 8601 чи календарна дата наради на весь день. */
  startsAt: z.string(),
  /** Кінець, не включно; на весь день — дата наступного дня після останнього. */
  endsAt: z.string().nullable().optional(),
  allDay: z.boolean().optional(),
  /** Організатор: `id` людини з команди демо. */
  owner: z.string().nullable().optional(),
  /** Повтор серії, який сервер розгорнув із правила (UI41): переносять у формі. */
  seriesId: z.string().nullable().optional(),
  /** Проведена нарада: сервер позначає `deniedActions.update`. */
  isDone: z.boolean().optional(),
  /** Хто зараз редагує нараду (SPEC §8.1, стан 15). */
  editedBy: z.string().nullable().optional(),
})
export type Meeting = z.infer<typeof meetingSchema>

/** Організатори — кольори календаря в цьому порядку. */
export const MEETING_OWNERS = [
  "u-olena",
  "u-ivan",
  "u-marta",
  "u-taras",
] as const

/** Тижнів серії «Планування тижня» до й після поточного. */
const SERIES_WEEKS = 8

interface MeetingSeed {
  title: string
  /** День від понеділка поточного тижня. */
  day: number
  /** «HH:mm» у поясі компанії; без часу — на весь день. */
  time?: string
  minutes?: number
  /** Днів для наради на весь день. */
  days?: number
  owner: string | null
  isDone?: boolean
  editedBy?: string
}

const SEEDS: readonly MeetingSeed[] = [
  {
    title: "Огляд продажів",
    day: -3,
    time: "11:00",
    minutes: 60,
    owner: "u-olena",
    isDone: true,
  },
  {
    title: "Дзвінок постачальнику",
    day: 1,
    time: "10:00",
    minutes: 30,
    owner: "u-ivan",
  },
  {
    title: "Демо для клієнта",
    day: 2,
    time: "14:00",
    minutes: 90,
    owner: "u-marta",
  },
  {
    title: "Бюджет на квартал",
    day: 2,
    time: "16:30",
    minutes: 60,
    owner: "u-olena",
    editedBy: "Тарас Мельник",
  },
  { title: "Співбесіда", day: 3, time: "12:00", minutes: 45, owner: "u-taras" },
  { title: "Звіт за місяць", day: 4, owner: "u-olena" },
  {
    title: "Виїзд на склад",
    day: 7,
    time: "09:00",
    minutes: 240,
    owner: "u-ivan",
  },
  { title: "Відпустка", day: 8, days: 3, owner: "u-marta" },
  {
    title: "Навчання команди",
    day: 10,
    time: "15:00",
    minutes: 120,
    owner: null,
  },
  {
    title: "Ретроспектива",
    day: 11,
    time: "17:00",
    minutes: 60,
    owner: "u-taras",
  },
  {
    title: "Зустріч з банком",
    day: 16,
    time: "11:30",
    minutes: 60,
    owner: "u-olena",
  },
  { title: "Інвентаризація", day: 18, days: 2, owner: "u-ivan" },
]

export function makeMeetings(): Meeting[] {
  const today = todayIn(MEETINGS_TIME_ZONE)
  const monday = addDays(today, 1 - isoWeekday(today))
  const at = (day: number, time: string, minutes: number) => {
    const start = instantIn(addDays(monday, day), time, MEETINGS_TIME_ZONE)
    return {
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + minutes * 60_000).toISOString(),
    }
  }
  const single = SEEDS.map((seed, index) =>
    meetingSchema.parse({
      id: `meeting-${String(index + 1)}`,
      version: 1,
      companyId: COMPANIES[0].id,
      title: seed.title,
      ...(seed.time
        ? at(seed.day, seed.time, seed.minutes ?? 60)
        : {
            startsAt: addDays(monday, seed.day),
            endsAt: addDays(monday, seed.day + (seed.days ?? 1)),
            allDay: true,
          }),
      owner: seed.owner,
      isDone: seed.isDone ?? false,
      editedBy: seed.editedBy ?? null,
    }),
  )
  const series = Array.from({ length: SERIES_WEEKS * 2 + 1 }, (_, index) => {
    const week = index - SERIES_WEEKS
    return meetingSchema.parse({
      id: `planning-${String(week + SERIES_WEEKS)}`,
      version: 1,
      companyId: COMPANIES[0].id,
      title: "Планування тижня",
      ...at(week * 7, "09:30", 30),
      owner: "u-taras",
      seriesId: "planning",
    })
  })
  return [...single, ...series]
}
