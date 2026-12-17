import { useMemo, useState } from 'react'
import { IconChevron } from '../Icons'
import {
  buildMonthCalendar,
  currentMonth,
  formatDayHeading,
  formatMonthSentence,
  formatMonthTitle,
  formatSignedUsd,
  formatWeekRange,
  localDateKey,
  MONTH_NAMES,
  monthOutcome,
  pnlTone,
  shiftMonth,
  WEEKDAY_NAMES_SHORT,
  type CalendarWeek,
  type JournalTrade,
  type MonthOutcome,
  type MonthView,
  type PnlTone,
} from './calendarModel'
import './journal-calendar.css'

export interface JournalCalendarProps {
  trades: ReadonlyArray<JournalTrade>
}

const TONE_WORDS: Record<PnlTone, string> = {
  positive: 'Ganancia',
  negative: 'Pérdida',
  zero: 'Sin cambios',
}

const OUTCOME_LABELS: Record<MonthOutcome, string> = {
  empty: 'Sin operaciones',
  'break-even': 'En equilibrio',
  profit: 'Ganancia neta',
  loss: 'Pérdida neta',
}

const MIN_YEAR = 1000
const MAX_YEAR = 9999

function countLabel(count: number): string {
  return count === 1 ? '1 operación' : `${count} operaciones`
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function WeekTotalCell({ week }: { week: CalendarWeek }) {
  const tone = pnlTone(week.netCents)
  const spoken = week.tradeCount === 0 ? 'Sin operaciones' : TONE_WORDS[tone]
  const weekToneClass = week.tradeCount === 0
    ? ''
    : week.netCents > 0
      ? ' is-week-positive'
      : ' is-week-negative'
  return (
    <td className={`journal-cal-day journal-cal-week-total${weekToneClass}`}>
      <span className="journal-cal-day-number">{formatWeekRange(week.startKey, week.endKey)}</span>
      <span className={`journal-cal-amount is-${tone}`}>
        <span className="sr-only">{spoken}, {formatSignedUsd(week.netCents)}</span>
        <span aria-hidden="true">{formatSignedUsd(week.netCents)}</span>
      </span>
    </td>
  )
}

export function JournalCalendar({ trades }: JournalCalendarProps) {
  const [view, setView] = useState(currentMonth)
  const [yearInput, setYearInput] = useState(String(view.year))
  const calendar = useMemo(() => buildMonthCalendar(trades, view.year, view.month), [trades, view.year, view.month])
  const now = currentMonth()
  const todayKey = localDateKey(new Date())
  const monthTitle = formatMonthTitle(calendar)
  const monthSentence = formatMonthSentence(calendar)
  const outcome = monthOutcome(calendar)
  const monthTone = pnlTone(calendar.monthNetCents)
  const isCurrentMonth = view.year === now.year && view.month === now.month

  function goToMonth(next: MonthView) {
    setView(next)
    setYearInput(String(next.year))
  }

  return (
    <section className="journal-calendar" aria-labelledby="journal-calendar-heading">
      <header className="journal-cal-header">
        <div className="journal-cal-heading-copy">
          <h2 id="journal-calendar-heading" className="journal-cal-title">
            {monthTitle}
          </h2>
          <p className="journal-cal-caption">
            P/L realizado en USD, de lunes a viernes. El total semanal incluye los días hábiles de meses vecinos.
          </p>
        </div>
        <div className="journal-cal-nav-group" role="group" aria-label="Cambiar un mes">
          <button
            type="button"
            className="journal-cal-nav"
            aria-label="Mes anterior"
            onClick={() => goToMonth(shiftMonth(view, -1))}
            disabled={view.year === MIN_YEAR && view.month === 1}
          >
            <IconChevron className="icon journal-cal-chevron is-previous" />
          </button>
          <button
            type="button"
            className="journal-cal-nav"
            aria-label="Mes siguiente"
            onClick={() => goToMonth(shiftMonth(view, 1))}
            disabled={view.year === MAX_YEAR && view.month === 12}
          >
            <IconChevron className="icon" />
          </button>
          <button
            type="button"
            className="journal-cal-today"
            onClick={() => goToMonth(now)}
            disabled={isCurrentMonth}
          >
            Mes actual
          </button>
        </div>
      </header>

      <div className="journal-cal-controls">
        <div className="journal-cal-jump" role="group" aria-label="Elegir mes y año">
          <label className="field">Mes
            <select value={view.month} onChange={(event) => setView({ ...view, month: Number(event.target.value) })}>
              {MONTH_NAMES.map((month, index) => (
                <option key={month} value={index + 1}>{capitalize(month)}</option>
              ))}
            </select>
          </label>
          <label className="field">Año
            <input type="number" inputMode="numeric" min={MIN_YEAR} max={MAX_YEAR}
              value={yearInput} onBlur={() => setYearInput(String(view.year))} onChange={(event) => {
                const value = event.target.value
                setYearInput(value)
                const year = Number(value)
                if (Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR) {
                  setView({ ...view, year })
                }
              }} />
          </label>
        </div>

        <div className="journal-cal-total">
          <div className="journal-cal-total-copy">
            <p className="journal-cal-total-label">Total del mes</p>
            <p className="journal-cal-total-hint">Solo operaciones de lunes a viernes en {monthSentence}.</p>
          </div>
          <div className="journal-cal-total-value">
            <strong className={`journal-cal-total-amount is-${monthTone}`}>
              <span className="sr-only">
                {TONE_WORDS[monthTone]} {formatSignedUsd(calendar.monthNetCents)}
              </span>
              <span aria-hidden="true">{formatSignedUsd(calendar.monthNetCents)}</span>
            </strong>
            <span className={`journal-cal-total-status is-${monthTone}`}>{OUTCOME_LABELS[outcome]}</span>
          </div>
        </div>
      </div>

      <div className="journal-cal-grid-wrap">
        <table className="journal-cal-grid">
          <caption className="sr-only">
            Resultado diario de {monthTitle}, de lunes a viernes, con el total al final de cada semana.
          </caption>
          <colgroup>
            {WEEKDAY_NAMES_SHORT.map((label) => (
              <col key={label} className="journal-cal-col-day" />
            ))}
            <col className="journal-cal-col-week" />
          </colgroup>
          <thead>
            <tr>
              {WEEKDAY_NAMES_SHORT.map((label) => (
                <th key={label} scope="col" className="journal-cal-weekday">
                  {label}
                </th>
              ))}
              <th scope="col" className="journal-cal-weekday">Total semanal</th>
            </tr>
          </thead>
          {calendar.weeks.map((week) => (
            <tbody key={week.startKey}>
              <tr>
                {week.days.map((day) => {
                  const tone = pnlTone(day.netCents)
                  const isPreviousMonth =
                    day.year < calendar.year || (day.year === calendar.year && day.month < calendar.month)
                  const countSuffix = day.tradeCount > 1 ? `, ${countLabel(day.tradeCount)}` : ''
                  return (
                    <td
                      key={day.dateKey}
                      className={`journal-cal-day${day.inMonth ? '' : ' is-outside'}${
                        day.dateKey === todayKey ? ' is-today' : ''
                      }`}
                      title={formatDayHeading(day)}
                      aria-current={day.dateKey === todayKey ? 'date' : undefined}
                    >
                      {day.inMonth ? null : (
                        <span className="sr-only">{isPreviousMonth ? 'Mes anterior, ' : 'Mes siguiente, '}</span>
                      )}
                      <span className="journal-cal-day-number">{day.day}</span>
                      {day.tradeCount > 0 ? (
                        <span className={`journal-cal-amount is-${tone}`}>
                          <span className="sr-only">
                            {TONE_WORDS[tone]} {formatSignedUsd(day.netCents)}
                            {countSuffix}
                          </span>
                          <span aria-hidden="true">{formatSignedUsd(day.netCents)}</span>
                        </span>
                      ) : null}
                    </td>
                  )
                })}
                <WeekTotalCell week={week} />
              </tr>
            </tbody>
          ))}
        </table>
      </div>

      {calendar.ignoredTradeCount > 0 ? (
        <p className="journal-cal-warning">
          {calendar.ignoredTradeCount === 1
            ? 'Se ignoró 1 operación con fecha o importe inválido.'
            : `Se ignoraron ${calendar.ignoredTradeCount} operaciones con fecha o importe inválido.`}
        </p>
      ) : null}
    </section>
  )
}
