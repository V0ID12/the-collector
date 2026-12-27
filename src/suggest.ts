import { almostMatches, matches, sameTitle } from './match'

export interface Suggestion {
  title: string
  console: string
  /** Box art id, which also identifies the game. */
  cover: string
}

export interface TitleList {
  console: string
  repo: string
  names: string[]
}

/** "Legend of Zelda, The - Ocarina of Time (USA)" to "The Legend of Zelda: Ocarina of Time". */
export function readableTitle(name: string): string {
  return name
    .replace(/\s*\(.*$/, '')
    .replace(/^(.+?), (The|A|An|Die|Der|Das|Le|La|Les|El|Los)(?= - |$)/, '$2 $1')
    .replace(' - ', ': ')
    // File names can't hold & or ?, so the source writes _ for both.
    .replace(/ _ /g, ' & ')
    .replace(/_$/, '?')
    .replace(/_/g, '-')
}

function regionRank(name: string): number {
  const region = /\(([^)]*)\)/.exec(name)?.[1] ?? ''
  return /USA|World/.test(region) ? 0 : /Europe|Australia|United Kingdom/.test(region) ? 1 : 2
}

const parsed = new WeakMap<string[], { name: string; title: string; rank: number }[]>()

export function entries(names: string[]) {
  let list = parsed.get(names)
  if (!list) {
    // Names with no region are nearly all fan-made versions.
    list = names.filter((n) => n.includes('(')).map((name) => ({ name, title: readableTitle(name), rank: regionRank(name) }))
    parsed.set(names, list)
  }
  return list
}

export function suggestTitles(typed: string, lists: TitleList[], limit = 6): Suggestion[] {
  const query = typed.trim()
  if (query.length < 2) return []
  const start = query.toLowerCase().replace(/^the\s+/, '')
  const all = lists.flatMap((list) => entries(list.names).map((e) => ({ ...e, list })))
  let hits = all.filter((e) => matches(query, e.title))
  if (!hits.length && query.length >= 4) hits = all.filter((e) => almostMatches(query, e.title))

  const score = (e: (typeof all)[number]) =>
    e.rank * 10 + (sameTitle(e.title, query) ? 0 : e.title.toLowerCase().replace(/^the\s+/, '').startsWith(start) ? 1 : 2)
  return hits
    .map((e) => ({ e, score: score(e) }))
    .sort((a, b) => a.score - b.score || a.e.title.length - b.e.title.length || a.e.title.localeCompare(b.e.title))
    .slice(0, limit)
    .map(({ e }) => ({ title: e.title, console: e.list.console, cover: `${e.list.repo}/${e.name}` }))
}
