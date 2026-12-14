/**
 * Правила прогнозу воронки (ADR-0117) без React і MSW: моки модуля й сервер на TypeScript рахують однаково.
 *
 * - Лічаться лише відкриті угоди (стадія не `won` і не `lost`).
 * - Період угоди — за очікуваною датою закриття: раніше сьогодні компанії — `overdue`, далі місяць `РРРР-ММ` у межах
 *   `FORECAST_MONTHS` від поточного, пізніше — `later`, без дати — `none`. Місяці йдуть поспіль і без угод.
 * - `amount` — сума угод з сумою (без суми — лише в `count`), `weighted` — Σ `amount` × ймовірність стадії / 100,
 *   округлене до мінорної одиниці половиною вгору в межах рядка. «Разом» — сума рядків.
 * - Ймовірність стадії — `DEFAULT_STAGE_PROBABILITIES` зі змінами проекту; стадія без числа — 0.
 */
import { compareCalendarDates, type CalendarDate } from "@/lib/dates"

import { isOpenDealStatus, type ForecastRow } from "./contract"

/** Скільки місяців від поточного прогноз показує окремими рядками. */
export const FORECAST_MONTHS = 6
export const FORECAST_OVERDUE = "overdue"
export const FORECAST_LATER = "later"
export const FORECAST_NONE = "none"

/** Ймовірність закриття за стадією, відсотки (ADR-0117); проект змінює їх у розширенні (`deals.probabilities`). */
export const DEFAULT_STAGE_PROBABILITIES: Readonly<Record<string, number>> = {
  new: 10,
  negotiation: 30,
  proposal: 60,
}

/** Найбільша ймовірність стадії, відсотки. */
export const MAX_STAGE_PROBABILITY = 100

/** Що прогноз бере з угоди. */
export interface ForecastDeal {
  readonly status: string
  readonly amount: number | null
  readonly closeDate: CalendarDate | null
}

/** Ймовірності стадій модуля зі змінами проекту; число поза 0–100 зводиться до межі, не число — 0. */
export function stageProbabilities(
  changes?: Readonly<Record<string, number>>,
): Readonly<Record<string, number>> {
  const merged = { ...DEFAULT_STAGE_PROBABILITIES, ...changes }
  return Object.fromEntries(
    Object.entries(merged).map(([status, percent]) => [
      status,
      Number.isFinite(percent)
        ? Math.min(Math.max(percent, 0), MAX_STAGE_PROBABILITY)
        : 0,
    ]),
  )
}

/** Ймовірність стадії, відсотки: стадія без числа — 0 (і ключі прототипу об'єкта — не стадії). */
export function probabilityOf(
  probabilities: Readonly<Record<string, number>>,
  status: string,
): number {
  return Object.hasOwn(probabilities, status) ? (probabilities[status] ?? 0) : 0
}

/** Місяць `РРРР-ММ` за `offset` місяців від місяця дня `day`. */
export function forecastMonth(day: CalendarDate, offset: number): string {
  const year = Number(day.slice(0, 4))
  const month = Number(day.slice(5, 7)) - 1 + offset
  const shifted = new Date(Date.UTC(year, month, 1))
  return shifted.toISOString().slice(0, 7)
}

/** Періоди прогнозу по порядку: прострочені, місяці від поточного, пізніше, без дати. */
export function forecastPeriods(
  today: CalendarDate,
  months = FORECAST_MONTHS,
): string[] {
  return [
    FORECAST_OVERDUE,
    ...Array.from({ length: months }, (_, offset) =>
      forecastMonth(today, offset),
    ),
    FORECAST_LATER,
    FORECAST_NONE,
  ]
}

/** Період угоди з датою закриття `closeDate`. */
export function forecastPeriodOf(
  closeDate: CalendarDate | null,
  today: CalendarDate,
  months = FORECAST_MONTHS,
): string {
  if (!closeDate) return FORECAST_NONE
  if (compareCalendarDates(closeDate, today) < 0) return FORECAST_OVERDUE
  const month = closeDate.slice(0, 7)
  return month <= forecastMonth(today, months - 1) ? month : FORECAST_LATER
}

/** Рядки прогнозу відкритих угод `deals` на день компанії `today`. */
export function forecastRows(
  deals: readonly ForecastDeal[],
  {
    today,
    probabilities,
    months = FORECAST_MONTHS,
  }: {
    readonly today: CalendarDate
    readonly probabilities: Readonly<Record<string, number>>
    readonly months?: number
  },
): ForecastRow[] {
  const totals = new Map(
    forecastPeriods(today, months).map((id) => [
      id,
      { count: 0, amount: 0, percentOfAmount: 0 },
    ]),
  )
  for (const deal of deals) {
    if (!isOpenDealStatus(deal.status)) continue
    const row = totals.get(forecastPeriodOf(deal.closeDate, today, months))
    if (!row) continue
    row.count += 1
    if (deal.amount === null) continue
    row.amount += deal.amount
    row.percentOfAmount +=
      deal.amount * probabilityOf(probabilities, deal.status)
  }
  return [...totals].map(([id, row]) => ({
    id,
    count: row.count,
    amount: row.amount,
    // Ділення наприкінці: ціле на 100 дає точне «…,5». Суми невід'ємні, тож `Math.round` — половиною вгору.
    weighted: Math.round(row.percentOfAmount / 100),
  }))
}
