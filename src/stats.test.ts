import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { parse, serialize } from './backup'
import { dayOf, startOf } from './dates'
import { db, mergeGames, recordHistory } from './db'
import type { Game } from './games'
import { axisTicks, byConsole, paidStats, snapshotOf, timeline } from './stats'

const game = (id: string, over: Partial<Game> = {}): Game => ({
  id, title: id, console: 'NES', condition: '', notes: '', createdAt: 1, updatedAt: 1, ...over,
})
const noon = (day: number) => new Date(2027, 0, day, 12).getTime()

it('totals each console, most valuable first, and counts games with no price', () => {
  const owned = [game('a', { value: 500 }), game('b'), game('c', { console: 'N64', value: 900 }), game('d', { console: 'PS2' }), game('e', { console: 'SNES' })]
  expect(byConsole(owned)).toEqual([
    { name: 'N64', games: 1, unpriced: 0, value: 900 },
    { name: 'NES', games: 2, unpriced: 1, value: 500 },
    { name: 'SNES', games: 1, unpriced: 1, value: 0 },
    { name: 'PS2', games: 1, unpriced: 1, value: 0 },
  ])
})

it('compares what was paid only for games that also have a value', () => {
  const owned = [game('a', { paid: 500, value: 900 }), game('gift', { paid: 0, value: 300 }), game('unpriced', { paid: 700 }), game('unknown', { value: 5000 })]
  expect(paidStats(owned)).toEqual({ games: 3, paid: 1200, compared: { games: 2, paid: 500, value: 1200 } })
  expect(paidStats([])).toEqual({ games: 0, paid: 0, compared: { games: 0, paid: 0, value: 0 } })
})

it('names days where the user is, not in UTC', () => {
  expect(dayOf(new Date(2027, 0, 5, 23, 59).getTime())).toBe('2027-01-05')
  expect(dayOf(new Date(2027, 0, 5, 0, 1).getTime())).toBe('2027-01-05')
  expect(dayOf(startOf('2027-01-05'))).toBe('2027-01-05')
})

it.each([[134350, 141125], [0, 599], [134350, 134350], [0, 0], [100000, 1000000], [99, 101]])('picks round axis amounts around %i to %i', (low, high) => {
  const ticks = axisTicks(low, high)
  expect(ticks[0]).toBeLessThanOrEqual(low)
  expect(ticks.at(-1)).toBeGreaterThanOrEqual(high)
  expect(ticks.length).toBeGreaterThanOrEqual(2)
  expect(ticks.length).toBeLessThanOrEqual(6)
  expect(ticks.every((t) => t >= 0 && t % 100 === 0)).toBe(true)
})

describe('value history', () => {
  beforeEach(() => Promise.all([db.games.clear(), db.history.clear()]))
  const days = async () => (await db.history.orderBy('day').toArray()).map((s) => [s.day, s.value, s.games])

  it('keeps the last total of each day that something changed', async () => {
    await recordHistory(noon(1))
    expect(await days()).toEqual([])
    await db.games.bulkAdd([game('a', { value: 500 }), game('w', { wanted: true, maxPrice: 900 })])
    await recordHistory(noon(1))
    await db.games.update('a', { value: 700 })
    await recordHistory(noon(1) + 1000)
    await recordHistory(noon(2))
    await db.games.add(game('b'))
    await recordHistory(noon(3))
    expect(await days()).toEqual([['2027-01-01', 700, 1], ['2027-01-03', 700, 2]])
  })
  it('records selling the last game', async () => {
    await db.games.add(game('a', { value: 500 }))
    await recordHistory(noon(1))
    await db.games.clear()
    await recordHistory(noon(2))
    expect(await days()).toEqual([['2027-01-01', 500, 1], ['2027-01-02', 0, 0]])
  })
  it('travels in the backup, and the newest record of a day wins', async () => {
    const old = { ...snapshotOf([game('a', { value: 500 })], noon(1)) }
    const file = parse(serialize([game('a')], [old, { ...old, day: '2027-01-02', at: 5 }]))
    expect(file.history).toEqual([old, { ...old, day: '2027-01-02', at: 5 }])
    await db.history.bulkAdd([{ ...old, day: '2027-01-02', at: 9, value: 1 }, { ...old, at: 1, value: 2 }])
    await mergeGames(file.games, file.history)
    expect(await days()).toEqual([['2027-01-01', 500, 1], ['2027-01-02', 1, 1]])
  })
  it('leaves out damaged records but keeps the games', () => {
    const text = serialize([game('a')], [{ day: 'soon', at: 1, value: 1, games: 1 }, { day: '2027-01-01', at: 1, value: -1, games: 1 }, null as never])
    expect(parse(text)).toEqual({ games: [game('a')], history: [] })
  })
  it('ends the timeline with today as it stands', () => {
    const [a, b, today] = [1, 2, 3].map((d) => snapshotOf([], noon(d)))
    expect(timeline([{ ...today, value: 9 }, b, a], today)).toEqual([a, b, today])
  })
})
