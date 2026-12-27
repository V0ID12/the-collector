import Dexie, { type EntityTable } from 'dexie'
import { newId, type Condition, type Game } from './games'
import { titleKey } from './match'
import { newPrices, type PriceFile } from './priceFile'
import type { Suggestion } from './suggest'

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

/** Logged games that are the same as a listed one, including ones logged under a shorter name. */
export function alreadyLogged(games: Game[]): (listed: Suggestion) => Game[] {
  const found = new Map<string, Game[]>()
  const add = (key: string, game: Game) => found.set(key, [...(found.get(key) ?? []), game])
  for (const g of games) {
    if (g.cover) add(`${g.console} ${g.cover}`, g)
    add(`${g.console} ${titleKey(g.title)}`, g)
  }
  return ({ console, cover, title }) => [...(found.get(`${console} ${cover}`) ?? []), ...(found.get(`${console} ${titleKey(title)}`) ?? [])]
}

export interface AddedMany {
  count: number
  addedIds: string[]
  /** Wishlist entries as they were before moving to the collection. */
  movedFrom: Game[]
}

/** Adds listed games to the collection. Ones on the wishlist move over; ones already owned are skipped. */
export async function addMany(picks: Suggestion[], condition: Condition | ''): Promise<AddedMany> {
  return db.transaction('rw', db.games, async () => {
    const logged = alreadyLogged(await db.games.toArray())
    const now = Date.now()
    const added: Game[] = []
    const movedFrom = new Map<string, Game>()
    for (const { title, console, cover } of picks) {
      const same = logged({ title, console, cover })
      if (same.some((g) => !g.wanted)) continue
      if (same.length) movedFrom.set(same[0].id, same[0])
      else added.push({ id: newId(), title, console, condition, notes: '', cover, createdAt: now, updatedAt: now })
    }
    const moved = [...movedFrom.values()].map(({ wanted: _, maxPrice: __, ...g }) => ({ ...g, condition, updatedAt: now }))
    await db.games.bulkPut([...added, ...moved])
    return { count: added.length + moved.length, addedIds: added.map((g) => g.id), movedFrom: [...movedFrom.values()] }
  })
}

export async function undoAddMany({ addedIds, movedFrom }: AddedMany): Promise<void> {
  await db.transaction('rw', db.games, async () => {
    await db.games.bulkDelete(addedIds)
    await db.games.bulkPut(movedFrom)
  })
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
