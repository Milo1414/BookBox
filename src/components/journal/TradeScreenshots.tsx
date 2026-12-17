import { useEffect, useId, useRef, useState } from 'react'
import type { JournalScreenshot } from '../../lib/journal'
import { getJournalScreenshotUrl } from '../../services/journal'

function screenshotLabel(kind: string) {
  if (kind === '1H' || kind === '4H') return `Foto High Time Frame · ${kind}`
  return `Foto · ${kind}`
}

export function TradeScreenshots({ screenshots }: { screenshots: JournalScreenshot[] }) {
  const [selected, setSelected] = useState<number | null>(null)
  if (!screenshots.length) return null

  return (
    <div className="journal-screenshots" role="group" aria-label="Capturas de la operación">
      {screenshots.map((shot, index) => (
        <button className="btn btn-ghost journal-screenshot" type="button" key={shot.path}
          aria-haspopup="dialog" onClick={() => setSelected(index)}>
          {screenshotLabel(shot.kind)}
        </button>
      ))}
      {selected !== null && <ScreenshotDialog screenshots={screenshots} initialIndex={selected}
        onClose={() => setSelected(null)} />}
    </div>
  )
}

function ScreenshotDialog({ screenshots, initialIndex, onClose }: {
  screenshots: JournalScreenshot[]
  initialIndex: number
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [{ index, visited }, setGallery] = useState(() => ({
    index: initialIndex,
    visited: new Set([initialIndex]),
  }))
  const total = screenshots.length
  const title = screenshotLabel(screenshots[index].kind)

  function move(offset: number) {
    setGallery((current) => {
      const nextIndex = (current.index + offset + total) % total
      return { index: nextIndex, visited: new Set([...current.visited, nextIndex]) }
    })
  }

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  return (
    <dialog className="journal-screenshot-dialog" ref={dialog} aria-labelledby={titleId} onClose={onClose}
      onKeyDown={(event) => {
        if (total < 2 || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
        event.preventDefault()
        move(event.key === 'ArrowLeft' ? -1 : 1)
      }}>
      <header className="journal-header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="btn btn-ghost" onClick={() => dialog.current?.close()}>Cerrar</button>
      </header>
      {total > 1 && <div className="journal-actions journal-gallery-nav" role="group" aria-label="Navegación de capturas">
        <button type="button" className="btn btn-ghost" aria-label="Foto anterior" onClick={() => move(-1)}>←</button>
        <span aria-live="polite">{index + 1} de {total}</span>
        <button type="button" className="btn btn-ghost" aria-label="Foto siguiente" onClick={() => move(1)}>→</button>
      </div>}
      {screenshots.map((shot, shotIndex) => visited.has(shotIndex) && (
        <div className="journal-screenshot-preview" key={shot.path} hidden={shotIndex !== index}>
          <ScreenshotPreview path={shot.path} title={screenshotLabel(shot.kind)} />
        </div>
      ))}
    </dialog>
  )
}

function ScreenshotPreview({ path, title }: { path: string; title: string }) {
  const [attempt, setAttempt] = useState(0)
  const [preview, setPreview] = useState<{ url: string; loaded: boolean } | 'error' | null>(null)

  useEffect(() => {
    let active = true
    void getJournalScreenshotUrl(path).then(
      (url) => { if (active) setPreview({ url, loaded: false }) },
      () => { if (active) setPreview('error') },
    )
    return () => { active = false }
  }, [path, attempt])

  if (preview === 'error') return (
    <div className="journal-actions">
      <p role="alert">No se pudo abrir la captura.</p>
      <button type="button" className="btn btn-ghost" onClick={() => {
        setPreview(null)
        setAttempt((value) => value + 1)
      }}>Reintentar</button>
    </div>
  )

  return (
    <>
      {!preview?.loaded && <p role="status">Cargando captura…</p>}
      {preview && <img className="journal-preview" src={preview.url} alt={title}
        onLoad={() => setPreview({ ...preview, loaded: true })}
        onError={() => setPreview('error')} />}
      {preview?.loaded && <a href={preview.url} target="_blank" rel="noreferrer">Abrir imagen completa</a>}
    </>
  )
}
