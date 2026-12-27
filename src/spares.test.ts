import { expect, it } from 'vitest'
import type { Game } from './games'
import { findDuplicates, groupCopies } from './spares'

const game = (id: string, title: string, over: Partial<Game> = {}): Game => ({
  id, title, console: 'NES', condition: 'Game only', notes: '', createdAt: 1, updatedAt: 1, ...over,
})
const ids = (games: Game[]) => findDuplicates(games).map((d) => [d.keep.id, ...d.spares.map((g) => g.id)])

it('keeps the best condition, then the most valuable, then the first logged', () => {
  expect(ids([
    game('blank', 'Contra', { condition: '', value: 9999 }), game('loose', 'Contra', { value: 5000 }), game('boxed', 'Contra', { condition: 'Complete', value: 100 }),
    game('unpriced', 'Contra'), game('sealed', 'Contra', { condition: 'Sealed' }),
  ])).toEqual([['sealed', 'boxed', 'loose', 'unpriced', 'blank']])
  expect(ids([game('b', 'Contra', { createdAt: 2 }), game('a', 'Contra', { createdAt: 1 })])).toEqual([['a', 'b']])
})
it('puts the most valuable spares first', () => {
  const pair = (title: string, value: number) => [game(`${title}1`, title, { value }), game(`${title}2`, title, { value, createdAt: 2 })]
  expect(ids([...pair('Cheap', 100), ...pair('Dear', 900), ...pair('Also cheap', 100)]).map(([first]) => first)).toEqual(['Dear1', 'Also cheap1', 'Cheap1'])
})
it('sees through spelling, and uses box art when the title is written differently', () => {
  expect(ids([game('a', 'Legend of Zelda, The'), game('b', 'The Legend of Zelda', { createdAt: 2 })])).toEqual([['a', 'b']])
  expect(ids([game('a', 'Zelda OOT', { cover: 'r/x' }), game('b', 'Ocarina of Time', { cover: 'r/x', createdAt: 2 })])).toEqual([['a', 'b']])
})
it('does not call different games spares', () => {
  expect(ids([
    game('nes', 'Tetris'), game('gb', 'Tetris', { console: 'Game Boy' }),
    game('m2', 'Mega Man 2', { cover: '' }), game('m3', 'Mega Man 3', { cover: '' }),
    game('gold', 'Zelda', { priceId: '1', cover: 'r/z' }), game('gray', 'Zelda', { priceId: '2', cover: 'r/z' }),
    game('sym1', '???'), game('sym2', '!!!'),
  ])).toEqual([])
})
it('groups every game once, with single copies on their own', () => {
  const groups = groupCopies([game('a', 'Contra'), game('b', 'Tetris'), game('c', 'Contra', { condition: 'Complete' }), game('d', 'Contra', { console: 'Arcade' })])
  expect(groups.map((g) => g.map((x) => x.id))).toEqual([['c', 'a'], ['b'], ['d']])
})
