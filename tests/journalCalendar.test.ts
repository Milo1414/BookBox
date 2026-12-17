import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildMonthCalendar,
  currentMonth,
  formatMonthSentence,
  formatMonthTitle,
  formatSignedUsd,
  formatWeekRange,
  localDateKey,
  monthOutcome,
  parseTradeDate,
  pnlTone,
  shiftMonth,
  toCents,
  type CalendarDay,
  type MonthCalendar,
} from '../src/components/journal/calendarModel.ts'

function findDay(calendar: MonthCalendar, dateKey: string): CalendarDay | undefined {
  for (const week of calendar.weeks) {
    const found = week.days.find((day) => day.dateKey === dateKey)
    if (found) return found
  }
  return undefined
}

test('parses stored YYYY-MM-DD dates as calendar dates, not instants', () => {
  assert.deepEqual(parseTradeDate('2026-03-08'), { year: 2026, month: 3, day: 8 })
  assert.deepEqual(parseTradeDate('2026-11-30'), { year: 2026, month: 11, day: 30 })
  assert.deepEqual(parseTradeDate('2027-01-01'), { year: 2027, month: 1, day: 1 })

  assert.equal(parseTradeDate('2026-02-30'), null)
  assert.equal(parseTradeDate('2026-13-01'), null)
  assert.equal(parseTradeDate('2026-00-10'), null)
  assert.equal(parseTradeDate('2026-3-8'), null)
  assert.equal(parseTradeDate('2026-03-08T00:00:00Z'), null)
  assert.equal(parseTradeDate('08/03/2026'), null)
})

test('converts USD amounts to integer cents before summing', () => {
  assert.equal(toCents(10.1), 1010)
  assert.equal(toCents(-25.5), -2550)
  assert.equal(toCents(0.1 + 0.2), 30)
  assert.equal(toCents(1.005), 101)
  assert.equal(toCents(-1.005), -101)
  assert.equal(toCents(0), 0)
  assert.equal(toCents(Number.NaN), null)
  assert.equal(toCents(Number.POSITIVE_INFINITY), null)
})

test('formats signed USD with explicit gain and loss signs', () => {
  assert.equal(formatSignedUsd(3030), '+$30.30')
  assert.equal(formatSignedUsd(-1550), '-$15.50')
  assert.equal(formatSignedUsd(0), '$0.00')
  assert.equal(formatSignedUsd(-0), '$0.00')
  assert.equal(formatSignedUsd(123456789), '+$1,234,567.89')
  assert.equal(pnlTone(1), 'positive')
  assert.equal(pnlTone(-1), 'negative')
  assert.equal(pnlTone(0), 'zero')
})

test('sums several trades on the same day into one daily net', () => {
  const calendar = buildMonthCalendar(
    [
      { trade_date: '2026-12-15', pnl_usd: 100.1 },
      { trade_date: '2026-12-15', pnl_usd: -0.1 },
      { trade_date: '2026-12-15', pnl_usd: 0.1 },
    ],
    2026,
    12,
  )

  const day = findDay(calendar, '2026-12-15')
  assert.ok(day)
  assert.equal(day.tradeCount, 3)
  assert.equal(day.netCents, 10010)
  assert.equal(formatSignedUsd(day.netCents), '+$100.10')
  assert.equal(calendar.monthTradeCount, 3)
  assert.equal(calendar.monthNetCents, 10010)
  assert.equal(monthOutcome(calendar), 'profit')
})

test('keeps losses negative and adds mixed days in cents', () => {
  const calendar = buildMonthCalendar(
    [
      { trade_date: '2026-12-02', pnl_usd: 50 },
      { trade_date: '2026-12-02', pnl_usd: -75.25 },
      { trade_date: '2026-12-03', pnl_usd: -10.25 },
    ],
    2026,
    12,
  )

  const losingDay = findDay(calendar, '2026-12-02')
  assert.ok(losingDay)
  assert.equal(losingDay.tradeCount, 2)
  assert.equal(losingDay.netCents, -2525)
  assert.equal(formatSignedUsd(losingDay.netCents), '-$25.25')
  assert.equal(calendar.monthNetCents, -3550)
  assert.equal(formatSignedUsd(calendar.monthNetCents), '-$35.50')
  assert.equal(monthOutcome(calendar), 'loss')
})

