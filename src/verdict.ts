import { compareConsoles, type Game } from './games'
import { titleKey, type SearchResult } from './match'
import { formatMoney } from './money'

export interface Verdict {
  tone: 'owned' | 'wanted' | 'maybe' | 'missing'
  heading: string
  detail: string
  /** The one copy the answer is about, to show with it. */
  hit?: Game
}

const consolesOf = (games: Game[]) => [...new Set(games.map((g) => g.console))].sort(compareConsoles)
const list = (names: string[]) => new Intl.ListFormat('en').format(names)
const titleCount = (games: Game[]) => new Set(games.map((g) => titleKey(g.title))).size

/** Where the copies are, when there's more than one. A single copy is shown instead. */
function copies(games: Game[]): string {
  if (games.length === 1) return ''
  const consoles = consolesOf(games)
  return `On ${list(consoles)}${games.length > consoles.length ? `, ${games.length} copies in total` : ''}.`
}

const sentences = (...parts: string[]) => parts.filter(Boolean).join(' ')
const only = (games: Game[]) => (games.length === 1 ? { hit: games[0] } : {})

/** The answer to "Do I have it?". Owning a game always outranks wanting it. */
export function decide(query: string, own: SearchResult, want: SearchResult): Verdict {
  if (own.exact.length) {
    const also = want.exact.length ? `Also on your wishlist for ${list(consolesOf(want.exact))}.` : ''
    return { tone: 'owned', heading: `Yes, you have ${own.exact[0].title}`, detail: sentences(copies(own.exact), also), ...only(own.exact) }
  }

  const ownSimilar = own.partial.length + own.close.length > 0
  if (want.exact.length) {
    const [first] = want.exact
    const limit = want.exact.length === 1 && first.maxPrice !== undefined ? `, up to ${formatMoney(first.maxPrice)}` : ''
    const check = ownSimilar ? 'You have similar titles, so check the list before you buy.' : "You don't have it yet."
    return { tone: 'wanted', heading: 'On your wishlist', detail: `${first.title} on ${list(consolesOf(want.exact))}${limit}. ${check}` }
  }

  // Part of a title that fits only one game. It could still be another game, so the answer always names the one it found.
  if (titleCount(own.partial) === 1 && !want.partial.length && titleKey(query).length >= 3) {
    return {
      tone: 'owned',
      heading: `You have ${own.partial[0].title}`,
      detail: sentences(copies(own.partial), 'If you mean a different game, type its full title.'),
      ...only(own.partial),
    }
  }

  const found = titleCount([...own.partial, ...want.partial])
  if (found) {
    const check = 'Check the list for the exact game and console.'
    if (!want.partial.length) return { tone: 'maybe', heading: `${found} of your games ${found === 1 ? 'matches' : 'match'}`, detail: check }
    const where = own.partial.length
      ? `${titleCount(own.partial)} in your collection, ${titleCount(want.partial)} on your wishlist.`
      : ownSimilar
        ? 'On your wishlist, and you have similar titles.'
        : 'Only on your wishlist.'
    return { tone: 'maybe', heading: `${found} ${found === 1 ? 'title matches' : 'titles match'}`, detail: `${where} ${check}` }
  }
  if (ownSimilar || want.close.length) {
    return { tone: 'maybe', heading: 'No exact match', detail: 'These titles are similar, so check before you buy.' }
  }
  return { tone: 'missing', heading: 'Not in your collection', detail: `Nothing in your collection or wishlist matches “${query}”.` }
}
