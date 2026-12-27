import { describe, expect, it } from 'vitest'
import type { Game } from './games'
import { backupStatus, lastAfterRestore, SNOOZE } from './reminder'

const DAY = 24 * 60 * 60 * 1000
const now = 100 * DAY
const games = (count: number, updatedAt: number): Game[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `${updatedAt}-${i}`, title: 'Contra', console: 'NES', condition: '', notes: '', createdAt: updatedAt, updatedAt,
  }))

describe('backup reminder', () => {
  it('stays quiet with nothing to save', () => {
    expect(backupStatus([], 0, 0, now)).toEqual({ unsaved: 0, due: false })
    expect(backupStatus(games(50, now - 30 * DAY), now - DAY, 0, now)).toEqual({ unsaved: 0, due: false })
  })
  it('waits for ten games, or a week', () => {
    expect(backupStatus(games(9, now - DAY), 0, 0, now)).toEqual({ unsaved: 9, due: false })
    expect(backupStatus(games(10, now), 0, 0, now)).toEqual({ unsaved: 10, due: true })
    expect(backupStatus(games(1, now - 7 * DAY), 0, 0, now)).toEqual({ unsaved: 1, due: true })
  })
  it('comes back after "Later"', () => {
    const list = games(10, now)
    expect(backupStatus(list, 0, now + SNOOZE, now).due).toBe(false)
    expect(backupStatus(list, 0, now + SNOOZE, now + SNOOZE).due).toBe(true)
  })
})

describe('after a restore', () => {
  const file = [...games(2, 5), ...games(1, 9)]
  it('counts the file as the backup when it holds everything', () => expect(lastAfterRestore(file, file, 0)).toBe(9))
  it('keeps reminding when something here is missing from the file, or newer', () => {
    expect(lastAfterRestore([...file, ...games(1, 7)], file, 0)).toBe(0)
    expect(lastAfterRestore([{ ...file[0], updatedAt: 20 }, file[1], file[2]], file, 0)).toBe(0)
  })
  it('never forgets a later backup', () => expect(lastAfterRestore(file, file, 50)).toBe(50))
})
