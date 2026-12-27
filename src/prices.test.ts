import { expect, it } from 'vitest'
import type { Game } from './games'
import { gamesToPrice, priceQueue } from './prices'

const game = (title: string, value?: number, valuedAt?: number): Game => ({
  id: title, title, console: 'NES', condition: '', notes: '', value, valuedAt, createdAt: 1, updatedAt: 1,
})
const owned = [game('Contra', 3000, 50), game('Tetris', 500, 20), game('Mega Man', 9000, 20), game('Paperboy'), game('Free Demo', 0, 90), game('Metroid', 800)]
const titles = (order: Parameters<typeof gamesToPrice>[1]) => gamesToPrice(owned, order).map((g) => g.title)

it('puts undated prices first, then the oldest, with the most valuable leading a tie', () =>
  expect(titles('oldest')).toEqual(['Metroid', 'Mega Man', 'Tetris', 'Contra', 'Free Demo']))
it('puts the most valuable first', () => expect(titles('highest')).toEqual(['Mega Man', 'Contra', 'Metroid', 'Tetris', 'Free Demo']))
it('lists games with no price, but not ones worth nothing', () => expect(titles('none')).toEqual(['Paperboy']))
it('leaves the given list in its own order', () => expect(owned[0].title).toBe('Contra'))

it('prices copies in the same condition together, and skips copies that have a price', () => {
  const copy = (id: string, title: string, condition: Game['condition'], value?: number): Game => ({ ...game(title, value), id, condition })
  const shelf = [copy('t1', 'Tetris', 'Game only'), copy('c1', 'Contra', 'Game only'), copy('t2', 'Tetris', 'Complete'), copy('t3', 'Tetris', 'Game only'), copy('c2', 'Contra', 'Game only', 3000)]
  const queue = priceQueue(shelf).map((copies) => copies.map((g) => g.id).join(' '))
  expect(queue[0]).toBe('c1')
  expect(queue.slice(1).sort()).toEqual(['t1 t3', 't2'])
})
