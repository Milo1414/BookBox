import type { JournalOptions, JournalScreenshot, JournalTrade } from '../lib/journal'
import { supabase } from '../lib/supabase'

const SCREENSHOT_BUCKET = 'journal-screenshots'
const SCREENSHOT_URL_SECONDS = 300
const MAX_SCREENSHOT_INPUT_BYTES = 25 * 1024 * 1024
const MAX_SCREENSHOT_UPLOAD_BYTES = 5 * 1024 * 1024
const TARGET_SCREENSHOT_BYTES = 500 * 1024
const MAX_SCREENSHOT_DIMENSION = 3200
const TRADE_PAGE_SIZE = 250
const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

const TRADE_COLUMNS =
  'id, trade_date, execution_time, instrument, outcome, pnl_usd, risk_usd, rr, htf, ltf, emotions, entries, dol, rating, checklist, screenshots'

function requireClient() {
  if (!supabase) throw new Error('Supabase no está configurado.')
  return supabase
}

export async function listJournalTrades(userId: string): Promise<JournalTrade[]> {
  const client = requireClient()
  const trades: JournalTrade[] = []
  let cursor: JournalTrade | undefined

  for (;;) {
    let query = client
      .from('journal_trades')
      .select(TRADE_COLUMNS)
      .eq('user_id', userId)
      .order('trade_date', { ascending: false })
      .order('id', { ascending: false })
      .limit(TRADE_PAGE_SIZE)

    if (cursor) {
      // Advance even when PostgREST returns fewer rows than the requested limit.
      const { trade_date, id } = cursor
      query = query.or(`trade_date.lt.${trade_date},and(trade_date.eq.${trade_date},id.lt.${id})`)
    }

    const { data, error } = await query.returns<JournalTrade[]>()
    if (error) throw new Error('No se pudieron cargar las operaciones del diario.', { cause: error })
    if (!data?.length) return trades
    trades.push(...data)
    cursor = data[data.length - 1]
  }
}

async function compressScreenshot(file: File): Promise<Blob> {
  if (!file.size || file.size > MAX_SCREENSHOT_INPUT_BYTES) {
    throw new Error(`La captura «${file.name}» está vacía o supera los 25 MB.`)
  }
  if (file.type && (!file.type.startsWith('image/') || file.type === 'image/svg+xml')) {
    throw new Error(`«${file.name}» no es una captura compatible. Usa PNG, JPG o WebP.`)
  }

  const image = await createImageBitmap(file).catch((cause: unknown) => {
    throw new Error(`No se pudo abrir la captura «${file.name}». Usa PNG, JPG o WebP.`, { cause })
  })
  const canvas = document.createElement('canvas')
  try {
    const scale = Math.min(1, MAX_SCREENSHOT_DIMENSION / Math.max(image.width, image.height))
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('El navegador no pudo preparar la captura.')
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, canvas.width, canvas.height)

    let smallest: Blob | undefined
    for (const quality of [0.93, 0.86, 0.8]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
      if (!blob || blob.type !== 'image/webp') {
        throw new Error('El navegador no pudo convertir la captura a WebP.')
      }
      if (blob.size <= TARGET_SCREENSHOT_BYTES) return blob
      if (!smallest || blob.size < smallest.size) smallest = blob
    }
    if (smallest && smallest.size <= MAX_SCREENSHOT_UPLOAD_BYTES) return smallest
    throw new Error(`La captura «${file.name}» sigue superando los 5 MB. Intenta recortarla.`)
  } finally {
    image.close()
    canvas.width = 0
    canvas.height = 0
  }
}

