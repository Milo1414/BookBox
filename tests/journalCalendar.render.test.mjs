import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

let JournalCalendar

async function loadComponent() {
  if (JournalCalendar) return JournalCalendar
  const server = await createServer({
    root: process.cwd(),
    appType: 'custom',
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true },
  })
  try {
    const mod = await server.ssrLoadModule('/src/components/journal/JournalCalendar.tsx')
    JournalCalendar = mod.JournalCalendar
    return JournalCalendar
  } finally {
    await server.close()
  }
}

function currentMonthKey() {
  const now = new Date()
  return {
    year: now.getFullYear(),
    month: String(now.getMonth() + 1).padStart(2, '0'),
  }
}

function dateKey(year, month, day) {
  return `${year}-${month}-${String(day).padStart(2, '0')}`
}

function nextMonth(year, monthNumber) {
  return monthNumber === 12 ? { year: year + 1, month: '01' } : { year, month: String(monthNumber + 1).padStart(2, '0') }
}

test('renders daily, weekly and monthly nets with explicit signs', async () => {
  const Component = await loadComponent()
  const { year, month } = currentMonthKey()
  const next = nextMonth(year, Number(month))
  const html = renderToStaticMarkup(
    createElement(Component, {
      trades: [
        { trade_date: dateKey(year, month, 10), pnl_usd: 100.1 },
        { trade_date: dateKey(year, month, 10), pnl_usd: 25.4 },
        { trade_date: dateKey(year, month, 11), pnl_usd: -40.5 },
        // Spillover trade in a day belonging to the next month's first or last week.
        { trade_date: dateKey(next.year, next.month, 1), pnl_usd: 15 },
      ],
    }),
  )

  // Same-day trades sum in cents: 100.10 + 25.40 = +125.50.
  assert.match(html, /\+\$125\.50/)
  assert.match(html, /-\$40\.50/)
  assert.match(html, /Semana completa/)
  assert.match(html, /Total del mes/)
  assert.match(html, /Solo operaciones con fecha en /)
  assert.match(html, /\+\$85\.00/)
  assert.match(html, /Ganancia neta/)
})

test('renders a distinct empty state and break-even state', async () => {
  const Component = await loadComponent()
  const { year, month } = currentMonthKey()
  const dayA = dateKey(year, month, 12)
  const dayB = dateKey(year, month, 13)

  const emptyHtml = renderToStaticMarkup(createElement(Component, { trades: [] }))
  assert.match(emptyHtml, /Todavía no hay operaciones registradas\./)
  assert.match(emptyHtml, /\$0\.00/)
  assert.doesNotMatch(emptyHtml, /Mes en equilibrio/)

  const breakEvenHtml = renderToStaticMarkup(
    createElement(Component, {
      trades: [
        { trade_date: dayA, pnl_usd: 42.42 },
        { trade_date: dayB, pnl_usd: -42.42 },
      ],
    }),
  )
  assert.match(breakEvenHtml, /Mes en equilibrio/)
  assert.match(breakEvenHtml, /En equilibrio/)
  assert.match(breakEvenHtml, /\$0\.00/)
  assert.doesNotMatch(breakEvenHtml, /Todavía no hay operaciones registradas\./)
})
