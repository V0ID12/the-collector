export const CONDITIONS = ['Game only', 'With box', 'Complete', 'Sealed'] as const
export type Condition = (typeof CONDITIONS)[number]

export interface Game {
  id: string
  title: string
  console: string
  condition: Condition | ''
  notes: string
  /** Box art to show. '' means the user wants none; undefined means none has been matched yet. */
  cover?: string
  /** What this copy is worth, in cents, and when that was recorded. */
  value?: number
  valuedAt?: number
  /** What the user paid for this copy, in cents. 0 is a gift; undefined means it isn't recorded. */
  paid?: number
  /** PriceCharting's number for the game, for a direct link. */
  priceId?: string
  /** On the wishlist rather than in the collection. Such a game has no condition, value or price paid. */
  wanted?: true
  /** The most the user would pay for a wanted game, in cents. */
  maxPrice?: number
  /** Milliseconds since 1970. `updatedAt` decides which version wins on restore. */
  createdAt: number
  updatedAt: number
}

export const CONSOLES: Record<string, string[]> = {
  Nintendo: ['NES', 'SNES', 'N64', 'GameCube', 'Wii', 'Game Boy', 'Game Boy Color', 'Game Boy Advance', 'Nintendo DS', 'Virtual Boy'],
  PlayStation: ['PS1', 'PS2', 'PS3', 'PSP'],
  Xbox: ['Xbox', 'Xbox 360'],
  Sega: ['Master System', 'Genesis', 'Sega CD', '32X', 'Saturn', 'Dreamcast', 'Game Gear'],
  Atari: ['Atari 2600', 'Atari 5200', 'Atari 7800', 'Lynx', 'Jaguar'],
  Others: ['TurboGrafx-16', 'Neo Geo', '3DO', 'ColecoVision', 'Intellivision'],
}

const ORDER = Object.values(CONSOLES).flat()

export function makerOf(name: string): string {
  return Object.keys(CONSOLES).find((maker) => CONSOLES[maker].includes(name)) ?? 'Others'
}

const SQUARE = ['PS1', 'Game Boy', 'Game Boy Color', 'Game Boy Advance', 'Nintendo DS', 'Virtual Boy', 'Dreamcast', 'TurboGrafx-16']

/** The shape most of a console's boxes have. */
export function boxShape(console: string): 'tall' | 'square' | 'wide' {
  return console === 'SNES' || console === 'N64' ? 'wide' : SQUARE.includes(console) ? 'square' : 'tall'
}

/** Built-in consoles in release-family order, then the user's own alphabetically. */
export function compareConsoles(a: string, b: string): number {
  const rank = (name: string) => (ORDER.includes(name) ? ORDER.indexOf(name) : ORDER.length)
  return rank(a) - rank(b) || a.localeCompare(b)
}

/** Reuse the existing spelling, so "snes" and "SNES" don't become two consoles. */
export function resolveConsole(typed: string, inUse: string[]): string {
  const name = typed.trim().replace(/\s+/g, ' ')
  return [...ORDER, ...inUse].find((c) => c.toLowerCase() === name.toLowerCase()) ?? name
}

const sortKey = (title: string) => title.replace(/^(the|an?)\s+/i, '')

export function compareTitles(a: Game, b: Game): number {
  return (
    sortKey(a.title).localeCompare(sortKey(b.title), undefined, { numeric: true, sensitivity: 'base' }) ||
    compareConsoles(a.console, b.console) ||
    a.createdAt - b.createdAt
  )
}

/** crypto.randomUUID only exists on HTTPS; this also works over plain http on a home network. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
