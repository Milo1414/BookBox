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

function weekdayPair(year, month) {
  // Pick a Monday and Tuesday so the fixture also works when run in a different month.
  const day = 1 + (8 - new Date(year, Number(month) - 1, 1).getDay()) % 7
  return [dateKey(year, month, day), dateKey(year, month, day + 1)]
}

test('renders daily, weekly and monthly nets with explicit signs', async () => {
  const Component = await loadComponent()
  const { year, month } = currentMonthKey()
  const [dayA, dayB] = weekdayPair(year, month)
  const html = renderToStaticMarkup(
    createElement(Component, {
      trades: [
        { trade_date: dayA, pnl_usd: 100.1 },
        { trade_date: dayA, pnl_usd: 25.4 },
        { trade_date: dayB, pnl_usd: -40.5 },
      ],
    }),
  )

  // Same-day trades sum in cents: 100.10 + 25.40 = +125.50.
  assert.match(html, /\+\$125\.50/)
  assert.match(html, /-\$40\.50/)
  assert.match(html, /<th[^>]+>Total semanal<\/th>/)
  assert.doesNotMatch(html, /<th[^>]+>(sáb|dom)<\/th>/)
  assert.match(html, /Total del mes/)
  assert.match(html, /Solo operaciones de lunes a viernes en /)
  assert.match(html, /\+\$85\.00/)
  assert.match(html, /Ganancia neta/)
  assert.match(html, /journal-cal-week-total is-week-positive/)
})

test('renders a distinct empty state and break-even state', async () => {
  const Component = await loadComponent()
  const { year, month } = currentMonthKey()
  const [dayA, dayB] = weekdayPair(year, month)

  const emptyHtml = renderToStaticMarkup(createElement(Component, { trades: [] }))
  assert.match(emptyHtml, /journal-cal-total-status is-zero">Sin operaciones/)
  assert.match(emptyHtml, /\$0\.00/)
  assert.doesNotMatch(emptyHtml, /En equilibrio/)
  assert.doesNotMatch(emptyHtml, /Todavía no hay operaciones registradas\./)
  assert.doesNotMatch(emptyHtml, /journal-cal-footer|journal-cal-outcome|journal-cal-legend/)
  assert.doesNotMatch(emptyHtml, /is-week-positive|is-week-negative/)

  const breakEvenHtml = renderToStaticMarkup(
    createElement(Component, {
      trades: [
        { trade_date: dayA, pnl_usd: 42.42 },
        { trade_date: dayB, pnl_usd: -42.42 },
      ],
    }),
  )
  assert.match(breakEvenHtml, /journal-cal-total-status is-zero">En equilibrio/)
  assert.match(breakEvenHtml, /\$0\.00/)
  assert.match(breakEvenHtml, /journal-cal-week-total is-week-negative/)
  assert.doesNotMatch(breakEvenHtml, /Mes en equilibrio/)
  assert.doesNotMatch(breakEvenHtml, /Todavía no hay operaciones registradas\./)
  assert.doesNotMatch(breakEvenHtml, /journal-cal-footer|journal-cal-outcome|journal-cal-legend/)
})

test('orders month navigation, capitalizes month options and keeps the total above the calendar', async () => {
  const Component = await loadComponent()
  const html = renderToStaticMarkup(createElement(Component, { trades: [] }))

  assert.match(html, /<option value="1"[^>]*>Enero<\/option>/)
  assert.match(html, /<option value="12"[^>]*>Diciembre<\/option>/)
  assert.doesNotMatch(html, /<option value="1"[^>]*>enero<\/option>/)

  const previous = html.indexOf('aria-label="Mes anterior"')
  const next = html.indexOf('aria-label="Mes siguiente"')
  const today = html.indexOf('>Mes actual<')
  assert.ok(previous !== -1 && next !== -1 && today !== -1)
  assert.ok(previous < next)
  assert.ok(next < today)

  assert.match(html, /<div class="journal-cal-controls">[\s\S]*?<div class="journal-cal-jump"[\s\S]*?<div class="journal-cal-total">/)
  assert.ok(html.indexOf('Total del mes') < html.indexOf('journal-cal-grid-wrap'))
  assert.ok(html.indexOf('Total del mes') < html.indexOf('<table'))
  assert.doesNotMatch(html, /journal-cal-scroll-hint/)
})

test('keeps the invalid-data warning without a visible footer', async () => {
  const Component = await loadComponent()
  const html = renderToStaticMarkup(createElement(Component, {
    trades: [{ trade_date: '2026-02-30', pnl_usd: 10 }],
  }))

  assert.match(html, /journal-cal-warning">Se ignoró 1 operación con fecha o importe inválido\.<\/p>/)
  assert.doesNotMatch(html, /journal-cal-footer|journal-cal-outcome|journal-cal-legend/)
})
