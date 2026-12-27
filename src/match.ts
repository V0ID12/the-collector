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

export function sameTitle(a: string, b: string): boolean {
  const key = (t: string) => keyWords(t).map(canon).join('')
  return key(a) !== '' && key(a) === key(b)
}

/** Does the title contain what was typed, allowing for punctuation, spacing, numerals and initials? */
export function matches(query: string, title: string): boolean {
  const q = keyWords(query)
  if (!q.length) return false
  // Compare against every word, so a half-typed "th" or "the" still finds "The Lion King".
  if (q.every((qw) => words(title).some((tw) => tw.startsWith(qw) || canon(tw) === canon(qw)))) return true

  const t = keyWords(title)
  // "megaman" / "Mega Man", "fzero" / "F-Zero"
  const joined = q.join('')
  if (joined.length < 3) return false
  if (t.join('').includes(joined) || t.map(canon).join('').includes(q.map(canon).join(''))) return true

  // "ff7" / "Final Fantasy VII", "smb3" / "Super Mario Bros. 3"
  return q.length === 1 && (initials(words(title)).startsWith(joined) || initials(t).startsWith(joined))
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
  return distance(typed, actual) <= allowance(typed) || distance(typed, actual.slice(0, typed.length)) <= allowance(typed)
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
