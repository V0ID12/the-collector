import { compareConsoles, type Game } from './games'
import type { SearchResult } from './match'
import { formatMoney } from './money'

export interface Verdict {
  tone: 'owned' | 'wanted' | 'maybe' | 'missing'
  heading: string
  detail: string
}

const consolesOf = (games: Game[]) => [...new Set(games.map((g) => g.console))].sort(compareConsoles)
const list = (names: string[]) => new Intl.ListFormat('en').format(names)

/** The answer to "Do I have it?". Owning a game always outranks wanting it. */
export function decide(query: string, own: SearchResult, want: SearchResult): Verdict {
  if (own.exact.length) {
    const consoles = consolesOf(own.exact)
    const copies = own.exact.length > consoles.length ? `, ${own.exact.length} copies in total` : ''
    const also = want.exact.length ? `. Also on your wishlist for ${list(consolesOf(want.exact))}.` : ''
    return { tone: 'owned', heading: 'Yes, you have it', detail: `${own.exact[0].title} on ${list(consoles)}${copies}${also}` }
  }

  const ownSimilar = own.partial.length + own.close.length > 0
  if (want.exact.length) {
    const [first] = want.exact
    const limit = want.exact.length === 1 && first.maxPrice !== undefined ? `, up to ${formatMoney(first.maxPrice)}` : ''
    const check = ownSimilar ? 'You have similar titles, so check the list before you buy.' : "You don't have it yet."
    return { tone: 'wanted', heading: 'On your wishlist', detail: `${first.title} on ${list(consolesOf(want.exact))}${limit}. ${check}` }
  }

  const found = own.partial.length + want.partial.length
  if (found) {
    const where = !want.partial.length
      ? ''
      : own.partial.length
        ? `${own.partial.length} in your collection, ${want.partial.length} on your wishlist. `
        : ownSimilar
          ? 'On your wishlist, and you have similar titles. '
          : 'Only on your wishlist. '
    return { tone: 'maybe', heading: `${found} ${found === 1 ? 'title matches' : 'titles match'}`, detail: `${where}Check the list for the exact game and console.` }
  }
  if (ownSimilar || want.close.length) {
    return { tone: 'maybe', heading: 'No exact match', detail: 'These titles are similar, so check before you buy.' }
  }
  return { tone: 'missing', heading: 'Not in your collection', detail: `Nothing in your collection or wishlist matches “${query}”.` }
}
