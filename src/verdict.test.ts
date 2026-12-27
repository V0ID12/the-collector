import { expect, it } from 'vitest'
import type { Game } from './games'
import { search } from './match'
import { decide } from './verdict'

const game = (title: string, console: string, over: Partial<Game> = {}): Game => ({
  id: title + console, title, console, condition: '', notes: '', createdAt: 1, updatedAt: 1, ...over,
})
const own = [
  game('Zelda Ocarina of Time', 'N64'),
  game('Contra', 'NES'),
  game('Mega Man X', 'SNES'),
  game('Tetris', 'NES'),
  game('Tetris', 'Game Boy'),
  game('Tetris', 'NES', { id: 'spare' }),
  game('Chrono Cross', 'PS1'),
]
const want = [
  game('Super Metroid', 'SNES', { wanted: true, maxPrice: 4000 }),
  game('Contra', 'Genesis', { wanted: true }),
  game('Mega Man X2', 'SNES', { wanted: true }),
  game('The Legend of Zelda: Ocarina of Time', 'N64', { wanted: true }),
]
const ask = (query: string) => decide(query, search(own, query), search(want, query))

it('puts owning ahead of wanting, and mentions both', () =>
  expect(ask('contra')).toEqual({ tone: 'owned', heading: 'Yes, you have Contra', detail: 'Also on your wishlist for Genesis.', hit: own[1] }))

it('lists where the copies are when there are several', () => {
  const { heading, detail, hit } = ask('tetris')
  expect(heading).toBe('Yes, you have Tetris')
  expect(detail).toBe('On NES and Game Boy, 3 copies in total.')
  expect(hit).toBeUndefined()
})

it('names the game when only part of its title was typed, since it may be another one', () => {
  expect(ask('zelda ocarina')).toMatchObject({ tone: 'maybe' }) // It's on the wishlist too.
  const { tone, heading, detail, hit } = ask('chrono')
  expect(tone).toBe('owned')
  expect(heading).toBe('You have Chrono Cross')
  expect(heading).not.toMatch(/^Yes/)
  expect(detail).toContain('different game')
  expect(hit?.title).toBe('Chrono Cross')
  expect(ask('chrono trigger').tone).not.toBe('owned')
})

it("doesn't answer yes to a letter or two", () => expect(ask('ch')).toMatchObject({ tone: 'maybe', heading: '1 of your games matches' }))

it('counts titles, not copies', () => {
  const marios = [game('Super Mario Bros', 'NES'), game('Super Mario Bros', 'NES', { id: 'spare' }), game('Super Mario 64', 'N64')]
  expect(decide('super mario', search(marios, 'super mario'), search([], ''))).toMatchObject({ tone: 'maybe', heading: '2 of your games match' })
})

it('says when it is on the wishlist, with the most to pay', () =>
  expect(ask('super metroid')).toEqual({ tone: 'wanted', heading: 'On your wishlist', detail: "Super Metroid on SNES, up to $40.00. You don't have it yet." }))

it('never says you lack a wanted game that may be owned under a shorter name', () => {
  const { tone, detail } = ask('The Legend of Zelda: Ocarina of Time')
  expect(tone).toBe('wanted')
  expect(detail).toContain('You have similar titles')
})

it('says where half-typed titles were found', () => {
  expect(ask('mega man')).toMatchObject({ tone: 'maybe', heading: '2 titles match' })
  expect(ask('mega man').detail).toContain('1 in your collection, 1 on your wishlist')
  expect(ask('super met').detail).toContain('Only on your wishlist')
})

it('handles misspellings and misses', () => {
  expect(ask('super metriod')).toMatchObject({ tone: 'maybe', heading: 'No exact match' })
  expect(ask('halo')).toMatchObject({ tone: 'missing', heading: 'Not in your collection' })
})
