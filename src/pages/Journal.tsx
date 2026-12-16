import { useEffect, useState } from 'react'
import { LoginModal } from '../components/LoginModal'
import { JournalCalendar } from '../components/journal/JournalCalendar'
import { JournalOptionEditor } from '../components/journal/JournalOptionEditor'
import { TradeForm } from '../components/journal/TradeForm'
import { useAuth } from '../context/AuthContext'
import {
  defaultJournalOptions, journalInstruments, journalMoney, journalOutcomes, journalWeekday,
  type JournalOptions, type JournalTrade,
} from '../lib/journal'
import { getJournalOptions, listJournalTrades, saveJournalOptions, saveJournalTrade } from '../services/journal'
import '../components/journal/journal.css'

export function Journal() {
  const { configured, user } = useAuth()
  const [login, setLogin] = useState(false)

  if (configured && user) return <PrivateJournal key={user.id} userId={user.id} />

  return (
    <div className="page journal">
      <h1>Journal de trading</h1>
      <div className="empty-state">
        <p>{configured ? 'Inicia sesión para ver tu journal privado.' : 'Configura Supabase para usar el journal.'}</p>
        {configured && <button type="button" className="btn btn-primary" onClick={() => setLogin(true)}>Ingresar</button>}
      </div>
      {login && <LoginModal onClose={() => setLogin(false)} />}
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
    <div className="page journal">
      <header className="journal-header">
        <div><h1>Journal de trading</h1><p className="muted">Operaciones y P/L realizado en USD.</p></div>
        {status === 'ready' && editing === undefined && <button type="button" className="btn btn-primary" onClick={() => {
          setView('trades')
          setEditing(null)
        }}>Nueva operación</button>}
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
        onSave={async (trade, files) => {
          const saved = await saveJournalTrade(userId, trade, files)
          setTrades((current) => [...current.filter((row) => row.id !== saved.id), saved]
            .sort((a, b) => b.trade_date.localeCompare(a.trade_date) || (b.execution_time ?? '').localeCompare(a.execution_time ?? '')))
          setEditing(undefined)
        }}
      />}
      {status === 'ready' && editing === undefined && <>
        <nav className="journal-actions" aria-label="Vistas del journal">
          {([['trades', 'Operaciones'], ['calendar', 'Calendario'], ['options', 'Opciones']] as const).map(([key, label]) => (
            <button key={key} type="button" className={`btn ${view === key ? 'btn-primary' : 'btn-ghost'}`}
              aria-pressed={view === key} onClick={() => setView(key)}>{label}</button>
          ))}
        </nav>
        {view === 'calendar' && <JournalCalendar trades={trades} />}
        {view === 'options' && <JournalOptionEditor options={options} onCancel={() => setView('trades')} onSave={async (next) => {
          setOptions(await saveJournalOptions(userId, next))
          setView('trades')
        }} />}
        {view === 'trades' && <section className="journal-panel">
          <h2>Operaciones</h2>
          <div className="journal-grid">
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
            : <div className="journal-table-wrap"><table className="journal-table">
              <thead><tr>{['Fecha', 'Par', 'Resultado', 'P/L', 'RR', 'Entry', 'DoL', 'Rating', ''].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{visibleTrades.map((trade) => (
                <tr key={trade.id}>
                  <td><time dateTime={trade.trade_date}>{trade.trade_date.split('-').reverse().join('/')}</time>
                    <small>{journalWeekday(trade.trade_date)}{trade.execution_time && ` · ${trade.execution_time.slice(0, 5)}`}</small>
                  </td>
                  <td>{trade.instrument}</td>
                  <td>{journalOutcomes[trade.outcome]}</td>
                  <td>{journalMoney.format(trade.pnl_usd)}</td>
                  <td>{trade.rr === null ? '—' : `1:${trade.rr}`}</td>
                  <td>{trade.entries.join(', ') || '—'}</td>
                  <td>{trade.dol.join(', ') || '—'}</td>
                  <td>{trade.rating || '—'}</td>
                  <td><button type="button" className="btn btn-ghost" onClick={() => setEditing(trade)}>Ver / editar</button></td>
                </tr>
              ))}</tbody>
            </table></div>}
        </section>}
      </>}
    </div>
  )
}
