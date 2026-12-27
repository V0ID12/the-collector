import { CONDITIONS, type Condition, type Game } from './games'

const APP = 'the-collector'
/**
 * 2 added covers and values, 3 added the wishlist. An older app refuses a newer file, rather than
 * dropping what it doesn't know or counting wanted games as owned.
 */
const VERSION = 3

export function serialize(games: Game[]): string {
  return JSON.stringify({ app: APP, version: VERSION, exportedAt: new Date().toISOString(), games }, null, 2)
}

/** Reads a backup file, or throws an Error whose message can be shown as is. */
export function parse(text: string): Game[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("That file isn't a Collector backup. Choose a backup file you saved from this app.")
  }
  const file = data as { app?: unknown; version?: unknown; games?: unknown } | null
  if (file?.app !== APP || !Array.isArray(file.games)) {
    throw new Error("That file isn't a Collector backup. Choose a backup file you saved from this app.")
  }
  if (![1, 2, VERSION].includes(file.version as number)) throw new Error('That backup was made by a newer version of the app. Reload the app and try again.')
  return file.games.map((raw, i) => {
    const g = raw as Partial<Record<keyof Game, unknown>> | null
    const text = (v: unknown) => typeof v === 'string' && v.trim() !== ''
    if (!g || !text(g.id) || !text(g.title) || !text(g.console) || !Number.isFinite(g.createdAt) || !Number.isFinite(g.updatedAt)) {
      throw new Error(`Game ${i + 1} in that backup is damaged, so nothing was restored.`)
    }
    return {
      id: g.id as string,
      title: g.title as string,
      console: g.console as string,
      condition: CONDITIONS.includes(g.condition as Condition) ? (g.condition as Condition) : '',
      notes: typeof g.notes === 'string' ? g.notes : '',
      ...(typeof g.cover === 'string' && /^([\w.-]+\/[^/]+)?$/.test(g.cover) && { cover: g.cover }),
      ...(Number.isSafeInteger(g.value) && (g.value as number) >= 0 && { value: g.value as number }),
      ...(Number.isFinite(g.valuedAt) && { valuedAt: g.valuedAt as number }),
      ...(typeof g.priceId === 'string' && { priceId: g.priceId }),
      ...(g.wanted === true && { wanted: true as const }),
      ...(Number.isSafeInteger(g.maxPrice) && (g.maxPrice as number) >= 0 && { maxPrice: g.maxPrice as number }),
      createdAt: g.createdAt as number,
      updatedAt: g.updatedAt as number,
    }
  })
}

/**
 * Phones get the share sheet, so the backup can leave the phone; everything else downloads.
 * Shared files are named .txt because Chrome refuses to share .json. The contents are the same.
 */
export async function saveBackup(games: Game[]): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const now = new Date()
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
  const name = `the-collector-backup-${day}`
  const text = serialize(games)
  const shared = new File([text], `${name}.txt`, { type: 'text/plain' })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [shared] })) {
    try {
      await navigator.share({ files: [shared] })
      return 'shared'
    } catch (error) {
      if ((error as Error).name === 'AbortError') return 'cancelled'
      // Sharing failed for another reason, so fall through to a download.
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: `${name}.json` })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
