import { compareTitles, CONDITIONS, type Game } from './games'
import { titleKey } from './match'

export interface Duplicate {
  /** The copy in the best condition, or the most valuable of equals. */
  keep: Game
  spares: Game[]
}

const rank = (g: Game) => (g.condition ? CONDITIONS.indexOf(g.condition) : -1)
const bestFirst = (a: Game, b: Game) => rank(b) - rank(a) || (b.value ?? -1) - (a.value ?? -1) || a.createdAt - b.createdAt
const total = (games: Game[]) => games.reduce((sum, g) => sum + (g.value ?? 0), 0)

/**
 * Puts copies of the same game on the same console together, best copy first. They match on title, or on
 * box art when the title was written differently. Different PriceCharting numbers mean different editions.
 */
export function groupCopies(owned: Game[]): Game[][] {
  const groups = new Map<string, Game[][]>()
  const all: Game[][] = []
  for (const g of owned) {
    const title = titleKey(g.title)
    const keys = [title && `${g.console} title ${title}`, g.cover && `${g.console} cover ${g.cover}`].filter((k) => !!k) as string[]
    const sameEdition = (group: Game[]) => group.every((o) => !o.priceId || !g.priceId || o.priceId === g.priceId)
    let group = keys.flatMap((k) => groups.get(k) ?? []).find(sameEdition)
    if (group) group.push(g)
    else all.push((group = [g]))
    for (const k of keys) {
      const known = groups.get(k) ?? []
      if (!known.includes(group)) groups.set(k, [...known, group])
    }
  }
  return all.map((group) => group.sort(bestFirst))
}

/** Games owned more than once, most valuable spares first. */
export function findDuplicates(owned: Game[]): Duplicate[] {
  return groupCopies(owned)
    .filter((group) => group.length > 1)
    .map(([keep, ...spares]) => ({ keep, spares }))
    .sort((a, b) => total(b.spares) - total(a.spares) || compareTitles(a.keep, b.keep))
}
