import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { parse, serialize } from './backup'
import { db, markOwned, mergeGames, recordPrice } from './db'
import { formatMoney, parseMoney, priceLink } from './money'
import { compareConsoles, compareTitles, resolveConsole, type Game } from './games'

const game = (over: Partial<Game> = {}): Game => ({
  id: 'a', title: 'Contra', console: 'NES', condition: 'Complete', notes: 'Shelf 2', createdAt: 1, updatedAt: 1, ...over,
})

beforeEach(() => db.games.clear())

describe('backup', () => {
  it('survives a round trip', () => {
    const full = game({ id: 'b', cover: 'Nintendo_-_NES/Contra (USA)', value: 3925, valuedAt: 7, paid: 0, priceId: '12139' })
    expect(parse(serialize([game(), full, game({ id: 'c', cover: '' })])).games).toEqual([game(), full, game({ id: 'c', cover: '' })])
  })
  it('keeps wanted games on the wishlist', () => {
    const wanted = game({ condition: '', wanted: true, maxPrice: 4000 })
    expect(parse(serialize([wanted])).games).toEqual([wanted])
  })
  it.each([1, 2, 3, 4])('still reads version %i backups', (version) => {
    const old = serialize([game()]).replace('"version": 5', `"version": ${version}`)
    expect(old).toContain(`"version": ${version}`)
    expect(parse(old).games).toEqual([game()])
  })
  it('ignores unusable covers and values', () =>
    expect(parse(serialize([game({ cover: '../../x/y', value: -5, paid: 1.5, maxPrice: -1, wanted: 'no' as never })])).games).toEqual([game()]))
  it.each(['nope', 'null', '[]', '{}', '{"app":"other","version":1,"games":[]}'])('rejects %s', (text) =>
    expect(() => parse(text)).toThrow("isn't a Collector backup"))
  it('rejects a damaged game rather than restoring part of a file', () =>
    expect(() => parse(serialize([game(), { ...game(), title: '' }]))).toThrow('Game 2'))
  it('rejects a newer format', () => expect(() => parse('{"app":"the-collector","version":6,"games":[]}')).toThrow('newer version'))
})

describe('buying a wanted game', () => {
  it('moves it to the collection, and an older backup does not move it back', async () => {
    const wanted = game({ condition: '', wanted: true, maxPrice: 4000 })
    await db.games.add(wanted)
    await markOwned('a')
    const now = await db.games.get('a')
    expect(now).toEqual({ ...game({ condition: '' }), updatedAt: now!.updatedAt })
    expect(now).not.toHaveProperty('wanted')
    expect(await mergeGames([wanted])).toEqual({ added: 0, updated: 0 })
  })
})

it('records a price check, even when the price is unchanged', async () => {
  await db.games.add(game({ value: 3925, valuedAt: 7, priceId: '12139' }))
  await recordPrice(['a'], 3925)
  const now = (await db.games.get('a'))!
  expect(now.valuedAt).toBeGreaterThan(7)
  expect(now).toEqual(game({ value: 3925, valuedAt: now.valuedAt, updatedAt: now.valuedAt, priceId: '12139' }))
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

it('reads and writes amounts', () => {
  expect(['$1,234.50', '24.99', '7', '.5', '', '  '].map(parseMoney)).toEqual([123450, 2499, 700, 50, undefined, undefined])
  expect(['abc', '1.234', '-3', '1.2.3', '.'].map(parseMoney)).toEqual([null, null, null, null, null])
  expect(formatMoney(129578)).toBe('$1,295.78')
})

it('links to the exact PriceCharting page when known, otherwise a search', () => {
  expect(priceLink({ title: 'Contra', console: 'NES', priceId: '12139' })).toBe('https://www.pricecharting.com/game/12139')
  expect(priceLink({ title: 'Q&A', console: 'NES' })).toBe('https://www.pricecharting.com/search-products?type=prices&q=Q%26A+NES')
})
