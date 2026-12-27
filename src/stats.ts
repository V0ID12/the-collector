import { dayOf } from './dates'
import { compareConsoles, type Game } from './games'

/** What the collection was worth at the end of a day. Only days when something changed are kept. */
export interface Snapshot {
  /** YYYY-MM-DD, where the user is. */
  day: string
  /** When it was recorded. The newest wins if two devices recorded the same day. */
  at: number
  /** Total of all priced games, in cents. */
  value: number
  games: number
}

export function snapshotOf(owned: Game[], now: number): Snapshot {
  return { day: dayOf(now), at: now, value: owned.reduce((sum, g) => sum + (g.value ?? 0), 0), games: owned.length }
}

/** Earlier days, then today as it stands. */
export function timeline(history: Snapshot[], today: Snapshot): Snapshot[] {
  return [...history.filter((s) => s.day < today.day).sort((a, b) => a.day.localeCompare(b.day)), today]
}

export interface ConsoleStats {
  name: string
  games: number
  unpriced: number
  value: number
}

/** Most valuable console first. */
export function byConsole(owned: Game[]): ConsoleStats[] {
  const found = new Map<string, ConsoleStats>()
  for (const g of owned) {
    const c = found.get(g.console) ?? { name: g.console, games: 0, unpriced: 0, value: 0 }
    c.games++
    c.value += g.value ?? 0
    if (g.value === undefined) c.unpriced++
    found.set(g.console, c)
  }
  return [...found.values()].sort((a, b) => b.value - a.value || b.games - a.games || compareConsoles(a.name, b.name))
}

export interface PaidStats {
  /** Games with a price paid, and what they cost together. */
  games: number
  paid: number
  /** The ones that also have a value, so the two can be compared. */
  compared: { games: number; paid: number; value: number }
}

export function paidStats(owned: Game[]): PaidStats {
  const stats: PaidStats = { games: 0, paid: 0, compared: { games: 0, paid: 0, value: 0 } }
  for (const { paid, value } of owned) {
    if (paid === undefined) continue
    stats.games++
    stats.paid += paid
    if (value === undefined) continue
    stats.compared.games++
    stats.compared.paid += paid
    stats.compared.value += value
  }
  return stats
}

/** Round amounts, in cents, that span the given ones: a handful of them, in whole dollars. */
export function axisTicks(low: number, high: number): number[] {
  // A value that never moved still needs some height around it.
  const room = high > low ? 0 : Math.max(100, high * 0.05)
  const [from, to] = [Math.max(0, low - room), high + room]
  const rough = Math.max(100, (to - from) / 3)
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((n) => n * power).find((s) => s >= rough)!
  const ticks = []
  for (let n = Math.floor(from / step); n <= Math.ceil(to / step); n++) ticks.push(n * step)
  return ticks
}
