import { useEffect, useState } from 'react'
import { LoginModal } from '../components/LoginModal'
import { JournalCalendar } from '../components/journal/JournalCalendar'
import { JournalOptionEditor } from '../components/journal/JournalOptionEditor'
import { TradeForm } from '../components/journal/TradeForm'
import { TradeScreenshots } from '../components/journal/TradeScreenshots'
import { formatSignedUsd, pnlTone } from '../components/journal/calendarModel'
import { useAuth } from '../context/AuthContext'
import {
  defaultJournalOptions, journalInstruments, journalMoney, journalOutcomes, journalWeekday,
  type JournalOptions, type JournalTrade,
} from '../lib/journal'
import { deleteJournalTrade, getJournalOptions, listJournalTrades, saveJournalOptions, saveJournalTrade } from '../services/journal'

export function Journal() {
  const { configured, user } = useAuth()
  const [login, setLogin] = useState(false)

  if (configured && user) return <PrivateJournal key={user.id} userId={user.id} />

  return (
    <div className="journal">
      <h1>Journal de trading</h1>
      <div className="journal-panel journal-sign-in">
        <p>{configured ? 'Inicia sesión para ver tu journal privado.' : 'Configura Supabase para usar el journal.'}</p>
        {configured && <button type="button" className="btn btn-primary" onClick={() => setLogin(true)}>Ingresar</button>}
      </div>
      {login && <LoginModal description="Ingresa para acceder a tu journal privado." onClose={() => setLogin(false)} />}
    </div>
  )
}

type FilterKey = 'instrument' | 'outcome' | 'entry' | 'dol' | 'rating' | 'time' | 'date'
type JournalView = 'trades' | 'calendar' | 'options'

