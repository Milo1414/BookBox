import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  journalChecklist, journalInstruments, journalOutcomes, journalScreenshotKinds, journalToday,
  type JournalOptions, type JournalTrade,
} from '../../lib/journal'
import { TradeScreenshots } from './TradeScreenshots'
import { ConfirmDialog } from '../ConfirmDialog'

type ScreenshotFile = { file: File; kind: string }

interface TradeFormProps {
  trade: JournalTrade | null
  options: JournalOptions
  onSave: (trade: JournalTrade, files: ScreenshotFile[]) => Promise<void>
  onCancel: () => void
  onDelete?: () => Promise<void>
}

function toggle(values: string[], value: string): string[] {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
}

function MultipleOptions({ label, options, values, onChange }: {
  label: string
  options: string[]
  values: string[]
  onChange: (values: string[]) => void
}) {
  return (
    <fieldset className="journal-fieldset">
      <legend>{label}</legend>
      <div className="journal-choices">
        {[...new Set([...options, ...values])].map((option) => (
          <label key={option}>
            <input type="checkbox" checked={values.includes(option)} onChange={() => onChange(toggle(values, option))} />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function TradeForm({ trade, options, onSave, onCancel, onDelete }: TradeFormProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [id] = useState(() => trade?.id ?? crypto.randomUUID())
  const [entries, setEntries] = useState(trade?.entries ?? [])
  const [dol, setDol] = useState(trade?.dol ?? [])
  const [checklist, setChecklist] = useState(trade?.checklist ?? [])
  const [files, setFiles] = useState<ScreenshotFile[]>([])
  const [screenshotKind, setScreenshotKind] = useState(journalScreenshotKinds[0])
  const [busy, setBusy] = useState<'saving' | 'deleting' | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    heading.current?.focus()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || confirmDelete) return
    const fields = new FormData(event.currentTarget)
    const text = (name: string) => String(fields.get(name) ?? '').trim()
    const optionalNumber = (name: string) => text(name) === '' ? null : Number(text(name))
    setError('')
    setBusy('saving')
    try {
      await onSave({
        id,
        trade_date: text('date'),
        execution_time: text('time') || null,
        instrument: text('instrument') as JournalTrade['instrument'],
        outcome: text('outcome') as JournalTrade['outcome'],
        pnl_usd: Number(text('pnl')),
        risk_usd: optionalNumber('risk'),
        rr: optionalNumber('rr'),
        htf: text('htf'),
        ltf: text('ltf'),
        emotions: text('emotions'),
        entries, dol, checklist,
        rating: text('rating') || null,
        screenshots: trade?.screenshots ?? [],
      }, files)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la operación.')
    } finally {
      setBusy(null)
    }
  }

  async function removeTrade() {
    if (busy || !onDelete) return
    setConfirmDelete(false)
    setError('')
    setBusy('deleting')
    try {
      await onDelete()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la operación.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <form className="journal-panel journal-form" onSubmit={submit}>
      <h2 ref={heading} tabIndex={-1}>{trade ? 'Editar operación' : 'Nueva operación'}</h2>
      <fieldset disabled={busy !== null} className="journal-form-content">
        <div className="journal-grid">
          <label className="field">Fecha<input name="date" type="date" min="1000-01-01" max="9999-12-31"
            defaultValue={trade?.trade_date ?? journalToday()} required /></label>
          <label className="field">ToE (hora de ejecución)<input name="time" type="time" defaultValue={trade?.execution_time?.slice(0, 5) ?? ''} /></label>
          <label className="field">Par<select name="instrument" defaultValue={trade?.instrument ?? 'MNQ'}>
            {journalInstruments.map((instrument) => <option key={instrument}>{instrument}</option>)}
          </select></label>
          <label className="field">Resultado<select name="outcome" defaultValue={trade?.outcome ?? ''} required>
            <option value="" disabled>Seleccionar</option>
            {Object.entries(journalOutcomes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label className="field">P/L real (USD)<input name="pnl" type="number" step="0.01" min="-999999999.99" max="999999999.99" defaultValue={trade?.pnl_usd} placeholder="Ej.: -50.25" required /></label>
          <label className="field">Riesgo (USD)<input name="risk" type="number" step="0.01" min="0" max="999999999.99" defaultValue={trade?.risk_usd ?? ''} /></label>
          <label className="field">RR (1:x)<input name="rr" type="number" step="0.001" min="0" max="99999.999" defaultValue={trade?.rr ?? ''} placeholder="Ej.: 1.2" /></label>
          <label className="field">Rating<select name="rating" defaultValue={trade?.rating ?? ''}>
            <option value="">Sin rating</option>
            {[...new Set([...options.rating, ...(trade?.rating ? [trade.rating] : [])])].map((rating) => <option key={rating}>{rating}</option>)}
          </select></label>
        </div>
        <p className="muted">Ingresa un P/L negativo para pérdida, positivo para ganancia o 0 para break-even.</p>
        <MultipleOptions label="Entry" options={options.entries} values={entries} onChange={setEntries} />
        <MultipleOptions label="DoL (objetivo)" options={options.dol} values={dol} onChange={setDol} />
        <div className="journal-grid">
          <label className="field">Análisis HTF<textarea name="htf" rows={3} defaultValue={trade?.htf} /></label>
          <label className="field">Análisis LTF<textarea name="ltf" rows={3} defaultValue={trade?.ltf} /></label>
          <label className="field">Emociones<textarea name="emotions" rows={3} defaultValue={trade?.emotions} /></label>
        </div>
        <fieldset className="journal-fieldset">
          <legend>Checklist</legend>
          <div className="journal-checklist">
            {journalChecklist.map(([key, label]) => (
              <label key={key}>
                <input type="checkbox" checked={checklist.includes(key)} onChange={() => setChecklist(toggle(checklist, key))} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="journal-fieldset">
          <legend>Capturas</legend>
          <div className="journal-grid">
            <label className="field">Tipo de captura<select value={screenshotKind} onChange={(event) => setScreenshotKind(event.target.value)}>
              {journalScreenshotKinds.map((kind) => <option key={kind}>{kind}</option>)}
            </select></label>
            <label className="field">Adjuntar imágenes<input
              type="file" accept="image/png,image/jpeg,image/webp" multiple
              onChange={(event) => {
                const picked = Array.from(event.currentTarget.files ?? [])
                setFiles((current) => [...current, ...picked.map((file) => ({ file, kind: screenshotKind }))])
                event.currentTarget.value = ''
              }}
            /></label>
          </div>
          {files.length > 0 && <ul>{files.map(({ file, kind }, index) => (
            <li key={`${file.name}-${index}`}>
              {kind}: {file.name}{' '}
              <button type="button" className="btn btn-ghost" onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}>Quitar adjunto</button>
            </li>
          ))}</ul>}
          {trade && <TradeScreenshots screenshots={trade.screenshots} />}
        </fieldset>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="journal-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy !== null}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={busy !== null}>{busy === 'saving' ? 'Guardando…' : 'Guardar operación'}</button>
        {onDelete && <button type="button" className="btn btn-danger-ghost journal-delete-trade" disabled={busy !== null}
          onClick={() => setConfirmDelete(true)}>{busy === 'deleting' ? 'Eliminando…' : 'Eliminar operación'}</button>}
      </div>
      {confirmDelete && <ConfirmDialog title="Eliminar operación"
        text="La operación se quitará del journal y del calendario. Esta acción no se puede deshacer."
        confirmLabel="Eliminar" onConfirm={() => void removeTrade()} onCancel={() => setConfirmDelete(false)} />}
    </form>
  )
}
