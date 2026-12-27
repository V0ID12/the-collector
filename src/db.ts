import Dexie, { type EntityTable } from 'dexie'
import type { Game } from './games'
import { newPrices, type PriceFile } from './priceFile'

export const db = new Dexie('the-collector') as Dexie & {
  games: EntityTable<Game, 'id'>
  /** Small copies of box art, kept so covers show offline. Can always be downloaded again. */
  covers: EntityTable<{ id: string; picture: Blob }, 'id'>
}
db.version(1).stores({ games: 'id' })
db.version(2).stores({ games: 'id', covers: 'id' })

/** A wanted game was bought: move it from the wishlist into the collection. */
export async function markOwned(id: string): Promise<void> {
  await db.games.update(id, { wanted: undefined, maxPrice: undefined, updatedAt: Date.now() })
}

/** Record a price as checked now. Checking counts even when the price is the same. */
export async function recordPrice(id: string, value: number): Promise<void> {
  const now = Date.now()
  await db.games.update(id, { value, valuedAt: now, updatedAt: now })
}

/** Returns the games as they were, so loading can be undone. */
export async function loadPrices(file: PriceFile): Promise<{ before: Game[]; missing: number }> {
  return db.transaction('rw', db.games, async () => {
    const games = await db.games.toArray()
    const { changed, missing } = newPrices(games, file, Date.now())
    await db.games.bulkPut(changed)
    const ids = new Set(changed.map((g) => g.id))
    return { before: games.filter((g) => ids.has(g.id)), missing }
  })
}

/** Newest version of each game wins. Nothing in the collection is removed. */
export async function mergeGames(incoming: Game[]): Promise<{ added: number; updated: number }> {
  return db.transaction('rw', db.games, async () => {
    const existing = new Map((await db.games.toArray()).map((g) => [g.id, g]))
    const added = incoming.filter((g) => !existing.has(g.id))
    const updated = incoming.filter((g) => g.updatedAt > (existing.get(g.id)?.updatedAt ?? Infinity))
    await db.games.bulkPut([...added, ...updated])
    return { added: added.length, updated: updated.length }
  })
}
