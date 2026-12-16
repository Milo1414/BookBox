import { useState } from 'react'
import { journalOptionLabels, type JournalOptions } from '../../lib/journal'

const categories = Object.keys(journalOptionLabels) as (keyof JournalOptions)[]

export function JournalOptionEditor({ options, onSave, onCancel }: {
  options: JournalOptions
  onSave: (options: JournalOptions) => Promise<void>
  onCancel: () => void
}) {
  const [draft, setDraft] = useState(options)
  const [category, setCategory] = useState<keyof JournalOptions>('entries')
  const [newOption, setNewOption] = useState('')
  const [dragged, setDragged] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const values = draft[category]

  function move(option: string, to: number) {
    const from = values.indexOf(option)
    if (from < 0 || to < 0 || to >= values.length || from === to) return
    const next = [...values]
    next.splice(from, 1)
    next.splice(to, 0, option)
    setDraft({ ...draft, [category]: next })
  }

  function addOption() {
    const name = newOption.trim()
    if (!name) return
    if (values.some((option) => option.toLowerCase() === name.toLowerCase())) {
      setError('Ya existe una opción con ese nombre.')
      return
    }
    setError('')
    setDraft({ ...draft, [category]: [...values, name] })
    setNewOption('')
  }

  async function save() {
    setBusy(true)
    setError('')
    try {
      await onSave(draft)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar las opciones.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="journal-panel">
      <h2>Opciones del journal</h2>
      <p className="muted">Agrega opciones y cambia su orden en el formulario y los filtros. Puedes arrastrarlas o usar las flechas.</p>
      <fieldset disabled={busy} className="journal-form-content">
        <label className="field">Campo
          <select value={category} onChange={(event) => {
            setCategory(event.target.value as keyof JournalOptions)
            setNewOption('')
            setError('')
          }}>
            {categories.map((key) => <option key={key} value={key}>{journalOptionLabels[key]}</option>)}
          </select>
        </label>
        <form className="journal-actions" onSubmit={(event) => { event.preventDefault(); addOption() }}>
          <label className="field">Nueva opción<input value={newOption} maxLength={80} onChange={(event) => setNewOption(event.target.value)} required /></label>
          <button className="btn btn-ghost">Agregar</button>
        </form>
        <ol className="journal-option-list">
          {values.map((option, index) => (
            <li
              key={option}
              draggable={!busy}
              onDragStart={(event) => {
                setDragged(option)
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('text/plain', option)
              }}
              onDragEnd={() => setDragged(null)}
              onDragOver={(event) => { if (dragged) event.preventDefault() }}
              onDrop={(event) => {
                event.preventDefault()
                if (dragged) move(dragged, index)
                setDragged(null)
              }}
            >
              <span>{option}</span>
              <button type="button" className="btn btn-ghost" aria-label={`Subir ${option}`} onClick={() => move(option, index - 1)} disabled={index === 0}>↑</button>
              <button type="button" className="btn btn-ghost" aria-label={`Bajar ${option}`} onClick={() => move(option, index + 1)} disabled={index === values.length - 1}>↓</button>
            </li>
          ))}
        </ol>
        <div className="journal-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancelar</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()}>{busy ? 'Guardando…' : 'Guardar opciones'}</button>
        </div>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  )
}
