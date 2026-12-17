/**
 * Calendar calculations for JournalCalendar.
 *
 * Trade dates are user-entered `YYYY-MM-DD` strings. They are calendar dates,
 * not instants: this module never turns them into a local `Date`, so no
 * timezone offset can move a trade to another day. All day arithmetic happens
 * on UTC day numbers, which are exact 86_400_000 ms days with no DST.
 *
 * Money is summed in integer cents per trade before any addition.
 */

export interface JournalTrade {
  trade_date: string
  pnl_usd: number
}

export interface MonthView {
  year: number
  /** 1-12 */
  month: number
}

export interface TradeDateParts {
  year: number
  /** 1-12 */
  month: number
  day: number
}

export interface CalendarDay {
  dateKey: string
  year: number
  month: number
  day: number
  /** 0 = Monday ... 4 = Friday */
  weekdayIndex: number
  /** False for spillover days from the previous or next month. */
  inMonth: boolean
  netCents: number
  tradeCount: number
}

export interface CalendarWeek {
  startKey: string
  endKey: string
  /** Always five weekdays, Monday to Friday, including spillovers. */
  days: CalendarDay[]
  netCents: number
  tradeCount: number
}

export interface MonthCalendar {
  year: number
  month: number
  weeks: CalendarWeek[]
  /** Net of trades dated inside this calendar month only. */
  monthNetCents: number
  monthTradeCount: number
  /** Valid weekday trades in the whole input, regardless of the shown month. */
  allTradeCount: number
  /** Trades skipped because the date or amount was not usable. */
  ignoredTradeCount: number
}

export type PnlTone = 'positive' | 'negative' | 'zero'
export type MonthOutcome = 'empty' | 'break-even' | 'profit' | 'loss'

const MS_PER_DAY = 86_400_000
export const MONTH_NAMES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const
const MONTH_NAMES_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const
const WEEKDAY_NAMES_LONG = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const

export const WEEKDAY_NAMES_SHORT = ['lun', 'mar', 'mié', 'jue', 'vie'] as const
const DAYS_PER_WEEK = 7
const TRADING_DAYS = WEEKDAY_NAMES_SHORT.length

const USD_FORMATTER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

function utcDate(year: number, month: number, day: number): Date {
  // setUTCFullYear avoids the 0-99 -> 1900-1999 remapping of Date.UTC.
  const date = new Date(0)
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCFullYear(year, month - 1, day)
  return date
}

function utcDayNumber(year: number, month: number, day: number): number {
  return Math.floor(utcDate(year, month, day).getTime() / MS_PER_DAY)
}

function dayNumberToKey(dayNumber: number): string {
  const date = new Date(dayNumber * MS_PER_DAY)
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

function dayNumberToParts(dayNumber: number): TradeDateParts {
  const date = new Date(dayNumber * MS_PER_DAY)
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }
}

function mondayIndex(dayNumber: number): number {
  // Day 0 (1970-01-01) was a Thursday, which is index 3 in a Monday-first week.
  return (((dayNumber + 3) % 7) + 7) % 7
}

function assertMonth(year: number, month: number): void {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`Invalid month view: ${year}-${month}`)
  }
}

/**
 * Strictly parses a calendar date. Rejects timestamps, unpadded parts and
 * impossible dates such as 2026-02-30.
 */
export function parseTradeDate(value: string): TradeDateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) return null
  const check = utcDate(year, month, day)
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null
  }
  return { year, month, day }
}

/** Converts a signed USD amount to integer cents, rounding half away from zero. */
export function toCents(amount: number): number | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return null
  const sign = amount < 0 ? -1 : 1
  const rounded = Math.round((Math.abs(amount) + Number.EPSILON) * 100)
  return sign * rounded === 0 ? 0 : sign * rounded
}

/** Formats integer cents as `+$1,234.50`, `-$40.00` or `$0.00`. */
export function formatSignedUsd(cents: number): string {
  const value = Math.round(cents)
  const sign = value > 0 ? '+' : value < 0 ? '-' : ''
  const absolute = Math.abs(value)
  const dollars = Math.trunc(absolute / 100)
  const remainder = absolute % 100
  return `${sign}$${USD_FORMATTER.format(dollars)}.${pad(remainder)}`
}

export function pnlTone(cents: number): PnlTone {
  if (cents > 0) return 'positive'
  if (cents < 0) return 'negative'
  return 'zero'
}

export function monthOutcome(calendar: MonthCalendar): MonthOutcome {
  if (calendar.monthTradeCount === 0) return 'empty'
  if (calendar.monthNetCents === 0) return 'break-even'
  return calendar.monthNetCents > 0 ? 'profit' : 'loss'
}

/** Current month according to the user's local clock (only used as the default view). */
export function currentMonth(now: Date = new Date()): MonthView {
  return { year: now.getFullYear(), month: now.getMonth() + 1 }
}

