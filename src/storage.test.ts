import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { parse, serialize } from './backup'
import { db, mergeGames } from './db'
import { compareConsoles, compareTitles, resolveConsole, type Game } from './games'

const game = (over: Partial<Game> = {}): Game => ({
  id: 'a', title: 'Contra', console: 'NES', condition: 'Complete', notes: 'Shelf 2', createdAt: 1, updatedAt: 1, ...over,
})

beforeEach(() => db.games.clear())

describe('backup', () => {
  it('survives a round trip', () => expect(parse(serialize([game()]))).toEqual([game()]))
  it.each(['nope', 'null', '[]', '{}', '{"app":"other","version":1,"games":[]}'])('rejects %s', (text) =>
    expect(() => parse(text)).toThrow("isn't a Collector backup"))
  it('rejects a damaged game rather than restoring part of a file', () =>
    expect(() => parse(serialize([game(), { ...game(), title: '' }]))).toThrow('Game 2'))
  it('rejects a newer format', () => expect(() => parse('{"app":"the-collector","version":2,"games":[]}')).toThrow('newer version'))
})

describe('restore', () => {
  it('adds missing games, keeps the newest version, and removes nothing', async () => {
    await db.games.bulkAdd([game({ id: 'a', notes: 'new', updatedAt: 5 }), game({ id: 'b', notes: 'old', updatedAt: 1 }), game({ id: 'c' })])
    const result = await mergeGames([
      game({ id: 'a', notes: 'stale', updatedAt: 2 }), game({ id: 'b', notes: 'fresh', updatedAt: 9 }), game({ id: 'd' }),
    ])
    expect(result).toEqual({ added: 1, updated: 1 })
    const notes = Object.fromEntries((await db.games.toArray()).map((g) => [g.id, g.notes]))
    expect(notes).toEqual({ a: 'new', b: 'fresh', c: 'Shelf 2', d: 'Shelf 2' })
  })
})

it('sorts titles naturally and ignores leading articles', () => {
  const sorted = ['Mega Man 10', 'The Lion King', 'Mega Man 2', 'Kirby'].map((title) => game({ title })).sort(compareTitles)
  expect(sorted.map((g) => g.title)).toEqual(['Kirby', 'The Lion King', 'Mega Man 2', 'Mega Man 10'])
})

it('reuses console spellings and puts custom consoles last', () => {
  expect(resolveConsole(' snes ', [])).toBe('SNES')
  expect(resolveConsole('msx', ['MSX'])).toBe('MSX')
  expect(['MSX', 'PS1', 'NES'].sort(compareConsoles)).toEqual(['NES', 'PS1', 'MSX'])
})
