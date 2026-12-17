import type { ReactNode } from 'react'
import { navigate } from '../../lib/routing'
import { IconChart, IconLibrary } from '../Icons'
import './journal.css'

export function JournalShell({ children }: { children: ReactNode }) {
  return (
    <div className="milo-shell">
      <aside className="milo-sidebar">
        <div className="milo-brand"><span aria-hidden="true">M</span> Milo OS</div>
        <nav aria-label="Principal">
          <a href="/" aria-current="page"><IconChart className="icon" /> Journal</a>
          <a href="/bookbox" onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            navigate('/bookbox')
          }}><IconLibrary className="icon" /> BookBox</a>
        </nav>
      </aside>
      <main className="milo-main">{children}</main>
    </div>
  )
}
