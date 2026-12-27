import { compareTitles, type Game } from './games'

export type PriceOrder = 'oldest' | 'highest' | 'none'

const byValue = (a: Game, b: Game) => (b.value ?? 0) - (a.value ?? 0) || compareTitles(a, b)

/** Games to check, in order. Prices recorded together tie, and then the most valuable comes first. */
export function gamesToPrice(owned: Game[], order: PriceOrder): Game[] {
  const listed = owned.filter((g) => (g.value === undefined) === (order === 'none'))
  if (order === 'none') return listed.sort(compareTitles)
  return listed.sort(order === 'highest' ? byValue : (a, b) => (a.valuedAt ?? 0) - (b.valuedAt ?? 0) || byValue(a, b))
}
