export const journalOutcomes = {
  win: 'Win',
  loss: 'Loss',
  'be-win': 'BE - Win',
  'be-loss': 'BE - Loss',
} as const

export const journalInstruments = ['MNQ', 'NQ'] as const

export interface JournalScreenshot {
  path: string
  kind: string
}

export interface JournalTrade {
  id: string
  trade_date: string
  execution_time: string | null
  instrument: (typeof journalInstruments)[number]
  outcome: keyof typeof journalOutcomes
  pnl_usd: number
  risk_usd: number | null
  rr: number | null
  htf: string
  ltf: string
  emotions: string
  entries: string[]
  dol: string[]
  rating: string | null
  checklist: string[]
  screenshots: JournalScreenshot[]
}

export interface JournalOptions {
  entries: string[]
  dol: string[]
  rating: string[]
}

const entryIntervals = ['30s', '1m', '2m', '3m', '4m', '5m']

export const defaultJournalOptions: JournalOptions = {
  entries: [
    'Mech', 'CISD', '1m FVG reaction', '5m continuation', '15m continuation',
    ...entryIntervals.map((interval) => `${interval} IFVG`),
    ...entryIntervals.map((interval) => `${interval} CISD`),
  ],
  dol: [
    'HTF DOL', 'Previous day high', 'Previous day low', 'Equal highs', 'Equal lows',
    'Relative equal highs', 'Relative equal lows', 'London high', 'London low',
    '15m unfilled FVG', '4h unfilled FVG', '1h unfilled FVG', 'Asia high', 'Asia low',
  ],
  rating: ['A+', 'B+', 'B'],
}

export const journalOptionLabels: Record<keyof JournalOptions, string> = {
  entries: 'Entry',
  dol: 'DoL',
  rating: 'Rating',
}

export const journalChecklist = [
  ['risk', '¿Arriesgué más de lo que indica el plan?'],
  ['closed-early', '¿Cerré antes de tiempo?'],
  ['entered-early', '¿Entré antes de tiempo?'],
  ['nervous', '¿Estuve nervioso durante la operación?'],
  ['clear-context', '¿Había un HTF claro y un DoL limpio?'],
  ['feel-good', '¿Me siento bien con la operación, independientemente del resultado?'],
  ['repeat', '¿Tomaría esta operación 100 veces, sin importar el resultado?'],
  ['backtest', '¿Tomaría esta operación en backtest?'],
] as const

export const journalScreenshotKinds = [
  '15m', '1H', '4H', '5m', 'Ejecución 1–5m', 'Imagen general', 'SP500 — SMT / True Manipulation',
]

export const journalMoney = new Intl.NumberFormat('es', { style: 'currency', currency: 'USD' })

const weekdayFormatter = new Intl.DateTimeFormat('es', { weekday: 'long', timeZone: 'UTC' })

export function journalWeekday(date: string): string {
  return weekdayFormatter.format(new Date(`${date}T00:00:00Z`))
}

export function journalToday(): string {
  const local = new Date()
  const month = String(local.getMonth() + 1).padStart(2, '0')
  const day = String(local.getDate()).padStart(2, '0')
  return `${local.getFullYear()}-${month}-${day}`
}