test('totals Monday through Friday, including spillovers but excluding weekends', () => {
  const calendar = buildMonthCalendar(
    [
      { trade_date: '2026-11-30', pnl_usd: 10 },
      { trade_date: '2026-12-02', pnl_usd: 20 },
      { trade_date: '2026-12-31', pnl_usd: 5 },
      { trade_date: '2027-01-01', pnl_usd: -15 },
      { trade_date: '2026-12-05', pnl_usd: 100 },
      { trade_date: '2026-12-06', pnl_usd: 100 },
    ],
    2026,
    12,
  )

  assert.equal(calendar.weeks.length, 5)
  assert.equal(calendar.weeks[0].startKey, '2026-11-30')
  assert.equal(calendar.weeks[0].endKey, '2026-12-04')
  assert.equal(calendar.weeks[0].netCents, 3000)
  assert.equal(calendar.weeks[0].tradeCount, 2)
  assert.equal(calendar.weeks[4].startKey, '2026-12-28')
  assert.equal(calendar.weeks[4].endKey, '2027-01-01')
  assert.equal(calendar.weeks[4].netCents, -1000)

  // The month total is calendar-month only, even though the weekly nets spill over.
  assert.equal(calendar.monthTradeCount, 2)
  assert.equal(calendar.monthNetCents, 2500)
  assert.equal(formatSignedUsd(calendar.monthNetCents), '+$25.00')
  assert.equal(monthOutcome(calendar), 'profit')

  assert.equal(findDay(calendar, '2026-12-05'), undefined)
  assert.equal(findDay(calendar, '2026-12-06'), undefined)
  const spillover = findDay(calendar, '2027-01-01')
  assert.ok(spillover)
  assert.equal(spillover.inMonth, false)
  assert.equal(spillover.netCents, -1500)
})

test('shows no trades in a month separately from a break-even month', () => {
  const empty = buildMonthCalendar([], 2026, 12)
  assert.equal(empty.weeks.length, 5)
  assert.equal(empty.monthTradeCount, 0)
  assert.equal(empty.allTradeCount, 0)
  assert.equal(empty.monthNetCents, 0)
  assert.equal(monthOutcome(empty), 'empty')

  const breakEven = buildMonthCalendar(
    [
      { trade_date: '2026-12-10', pnl_usd: 42.42 },
      { trade_date: '2026-12-11', pnl_usd: -42.42 },
    ],
    2026,
    12,
  )
  assert.equal(breakEven.monthTradeCount, 2)
  assert.equal(breakEven.monthNetCents, 0)
  assert.equal(formatSignedUsd(breakEven.monthNetCents), '$0.00')
  assert.equal(monthOutcome(breakEven), 'break-even')

  const otherMonth = buildMonthCalendar([{ trade_date: '2026-12-31', pnl_usd: 10 }], 2027, 1)
  assert.equal(otherMonth.allTradeCount, 1)
  assert.equal(otherMonth.monthTradeCount, 0)
  assert.equal(otherMonth.monthNetCents, 0)
  assert.equal(monthOutcome(otherMonth), 'empty')
})

