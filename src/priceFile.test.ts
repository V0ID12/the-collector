import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { parse, serialize } from './backup'
import { db, loadPrices } from './db'
import type { Game } from './games'
import { soldLink } from './money'
import { newPrices, parsePrices, type PriceFile } from './priceFile'

const game = (id: string, over: Partial<Game> = {}): Game => ({
  id, title: 'Contra', console: 'NES', condition: 'Game only', notes: 'Shelf 2', value: 3925, valuedAt: 10, priceId: '12139', createdAt: 1, updatedAt: 1, ...over,
})
const file: PriceFile = { checkedAt: 50, prices: [{ priceId: '12139', title: 'Contra', console: 'NES', condition: 'Game only', value: 4100 }] }
const text = (over = {}) => JSON.stringify({ app: 'the-collector', kind: 'prices', version: 1, ...file, ...over })

describe('reading a price file', () => {
  it('accepts a good one', () => expect(parsePrices(text())).toEqual(file))
  it.each(['nope', 'null', '{}', text({ kind: 'x' }), text({ checkedAt: null })])('rejects %s', (t) => expect(() => parsePrices(t)).toThrow("isn't a Collector price file"))
  it('rejects damaged prices and newer files', () => {
    expect(() => parsePrices(text({ prices: [{ ...file.prices[0], value: -1 }] }))).toThrow('damaged')
    expect(() => parsePrices(text({ version: 2 }))).toThrow('newer version')
  })
  it('points mixed-up files to the right place', () => {
    expect(() => parsePrices(serialize([game('a')]))).toThrow('Restore a backup')
    expect(() => parse(text())).toThrow('Prices tab')
  })
})

describe('loading prices', () => {
  beforeEach(() => db.games.clear())

  it('changes only the price of matching owned games', () => {
    const others = [
      game('complete', { condition: 'Complete' }),
      game('other number', { priceId: '1' }),
      game('wanted', { wanted: true, value: undefined, valuedAt: undefined }),
      game('newer', { valuedAt: 60 }),
    ]
    const { changed, missing } = newPrices([game('a'), game('unpriced', { value: undefined, valuedAt: undefined }), ...others], file, 99)
    expect(changed).toEqual([game('a', { value: 4100, valuedAt: 50, updatedAt: 99 }), game('unpriced', { value: 4100, valuedAt: 50, updatedAt: 99 })])
    expect(missing).toBe(2)
  })
  it('matches games with no number on title and console, and links them for next time', () => {
    const bare = (id: string, over: Partial<Game> = {}) => game(id, { priceId: undefined, value: undefined, valuedAt: undefined, ...over })
    const { changed, missing } = newPrices([bare('a', { title: 'contra' }), bare('b', { console: 'Genesis' }), bare('c', { title: 'Contra Force' })], file, 99)
    expect(changed).toEqual([game('a', { title: 'contra', value: 4100, valuedAt: 50, updatedAt: 99 })])
    expect(missing).toBe(2)
  })
  it('saves them, and hands back the old records so it can be undone', async () => {
    await db.games.bulkAdd([game('a'), game('b', { condition: 'Sealed' })])
    expect(await loadPrices(file)).toEqual({ before: [game('a')], missing: 1 })
    expect((await db.games.get('a'))?.value).toBe(4100)
    expect(await db.games.get('b')).toEqual(game('b', { condition: 'Sealed' }))
    expect((await loadPrices(file)).before).toEqual([])
  })
})

it("links to eBay's sold listings", () =>
  expect(soldLink({ title: 'Q&A', console: 'NES' })).toBe('https://www.ebay.com/sch/i.html?_nkw=Q%26A+NES&LH_Sold=1&LH_Complete=1'))
