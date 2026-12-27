import { dayOf } from './dates'
import { CONDITIONS, type Condition, type Game } from './games'
import type { Snapshot } from './stats'

const APP = 'the-collector'
/**
 * 2 added covers and values, 3 added the wishlist, 4 added past totals, 5 added what was paid. An older app refuses a newer file, rather than
 * dropping what it doesn't know or counting wanted games as owned.
 */
const VERSION = 5

export function serialize(games: Game[], history: Snapshot[] = []): string {
  return JSON.stringify({ app: APP, version: VERSION, exportedAt: new Date().toISOString(), games, history }, null, 2)
}

/** Reads a backup file, or throws an Error whose message can be shown as is. */
export function parse(text: string): { games: Game[]; history: Snapshot[] } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("That file isn't a Collector backup. Choose a backup file you saved from this app.")
  }
  const file = data as { app?: unknown; kind?: unknown; version?: unknown; games?: unknown; history?: unknown } | null
  if (file?.app === APP && file.kind === 'prices') throw new Error("That's a price file. Load it from the Prices tab.")
  if (file?.app !== APP || !Array.isArray(file.games)) {
    throw new Error("That file isn't a Collector backup. Choose a backup file you saved from this app.")
  }
  if (![1, 2, 3, 4, VERSION].includes(file.version as number)) throw new Error('That backup was made by a newer version of the app. Reload the app and try again.')
  const games = file.games.map((raw, i): Game => {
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
      ...(Number.isSafeInteger(g.paid) && (g.paid as number) >= 0 && { paid: g.paid as number }),
      ...(typeof g.priceId === 'string' && { priceId: g.priceId }),
      ...(g.wanted === true && { wanted: true as const }),
      ...(Number.isSafeInteger(g.maxPrice) && (g.maxPrice as number) >= 0 && { maxPrice: g.maxPrice as number }),
      createdAt: g.createdAt as number,
      updatedAt: g.updatedAt as number,
    }
  })
  return { games, history: Array.isArray(file.history) ? file.history.filter(isSnapshot).map(({ day, at, value, games }) => ({ day, at, value, games })) : [] }
}

function isSnapshot(raw: unknown): raw is Snapshot {
  const s = raw as Partial<Snapshot> | null
  const count = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0
  return !!s && typeof s.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(s.day) && Number.isFinite(s.at) && count(s.value) && count(s.games)
}

/** Downloads the backup to this device, with no share menu in between. */
export function saveBackup(games: Game[], history: Snapshot[]): void {
  const url = URL.createObjectURL(new Blob([serialize(games, history)], { type: 'application/json' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: `the-collector-backup-${dayOf(Date.now())}.json` })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
