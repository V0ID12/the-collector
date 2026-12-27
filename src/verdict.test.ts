import { expect, it } from 'vitest'
import type { Game } from './games'
import { search } from './match'
import { decide } from './verdict'

const game = (title: string, console: string, over: Partial<Game> = {}): Game => ({
  id: title + console, title, console, condition: '', notes: '', createdAt: 1, updatedAt: 1, ...over,
})
const own = [game('Zelda Ocarina of Time', 'N64'), game('Contra', 'NES'), game('Mega Man X', 'SNES')]
const want = [
  game('Super Metroid', 'SNES', { wanted: true, maxPrice: 4000 }),
  game('Contra', 'Genesis', { wanted: true }),
  game('Mega Man X2', 'SNES', { wanted: true }),
  game('The Legend of Zelda: Ocarina of Time', 'N64', { wanted: true }),
]
const ask = (query: string) => decide(query, search(own, query), search(want, query))

it('puts owning ahead of wanting, and mentions both', () =>
  expect(ask('contra')).toEqual({ tone: 'owned', heading: 'Yes, you have it', detail: 'Contra on NES. Also on your wishlist for Genesis.' }))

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