function PrivateJournal({ userId }: { userId: string }) {
  const [trades, setTrades] = useState<JournalTrade[]>([])
  const [options, setOptions] = useState<JournalOptions>(defaultJournalOptions)
  const [filters, setFilters] = useState<Partial<Record<FilterKey, string>>>({})
  const [view, setView] = useState<JournalView>('trades')
  const [editing, setEditing] = useState<JournalTrade | null | undefined>()
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    let active = true
    void Promise.all([listJournalTrades(userId), getJournalOptions(userId)]).then(([rows, savedOptions]) => {
      if (!active) return
      setTrades(rows)
      setOptions(savedOptions ?? defaultJournalOptions)
      setStatus('ready')
    }).catch(() => {
      if (active) setStatus('error')
    })
    return () => { active = false }
  }, [userId, attempt])

  const visibleTrades = trades.filter((trade) => (
    (!filters.instrument || trade.instrument === filters.instrument) &&
    (!filters.outcome || trade.outcome === filters.outcome) &&
    (!filters.entry || trade.entries.includes(filters.entry)) &&
    (!filters.dol || trade.dol.includes(filters.dol)) &&
    (!filters.rating || trade.rating === filters.rating) &&
    (!filters.time || trade.execution_time?.slice(0, 2) === filters.time) &&
    (!filters.date || trade.trade_date === filters.date)
  ))

  function filterSelect(key: FilterKey, label: string, choices: [string, string][]) {
    return (
      <label className="field">
        {label}
        <select value={filters[key] ?? ''} onChange={(event) => setFilters({ ...filters, [key]: event.target.value })}>
          <option value="">Todos</option>
          {choices.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
      </label>
    )
  }

  return (
    <div className={`journal${view === 'calendar' ? ' journal-calendar-view' : ''}`}>
      <header className="journal-header">
        <div><h1>Journal de trading</h1><p className="muted">Operaciones y P/L realizado en USD.</p></div>
      </header>
      {status === 'loading' && <p role="status">Cargando journal…</p>}
      {status === 'error' && <div className="journal-panel">
        <p role="alert">No se pudo cargar el journal. Verifica la conexión y que la migración del journal esté aplicada en Supabase.</p>
        <button type="button" className="btn btn-ghost" onClick={() => {
          setStatus('loading')
          setAttempt((value) => value + 1)
        }}>Reintentar</button>
      </div>}
      {status === 'ready' && editing !== undefined && <TradeForm
        key={editing?.id ?? 'new'}
        trade={editing}
        options={options}
        onCancel={() => setEditing(undefined)}
        onDelete={editing ? async () => {
          await deleteJournalTrade(userId, editing.id)
          setTrades((current) => current.filter((trade) => trade.id !== editing.id))
          setEditing(undefined)
        } : undefined}
        onSave={async (trade, files) => {
          const saved = await saveJournalTrade(userId, trade, files, editing !== null)
          setTrades((current) => [...current.filter((row) => row.id !== saved.id), saved]
            .sort((a, b) => b.trade_date.localeCompare(a.trade_date) || (b.execution_time ?? '').localeCompare(a.execution_time ?? '')))
          setEditing(undefined)
        }}
      />}
      {status === 'ready' && editing === undefined && <>
        <div className="journal-toolbar">
          <nav className="journal-actions journal-views" aria-label="Vistas del journal">
            {([['trades', 'Operaciones'], ['calendar', 'Calendario'], ['options', 'Opciones']] as const).map(([key, label]) => (
              <button key={key} type="button" className={`btn ${view === key ? 'btn-primary' : 'btn-ghost'}`}
                aria-pressed={view === key} onClick={() => setView(key)}>{label}</button>
            ))}
          </nav>
          <button type="button" className="btn btn-primary journal-new-trade" onClick={() => {
            setView('trades')
            setEditing(null)
          }}>Nueva operación</button>
        </div>
        {view === 'calendar' && <JournalCalendar trades={trades} />}
        {view === 'options' && <JournalOptionEditor options={options} onCancel={() => setView('trades')} onSave={async (next) => {
          setOptions(await saveJournalOptions(userId, next))
          setView('trades')
        }} />}
        {view === 'trades' && <section className="journal-panel">
          <h2>Operaciones</h2>
          <div className="journal-grid journal-filters">
            {filterSelect('instrument', 'Par', journalInstruments.map((value) => [value, value]))}
            {filterSelect('outcome', 'Resultado', Object.entries(journalOutcomes))}
            {filterSelect('entry', 'Entry', options.entries.map((value) => [value, value]))}
            {filterSelect('dol', 'DoL', options.dol.map((value) => [value, value]))}
            {filterSelect('rating', 'Rating', options.rating.map((value) => [value, value]))}
            {filterSelect('time', 'Hora de ejecución', Array.from(new Set(
              trades.flatMap((trade) => trade.execution_time ? [trade.execution_time.slice(0, 2)] : []),
            )).sort().map((hour) => [hour, `${hour}:00–${hour}:59`]))}
            <label className="field">
              Fecha
              <input type="date" value={filters.date ?? ''} onChange={(event) => setFilters({ ...filters, date: event.target.value })} />
            </label>
            <button type="button" className="btn btn-ghost" onClick={() => setFilters({})}>Limpiar filtros</button>
          </div>
          <p className="journal-summary">
            {visibleTrades.length} {visibleTrades.length === 1 ? 'operación' : 'operaciones'} · P/L de la selección:{' '}
            <strong>{journalMoney.format(visibleTrades.reduce((cents, trade) => cents + Math.round(trade.pnl_usd * 100), 0) / 100)}</strong>
          </p>
          {visibleTrades.length > 0 && <p className="muted">{Object.entries(journalOutcomes).map(([key, label]) => (
            `${label}: ${visibleTrades.filter((trade) => trade.outcome === key).length}`
          )).join(' · ')}</p>}
          {visibleTrades.length === 0 ? <p className="muted">{trades.length === 0 ? 'Todavía no hay operaciones.' : 'No hay operaciones con esos filtros.'}</p>
            : <ul className="journal-trades">{visibleTrades.map((trade) => {
              const cents = Math.round(trade.pnl_usd * 100)
              return (
                <li key={trade.id} className="journal-trade">
                  <header className="journal-header">
                    <div>
                      <h3>{trade.instrument} <span className="journal-outcome">{journalOutcomes[trade.outcome]}</span></h3>
                      <p className="muted">
                        <time dateTime={trade.trade_date}>{journalWeekday(trade.trade_date)} · {trade.trade_date.split('-').reverse().join('/')}</time>
                        {trade.execution_time && ` · ${trade.execution_time.slice(0, 5)}`}
                      </p>
                    </div>
                    <strong className={`journal-pnl is-${pnlTone(cents)}`}>{formatSignedUsd(cents)}</strong>
                  </header>
                  <dl className="journal-trade-details">
                    {trade.rr !== null && <div><dt>RR</dt><dd>1:{trade.rr}</dd></div>}
                    {trade.entries.length > 0 && <div><dt>Entry</dt><dd>{trade.entries.join(', ')}</dd></div>}
                    {trade.dol.length > 0 && <div><dt>DoL</dt><dd>{trade.dol.join(', ')}</dd></div>}
                    {trade.rating && <div><dt>Rating</dt><dd>{trade.rating}</dd></div>}
                  </dl>
                  <div className="journal-header">
                    {trade.screenshots.length > 0
                      ? <TradeScreenshots screenshots={trade.screenshots} />
                      : <span className="muted">Sin capturas</span>}
                    <button type="button" className="btn btn-ghost" onClick={() => setEditing(trade)}>Ver / editar</button>
                  </div>
                </li>
              )
            })}</ul>}
        </section>}
      </>}
    </div>
  )
}