test('starts on the first trading week when the month begins on a weekend', () => {
  const march = buildMonthCalendar(
    [
      { trade_date: '2026-03-09', pnl_usd: 12.34 },
      { trade_date: '2026-03-30', pnl_usd: -5.67 },
    ],
    2026,
    3,
  )

  assert.equal(march.weeks.length, 5)
  assert.equal(march.weeks[0].startKey, '2026-03-02')
  assert.equal(march.weeks[0].endKey, '2026-03-06')
  assert.equal(march.weeks[4].startKey, '2026-03-30')
  assert.equal(march.weeks[4].endKey, '2026-04-03')

  for (const week of march.weeks) {
    assert.equal(week.days.length, 5)
    assert.deepEqual(
      week.days.map((day) => day.weekdayIndex),
      [0, 1, 2, 3, 4],
    )
  }

  const dstStart = findDay(march, '2026-03-09')
  assert.ok(dstStart)
  assert.equal(dstStart.year, 2026)
  assert.equal(dstStart.month, 3)
  assert.equal(dstStart.day, 9)
  assert.equal(dstStart.netCents, 1234)

  const dstEnd = findDay(march, '2026-03-30')
  assert.ok(dstEnd)
  assert.equal(dstEnd.day, 30)
  assert.equal(dstEnd.netCents, -567)
})

test('keeps the same date keys when the next month is viewed', () => {
  const trades = [
    { trade_date: '2026-12-31', pnl_usd: 10 },
    { trade_date: '2027-01-01', pnl_usd: -15 },
  ]
  const december = buildMonthCalendar(trades, 2026, 12)
  const january = buildMonthCalendar(trades, 2027, 1)

  const decemberDay = findDay(december, '2026-12-31')
  const januaryDay = findDay(january, '2027-01-01')
  assert.ok(decemberDay)
  assert.ok(januaryDay)
  assert.equal(decemberDay.inMonth, true)
  assert.equal(decemberDay.netCents, 1000)
  assert.equal(januaryDay.inMonth, true)
  assert.equal(januaryDay.netCents, -1500)

  assert.equal(december.monthNetCents, 1000)
  assert.equal(january.monthNetCents, -1500)
  assert.equal(formatWeekRange(december.weeks[4].startKey, december.weeks[4].endKey), '28 dic 2026 – 1 ene 2027')
})

test('ignores unusable rows instead of corrupting the totals', () => {
  const calendar = buildMonthCalendar(
    [
      { trade_date: '2026-02-30', pnl_usd: 5 },
      { trade_date: '2026-2-3', pnl_usd: 5 },
      { trade_date: '2026-12-15T10:00:00', pnl_usd: 5 },
      { trade_date: '2026-12-15', pnl_usd: Number.NaN },
      { trade_date: '2026-12-15', pnl_usd: Number.POSITIVE_INFINITY },
      { trade_date: '2026-12-15', pnl_usd: 10 },
    ],
    2026,
    12,
  )

  assert.equal(calendar.ignoredTradeCount, 5)
  assert.equal(calendar.allTradeCount, 1)
  assert.equal(calendar.monthTradeCount, 1)
  assert.equal(calendar.monthNetCents, 1000)
  assert.equal(calendar.weeks.reduce((sum, week) => sum + week.netCents, 0), 1000)
})

test('navigates months across year boundaries and formats labels in Spanish', () => {
  assert.deepEqual(shiftMonth({ year: 2026, month: 12 }, 1), { year: 2027, month: 1 })
  assert.deepEqual(shiftMonth({ year: 2026, month: 1 }, -1), { year: 2025, month: 12 })
  assert.deepEqual(shiftMonth({ year: 2026, month: 6 }, 0), { year: 2026, month: 6 })
  assert.deepEqual(shiftMonth({ year: 2026, month: 6 }, 13), { year: 2027, month: 7 })

  assert.equal(formatMonthTitle({ year: 2026, month: 12 }), 'Diciembre 2026')
  assert.equal(formatMonthSentence({ year: 2026, month: 12 }), 'diciembre de 2026')
  assert.equal(formatWeekRange('2026-12-07', '2026-12-13'), '7–13 dic')
  assert.equal(formatWeekRange('2026-11-30', '2026-12-06'), '30 nov – 6 dic')

  assert.deepEqual(currentMonth(new Date(2026, 11, 16, 23, 30)), { year: 2026, month: 12 })
  assert.equal(localDateKey(new Date(2026, 0, 1, 0, 0, 0)), '2026-01-01')
  assert.equal(localDateKey(new Date(2026, 11, 31, 23, 59, 59)), '2026-12-31')
})
