import { CONDITIONS, type Condition, type Game } from './games'
import { sameTitle } from './match'

/** Prices read elsewhere on one day. Unlike a backup, loading one can only change prices. */
export interface PriceFile {
  checkedAt: number
  prices: { priceId: string; title: string; console: string; condition: Condition; value: number }[]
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
  if (Array.isArray(file.games)) throw new Error("That's a backup. To load it, open the menu at the top right and tap Restore a backup.")
  if (file.kind !== 'prices' || !Array.isArray(file.prices) || !Number.isFinite(file.checkedAt)) throw wrong
  if (file.version !== 1) throw new Error('That price file was made for a newer version of the app. Reload the app and try again.')
  for (const p of file.prices as Partial<PriceFile['prices'][number]>[]) {
    if (typeof p?.priceId !== 'string' || typeof p.title !== 'string' || typeof p.console !== 'string' || !CONDITIONS.includes(p.condition as Condition) || !Number.isSafeInteger(p.value) || p.value! < 0) {
      throw new Error('That price file is damaged, so nothing was changed.')
    }
  }
  return { checkedAt: file.checkedAt as number, prices: file.prices }
}

/**
 * Owned games with their new prices, matched on condition and PriceCharting's number. Games without a number,
 * such as ones typed in by hand, are matched on title and console, and given the number for next time.
 * A price recorded after the file was made is kept. `missing` counts owned games the file has no price for.
 */
export function newPrices(games: Game[], file: PriceFile, now: number): { changed: Game[]; missing: number } {
  const priceOf = (g: Game) =>
    file.prices.find(
      (p) => p.condition === g.condition && (g.priceId ? p.priceId === g.priceId : p.console === g.console && sameTitle(p.title, g.title)),
    )
  const changed: Game[] = []
  let missing = 0
  for (const g of games) {
    if (g.wanted) continue
    const price = priceOf(g)
    if (!price) missing++
    else if ((g.valuedAt ?? 0) < file.checkedAt) {
      changed.push({ ...g, value: price.value, valuedAt: file.checkedAt, priceId: price.priceId, updatedAt: now })
    }
  }
  return { changed, missing }
}