export async function saveJournalTrade(
  userId: string,
  trade: JournalTrade,
  files: { file: File; kind: string }[],
  isExisting: boolean,
): Promise<JournalTrade> {
  const client = requireClient()
  if (!UUID_PATTERN.test(userId) || !UUID_PATTERN.test(trade.id)) {
    throw new Error('El identificador de la operación o de la cuenta no es válido.')
  }
  const bucket = client.storage.from(SCREENSHOT_BUCKET)
  const uploaded: JournalScreenshot[] = []

  async function cleanupUploads() {
    if (uploaded.length) {
      // Cleanup is best-effort; preserve the original error if Storage is unavailable.
      await bucket.remove(uploaded.map(({ path }) => path)).catch(() => undefined)
    }
  }

  try {
    for (const { file, kind } of files) {
      const blob = await compressScreenshot(file)
      const path = `${userId.toLowerCase()}/${trade.id.toLowerCase()}/${crypto.randomUUID()}.webp`
      const { error } = await bucket.upload(path, blob, {
        contentType: 'image/webp',
        cacheControl: '0',
        upsert: false,
      })
      if (error) throw new Error(`No se pudo subir la captura «${file.name}».`, { cause: error })
      uploaded.push({ path, kind })
    }
  } catch (error) {
    await cleanupUploads()
    throw error
  }

  const table = client.from('journal_trades')
  const payload = { ...trade, user_id: userId, screenshots: [...trade.screenshots, ...uploaded] }
  // An editor from a stale tab must not recreate a deleted operation.
  const write = isExisting
    ? table.update(payload).eq('user_id', userId).eq('id', trade.id)
    : table.upsert(payload, { onConflict: 'user_id,id' })
  const result = await write
    .select(TRADE_COLUMNS)
    .maybeSingle<JournalTrade>()

  if (result.error) {
    // A lost response can leave a committed row. Only a confirmed database rejection permits cleanup.
    if (result.status >= 400 && result.status < 500 && /^(22|23|42)[0-9A-Z]{3}$/.test(result.error.code)) {
      await cleanupUploads()
      throw new Error('No se pudo guardar la operación. Revisa los datos e intenta de nuevo.', { cause: result.error })
    }
    throw new Error('No se pudo confirmar el guardado. Vuelve a cargar el diario antes de reintentar.', { cause: result.error })
  }
  if (!result.data) {
    await cleanupUploads()
    throw new Error('La operación ya no está disponible. Vuelve a cargar el journal.')
  }
  return result.data
}

export async function deleteJournalTrade(userId: string, tradeId: string): Promise<void> {
  const client = requireClient()
  const { data, error } = await client
    .from('journal_trades')
    .delete()
    .eq('user_id', userId)
    .eq('id', tradeId)
    .select('screenshots')
    .maybeSingle<Pick<JournalTrade, 'screenshots'>>()
  if (error) throw new Error('No se pudo eliminar la operación. Intenta nuevamente.', { cause: error })

  const directory = `${userId.toLowerCase()}/${tradeId.toLowerCase()}/`
  const paths = data?.screenshots.map(({ path }) => path).filter((path) => path.startsWith(directory))
  if (paths?.length) {
    // Storage only permits removing these files after the row no longer references them.
    await client.storage.from(SCREENSHOT_BUCKET).remove(paths).catch(() => undefined)
  }
}

export async function getJournalOptions(userId: string): Promise<JournalOptions | null> {
  const { data, error } = await requireClient()
    .from('journal_options')
    .select('entries, dol, rating')
    .eq('user_id', userId)
    .maybeSingle<JournalOptions>()
  if (error) throw new Error('No se pudieron cargar las opciones del diario.', { cause: error })
  return data
}

export async function saveJournalOptions(userId: string, options: JournalOptions): Promise<JournalOptions> {
  const { data, error } = await requireClient()
    .from('journal_options')
    .upsert({ ...options, user_id: userId }, { onConflict: 'user_id' })
    .select('entries, dol, rating')
    .single<JournalOptions>()
  if (error) throw new Error('No se pudieron guardar las opciones del diario.', { cause: error })
  return data
}

export async function getJournalScreenshotUrl(path: string): Promise<string> {
  const { data, error } = await requireClient()
    .storage.from(SCREENSHOT_BUCKET)
    .createSignedUrl(path, SCREENSHOT_URL_SECONDS)
  if (error || !data?.signedUrl) throw new Error('No se pudo abrir la captura del diario.', { cause: error })
  return data.signedUrl
}
