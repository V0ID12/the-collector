import { almostMatches, matches, titleKey } from './match'
import { entries, type Suggestion, type TitleList } from './suggest'

export interface Listed extends Suggestion {
  /** Where it was sold, for games with no American version. */
  region: string
  /** Worth showing while browsing. The rest are found by searching. */
  common: boolean
  /** Section it's listed under: A to Z, or # for digits. */
  letter: string
}

/** Downloads, broadcasts, modern re-releases and extra discs: not games on a shelf. */
const UNLIKELY =
  /\([^)]*(?:WiiWare|Evercade|Digital|Broadcast|Sega Channel|Switch Online|\bMini\b|Card \d|Save Data|Video|Enhancement Chip|Rerelease|Steam|\bJam\b|Anthology|Intellivision Lives|e-Reader|NES Conversion|Disc [2-9])[^)]*\)/
/** On a "World" name, anything beyond languages and these is nearly always a modern hobby release. */
const USUAL = /^(?:World|Rev \w+|SGB Enhanced|GB Compatible|Disc 1|[A-Z][a-z](?:-[A-Z]{2})?(?:[,+][A-Z][a-z](?:-[A-Z]{2})?)*)$/

function isCommon(name: string, rank: number): boolean {
  if (rank > 0 || UNLIKELY.test(name)) return false
  return !name.includes('(World)') || [...name.matchAll(/\(([^)]*)\)/g)].every(([, tag]) => USUAL.test(tag))
}

const sortKey = (title: string) => title.replace(/^(?:the|an?)\s+/i, '')

/** A console's games in alphabetical order, each listed once. */
export function checklist({ console, repo, names }: TitleList): Listed[] {
  const best = new Map<string, Listed & { rank: number }>()
  for (const { name, title, rank } of entries(names)) {
    const key = titleKey(title)
    const common = isCommon(name, rank)
    const known = best.get(key)
    if (known && (known.common || !common) && known.rank <= rank) continue
    const first = sortKey(title).normalize('NFD')[0]?.toUpperCase() ?? '#'
    best.set(key, {
      title, console, rank, common,
      cover: `${repo}/${name}`,
      region: rank ? (/\(([^),]*)/.exec(name)?.[1] ?? '') : '',
      letter: /[A-Z]/.test(first) ? first : '#',
    })
  }
  const list = [...best.values()]
  // Neo Geo names carry no American region, so there's nothing to tell them apart by.
  const anyCommon = list.some((g) => g.common)
  const order = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
  return list
    .map(({ rank: _, ...g }) => (anyCommon ? g : { ...g, common: true }))
    .sort((a, b) => order.compare(sortKey(a.title), sortKey(b.title)))
}

/** Searches every listed game, common ones first. */
export function filterChecklist(list: Listed[], typed: string): Listed[] {
  let found = list.filter((g) => matches(typed, g.title))
  if (!found.length && typed.length >= 4) found = list.filter((g) => almostMatches(typed, g.title))
  return [...found.filter((g) => g.common), ...found.filter((g) => !g.common)]
}
