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
  monthOutcome,
  pnlTone,
  shiftMonth,
  WEEKDAY_NAMES_SHORT,
  type CalendarWeek,
  type JournalTrade,
  type MonthCalendar,
  type MonthOutcome,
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

function countLabel(count: number): string {
  return count === 1 ? '1 operación' : `${count} operaciones`
}

function outcomeMessage(outcome: MonthOutcome, calendar: MonthCalendar, monthSentence: string): string {
  if (outcome === 'empty') {
    return calendar.allTradeCount === 0
      ? 'Todavía no hay operaciones registradas.'
      : `Sin operaciones en ${monthSentence}. Selecciona otro mes.`
  }
  if (outcome === 'break-even') {
    return `Mes en equilibrio: hay ${countLabel(calendar.monthTradeCount)} en ${monthSentence} y el neto es $0.00.`
  }
  return `${countLabel(calendar.monthTradeCount)} en ${monthSentence}.`
}

function WeekTotalRow({ week }: { week: CalendarWeek }) {
  const tone = pnlTone(week.netCents)
  const spoken = week.tradeCount === 0 ? 'Sin operaciones' : TONE_WORDS[tone]
  return (
    <tr className="journal-cal-week-total">
      <td colSpan={7}>
        <div className="journal-cal-week-row">
          <span className="journal-cal-week-label">Semana completa {formatWeekRange(week.startKey, week.endKey)}</span>
          <span className={`journal-cal-week-amount is-${tone}`}>
            <span className="sr-only">
              {spoken}, {formatSignedUsd(week.netCents)}
            </span>
            <span aria-hidden="true">{formatSignedUsd(week.netCents)}</span>
          </span>
        </div>
      </td>
    </tr>
  )
}

export function JournalCalendar({ trades }: JournalCalendarProps) {
  const [view, setView] = useState(currentMonth)
  const calendar = useMemo(() => buildMonthCalendar(trades, view.year, view.month), [trades, view.year, view.month])
  const now = currentMonth()
  const todayKey = localDateKey(new Date())
  const monthTitle = formatMonthTitle(calendar)
  const monthSentence = formatMonthSentence(calendar)
  const outcome = monthOutcome(calendar)
  const monthTone = pnlTone(calendar.monthNetCents)
  const isCurrentMonth = view.year === now.year && view.month === now.month

  return (
    <section className="journal-calendar" aria-labelledby="journal-calendar-heading">
      <header className="journal-cal-header">
        <div className="journal-cal-heading-copy">
          <p className="eyebrow">Diario de trading</p>
          <h2 id="journal-calendar-heading" className="journal-cal-title">
            {monthTitle}
          </h2>
          <p className="journal-cal-caption">
            Resultado realizado por día, en USD. Las semanas van de lunes a domingo completos e incluyen días de los
            meses vecinos.
          </p>
        </div>
        <div className="journal-cal-nav-group" role="group" aria-label="Navegación por mes">
          <button
            type="button"
            className="journal-cal-nav"
            aria-label="Mes anterior"
            onClick={() => setView((current) => shiftMonth(current, -1))}
          >
            <IconChevron className="icon journal-cal-chevron is-previous" />
          </button>
          <button
            type="button"
            className="journal-cal-today"
            onClick={() => setView(currentMonth())}
            disabled={isCurrentMonth}
          >
            Mes actual
          </button>
          <button
            type="button"
            className="journal-cal-nav"
            aria-label="Mes siguiente"
            onClick={() => setView((current) => shiftMonth(current, 1))}
          >
            <IconChevron className="icon" />
          </button>
        </div>
      </header>

      <div className="journal-cal-scroll" role="region" aria-label={`Calendario de ${monthTitle}`} tabIndex={0}>
        <table className="journal-cal-grid">
          <caption className="sr-only">
            Resultado diario de {monthTitle}. Semanas completas de lunes a domingo, con días de los meses vecinos
            cuando corresponde.
          </caption>
          <thead>
            <tr>
              {WEEKDAY_NAMES_SHORT.map((label) => (
                <th key={label} scope="col" className="journal-cal-weekday">
                  {label}
                </th>
              ))}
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
              </tr>
              <WeekTotalRow week={week} />
            </tbody>
          ))}
        </table>
      </div>
      <p className="journal-cal-scroll-hint">Si el mes no cabe completo, desplaza el calendario hacia los lados.</p>

      <footer className="journal-cal-footer">
        <div className="journal-cal-total">
          <div className="journal-cal-total-copy">
            <p className="journal-cal-total-label">Total del mes</p>
            <p className="journal-cal-total-hint">Solo operaciones con fecha en {monthSentence}.</p>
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

        <p className={`journal-cal-outcome is-${outcome}`} aria-live="polite">
          {outcomeMessage(outcome, calendar, monthSentence)}
        </p>

        {calendar.ignoredTradeCount > 0 ? (
          <p className="journal-cal-warning">
            {calendar.ignoredTradeCount === 1
              ? 'Se ignoró 1 operación con fecha o importe inválido.'
              : `Se ignoraron ${calendar.ignoredTradeCount} operaciones con fecha o importe inválido.`}
          </p>
        ) : null}

        <ul className="journal-cal-legend" aria-label="Referencias de color">
          <li>
            <span className="journal-cal-dot is-positive" aria-hidden="true" />
            Ganancia
          </li>
          <li>
            <span className="journal-cal-dot is-negative" aria-hidden="true" />
            Pérdida
          </li>
          <li>
            <span className="journal-cal-dot is-zero" aria-hidden="true" />
            Sin cambios
          </li>
        </ul>
      </footer>
    </section>
  )
}
