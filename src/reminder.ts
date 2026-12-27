import type { Game } from './games'

const DAY = 24 * 60 * 60 * 1000
/** Remind after this many unsaved games, or once one has waited this long. */
const MANY = 10
const TOO_LONG = 7 * DAY
/** How long "Later" keeps the reminder away. */
export const SNOOZE = 3 * DAY

/** Games added or changed since the last backup, and whether it's time to say so. */
export function backupStatus(games: Game[], last: number, snoozedUntil: number, now: number): { unsaved: number; due: boolean } {
  const unsaved = games.filter((g) => g.updatedAt > last)
  const waiting = unsaved.length >= MANY || unsaved.some((g) => now - g.updatedAt >= TOO_LONG)
  return { unsaved: unsaved.length, due: waiting && now >= snoozedUntil }
}

/**
 * The new "last backup" time after restoring a file. When the file holds every game exactly as it is here,
 * it is itself a complete backup, so there's nothing to remind about.
 */
export function lastAfterRestore(games: Game[], restored: Game[], last: number): number {
  const inFile = new Map(restored.map((g) => [g.id, g.updatedAt]))
  const complete = games.every((g) => g.updatedAt <= last || inFile.get(g.id) === g.updatedAt)
  return complete ? games.reduce((newest, g) => Math.max(newest, g.updatedAt), last) : last
}
