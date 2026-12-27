import { compareTitles, type Game } from './games'

const ROMAN: Record<string, string> = {
  i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10',
  xi: '11', xii: '12', xiii: '13', xiv: '14', xv: '15', xvi: '16',
}
const FILLER = new Set(['the', 'a', 'an', 'and'])

function words(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’‘`.]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/** Words that matter for comparing: "Legend of Zelda, The" equals "The Legend of Zelda". */
function keyWords(text: string): string[] {
  const all = words(text)
  const kept = all.filter((w) => !FILLER.has(w))
  return kept.length ? kept : all
}

const canon = (word: string) => ROMAN[word] ?? word
const initials = (all: string[]) => all.map((w) => (/^\d+$/.test(canon(w)) ? canon(w) : w[0])).join('')

/** Equal for two spellings of the same title. */
export const titleKey = (title: string) => keyWords(title).map(canon).join('')

export function sameTitle(a: string, b: string): boolean {
  return titleKey(a) !== '' && titleKey(a) === titleKey(b)
}

/** Does the title contain what was typed, allowing for punctuation, spacing, numerals and initials? */
export function matches(query: string, title: string): boolean {
  const q = keyWords(query)
  if (!q.length) return false
  // Compare against every word, so a half-typed "th" or "the" still finds "The Lion King".
  const all = words(title)
  if (q.every((qw) => all.some((tw) => tw.startsWith(qw) || canon(tw) === canon(qw)))) return true

  const t = keyWords(title)
  // "megaman" / "Mega Man", "fzero" / "F-Zero"
  const joined = q.join('')
  if (joined.length < 3) return false
  if (t.join('').includes(joined) || t.map(canon).join('').includes(q.map(canon).join(''))) return true

  // "ff7" / "Final Fantasy VII", "smb3" / "Super Mario Bros. 3"
  return q.length === 1 && (initials(all).startsWith(joined) || initials(t).startsWith(joined))
}

/** Edits needed to turn a into b; swapping two neighbouring letters counts as one. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 0; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
      }
    }
  }
  return d[a.length][b.length]
}

/** Numbers must be right: 1942 and 1943 are different games. */
const allowance = (word: string) => (/\d/.test(word) || word.length < 4 ? 0 : word.length < 8 ? 1 : 2)

function near(typed: string, actual: string): boolean {
  const allowed = allowance(typed)
  if (!allowed) return actual.startsWith(typed)
  return (
    distance(typed, actual.slice(0, typed.length)) <= allowed ||
    (Math.abs(actual.length - typed.length) <= allowed && distance(typed, actual) <= allowed)
  )
}

/** A likely misspelling ("zleda"), or a fuller name than the one logged. */
export function almostMatches(query: string, title: string): boolean {
  const q = keyWords(query)
  if (!q.length) return false
  const t = keyWords(title)
  return (
    q.every((qw) => t.some((tw) => tw.startsWith(qw) || canon(tw) === canon(qw) || near(qw, tw))) ||
    near(q.join(''), t.join('')) ||
    // "The Legend of Zelda: Ocarina of Time" when it's logged as "Zelda Ocarina of Time"
    t.every((tw) => q.some((qw) => canon(tw) === canon(qw)))
  )
}

export interface SearchResult {
  /** Same title as typed, not just containing it. */
  exact: Game[]
  partial: Game[]
  /** Similar titles, only looked for when nothing else matched. */
  close: Game[]
}

export function search(games: Game[], query: string): SearchResult {
  const found = games.filter((g) => matches(query, g.title)).sort(compareTitles)
  return {
    exact: found.filter((g) => sameTitle(g.title, query)),
    partial: found.filter((g) => !sameTitle(g.title, query)),
    close: found.length ? [] : games.filter((g) => almostMatches(query, g.title)).sort(compareTitles),
  }
}

/**
 * Picks box art names for a title, best first. `sure` means the first is safe to use without asking:
 * the same title, or a slightly longer form that beats every other ("Madden 99" for "Madden NFL 99").
 */
export function rankCovers(title: string, names: string[]): { names: string[]; sure: boolean } {
  const wanted = keyWords(title).map(canon)
  const scored = []
  for (const name of names) {
    const base = name.replace(/\s*\(.*$/, '')
    // An American box with a subtitle beats a foreign box with the exact title.
    const foreign = /\((?![^)]*(USA|World))/.test(name) ? 2 : 0
    if (sameTitle(base, title) || sameTitle(base.split(' - ')[0], title)) {
      scored.push({ name, score: foreign + (sameTitle(base, title) ? 0 : 1) })
      continue
    }
    const has = keyWords(base).map(canon)
    const missing = wanted.filter((w) => !has.includes(w))
    const extra = has.filter((w) => !wanted.includes(w))
    if (!wanted.length || missing.length > wanted.length / 2) continue
    // A different number means a different game, except the 64 that N64 titles often carry.
    const numbered = [...missing, ...extra].some((w) => /^\d+$/.test(w) && w !== '64')
    scored.push({ name, score: missing.length * 10 + extra.length + (numbered ? 5 : 0) + foreign })
  }
  scored.sort((a, b) => a.score - b.score || a.name.length - b.name.length)
  const [first, second] = scored
  return {
    names: scored.map((s) => s.name),
    sure: !!first && (first.score === 0 || (first.score <= 3 && first.score < (second?.score ?? Infinity))),
  }
}