/** Local calendar date key for today; stored trade dates never pass through this. */
export function localDateKey(date: Date): string {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function shiftMonth(view: MonthView, delta: number): MonthView {
  const index = view.year * 12 + (view.month - 1) + delta
  const year = Math.floor(index / 12)
  return { year, month: ((index % 12) + 12) % 12 + 1 }
}

export function formatMonthTitle(view: MonthView): string {
  const name = MONTH_NAMES[view.month - 1]
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${view.year}`
}

/** Lowercase month sentence fragment, e.g. "diciembre de 2026". */
export function formatMonthSentence(view: MonthView): string {
  return `${MONTH_NAMES[view.month - 1]} de ${view.year}`
}

export function formatLongDate(dateKey: string): string {
  const parts = parseTradeDate(dateKey)
  if (!parts) return dateKey
  return `${parts.day} de ${MONTH_NAMES[parts.month - 1]} de ${parts.year}`
}

export function formatDayHeading(day: CalendarDay): string {
  const weekday = WEEKDAY_NAMES_LONG[day.weekdayIndex]
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${formatLongDate(day.dateKey)}`
}

/** Visible week label, e.g. "7–13 dic" or "28 dic 2026 – 3 ene 2027". */
export function formatWeekRange(startKey: string, endKey: string): string {
  const start = parseTradeDate(startKey)
  const end = parseTradeDate(endKey)
  if (!start || !end) return `${startKey} – ${endKey}`
  if (start.year === end.year && start.month === end.month) {
    return `${start.day}–${end.day} ${MONTH_NAMES_SHORT[end.month - 1]}`
  }
  if (start.year === end.year) {
    return `${start.day} ${MONTH_NAMES_SHORT[start.month - 1]} – ${end.day} ${MONTH_NAMES_SHORT[end.month - 1]}`
  }
  return `${start.day} ${MONTH_NAMES_SHORT[start.month - 1]} ${start.year} – ${end.day} ${MONTH_NAMES_SHORT[end.month - 1]} ${end.year}`
}

export function buildMonthCalendar(
  trades: ReadonlyArray<JournalTrade>,
  year: number,
  month: number,
): MonthCalendar {
  assertMonth(year, month)

  const totals = new Map<string, { netCents: number; tradeCount: number }>()
  let allTradeCount = 0
  let ignoredTradeCount = 0

  for (const trade of trades) {
    const parts = parseTradeDate(trade.trade_date)
    const cents = toCents(trade.pnl_usd)
    if (!parts || cents === null) {
      ignoredTradeCount += 1
      continue
    }
    if (mondayIndex(utcDayNumber(parts.year, parts.month, parts.day)) >= TRADING_DAYS) continue
    allTradeCount += 1
    const key = `${pad(parts.year, 4)}-${pad(parts.month)}-${pad(parts.day)}`
    const entry = totals.get(key) ?? { netCents: 0, tradeCount: 0 }
    entry.netCents += cents
    entry.tradeCount += 1
    totals.set(key, entry)
  }

  const firstDayNumber = utcDayNumber(year, month, 1)
  const nextMonthFirst = utcDayNumber(year, month + 1, 1)
  const lastDayNumber = nextMonthFirst - 1
  const firstWeekday = mondayIndex(firstDayNumber)
  const firstMonday = firstDayNumber - firstWeekday
  const gridStart = firstWeekday < TRADING_DAYS ? firstMonday : firstMonday + DAYS_PER_WEEK

  const weeks: CalendarWeek[] = []
  let monthNetCents = 0
  let monthTradeCount = 0

  for (let weekStart = gridStart; weekStart <= lastDayNumber; weekStart += DAYS_PER_WEEK) {
    const days: CalendarDay[] = []
    let weekNetCents = 0
    let weekTradeCount = 0

    for (let offset = 0; offset < TRADING_DAYS; offset += 1) {
      const dayNumber = weekStart + offset
      const parts = dayNumberToParts(dayNumber)
      const dateKey = dayNumberToKey(dayNumber)
      const aggregate = totals.get(dateKey)
      const netCents = aggregate?.netCents ?? 0
      const tradeCount = aggregate?.tradeCount ?? 0
      const inMonth = parts.year === year && parts.month === month

      days.push({
        dateKey,
        year: parts.year,
        month: parts.month,
        day: parts.day,
        weekdayIndex: offset,
        inMonth,
        netCents,
        tradeCount,
      })

      weekNetCents += netCents
      weekTradeCount += tradeCount
      if (inMonth) {
        monthNetCents += netCents
        monthTradeCount += tradeCount
      }
    }

    weeks.push({
      startKey: dayNumberToKey(weekStart),
      endKey: dayNumberToKey(weekStart + TRADING_DAYS - 1),
      days,
      netCents: weekNetCents,
      tradeCount: weekTradeCount,
    })
  }

  return {
    year,
    month,
    weeks,
    monthNetCents,
    monthTradeCount,
    allTradeCount,
    ignoredTradeCount,
  }
}
