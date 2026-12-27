import { CONDITIONS, type Condition, type Game } from './games'

/** Prices read elsewhere on one day. Unlike a backup, loading one can only change prices. */
export interface PriceFile {
  checkedAt: number
  prices: { priceId: string; condition: Condition; value: number }[]
}

export function parsePrices(text: string): PriceFile {
  const wrong = new Error("That file isn't a Collector price file.")
  let file: { app?: unknown; kind?: unknown; version?: unknown; checkedAt?: unknown; prices?: unknown; games?: unknown } | null
  try {
    file = JSON.parse(text)
  } catch {
    throw wrong
  }
  if (file?.app !== 'the-collector') throw wrong
  if (Array.isArray(file.games)) throw new Error("That's a backup. Use Restore a backup, below the list, to load it.")
  if (file.kind !== 'prices' || !Array.isArray(file.prices) || !Number.isFinite(file.checkedAt)) throw wrong
  if (file.version !== 1) throw new Error('That price file was made for a newer version of the app. Reload the app and try again.')
  for (const p of file.prices as Partial<PriceFile['prices'][number]>[]) {
    if (typeof p?.priceId !== 'string' || !CONDITIONS.includes(p.condition as Condition) || !Number.isSafeInteger(p.value) || p.value! < 0) {
      throw new Error('That price file is damaged, so nothing was changed.')
    }
  }
  return { checkedAt: file.checkedAt as number, prices: file.prices }
}

/**
 * Owned games with their new prices, matched on PriceCharting's number and the condition.
 * A price recorded after the file was made is kept. `missing` counts owned games the file has no price for.
 */
export function newPrices(games: Game[], file: PriceFile, now: number): { changed: Game[]; missing: number } {
  const key = (g: { priceId?: string; condition: string }) => `${g.priceId} ${g.condition}`
  const prices = new Map(file.prices.map((p) => [key(p), p.value]))
  const owned = games.filter((g) => !g.wanted)
  const listed = owned.filter((g) => g.priceId && prices.has(key(g)))
  return {
    changed: listed
      .filter((g) => (g.valuedAt ?? 0) < file.checkedAt)
      .map((g) => ({ ...g, value: prices.get(key(g)), valuedAt: file.checkedAt, updatedAt: now })),
    missing: owned.length - listed.length,
  }
}
