import { describe, expect, it } from 'vitest'
import type { Game } from './games'
import { almostMatches, matches, rankCovers, sameTitle, search } from './match'

const game = (title: string, console = 'NES'): Game => ({ id: title + console, title, console, condition: '', notes: '', createdAt: 0, updatedAt: 0 })

describe('matches', () => {
  it.each([
    ['zelda', 'The Legend of Zelda'],
    ['the legend of zelda', 'Legend of Zelda, The'],
    ['final fantasy 7', 'Final Fantasy VII'],
    ['final fantasy VII', 'Final Fantasy 7'],
    ['megaman 2', 'Mega Man 2'],
    ['mega man', 'MegaMan X'],
    ['pokemon', 'Pokémon Red Version'],
    ['fzero', 'F-Zero'],
    ['pac man', 'Pac-Man'],
    ['ff7', 'Final Fantasy VII'],
    ['smb3', 'Super Mario Bros. 3'],
    ['kirbys', "Kirby's Adventure"],
    ['ratchet & clank', 'Ratchet and Clank'],
    ['mario 3', 'Super Mario Bros. 3'],
    ['chrono tr', 'Chrono Trigger'],
    ['v', 'Vagrant Story'],
    ['the', 'The Lion King'],
    ['th', 'The Lion King'],
    ['ドラゴン', 'ドラゴンクエスト'],
  ])('finds %j in %j', (query, title) => expect(matches(query, title)).toBe(true))

  it.each([
    ['mega man 3', 'Mega Man 2'],
    ['chrono cross', 'Chrono Trigger'],
    ['1942', '1943'],
    ['', 'Contra'],
    ['!!!', 'Contra'],
  ])('does not find %j in %j', (query, title) => expect(matches(query, title)).toBe(false))
})

describe('almostMatches', () => {
  it.each([
    ['zleda', 'The Legend of Zelda'],
    ['castelvania', 'Castlevania'],
    ['chrono triger', 'Chrono Trigger'],
    ['metriod', 'Super Metroid'],
    ['The Legend of Zelda: Ocarina of Time', 'Zelda Ocarina of Time'],
    ['Madden NFL 99', 'Madden 99'],
    ["Mike Tyson's Punch-Out!!", 'Punch-Out'],
  ])('suggests %j is %j', (query, title) => expect(almostMatches(query, title)).toBe(true))

  it.each([
    ['1942', '1943'],
    ['mega man 3', 'Mega Man 2'],
    ['contra', 'Castlevania'],
  ])('does not suggest %j is %j', (query, title) => expect(almostMatches(query, title)).toBe(false))
})

it('treats spelling variants as the same title, and sequels as different', () => {
  expect(sameTitle('Final Fantasy VII', 'final fantasy 7')).toBe(true)
  expect(sameTitle('Mega Man', 'Megaman')).toBe(true)
  expect(sameTitle('Mega Man', 'Mega Man 2')).toBe(false)
  expect(sameTitle('', '')).toBe(false)
})

it('separates exact, partial and close results', () => {
  const games = [game('Contra'), game('Super Contra'), game('Contra', 'SNES'), game('Tetris')]
  expect(search(games, 'contra')).toMatchObject({ exact: [{ console: 'NES' }, { console: 'SNES' }], partial: [{ title: 'Super Contra' }], close: [] })
  expect(search(games, 'tetirs').close.map((g) => g.title)).toEqual(['Tetris'])
})

describe('rankCovers', () => {
  const names = [
    'Mega Man (USA)', 'Mega Man 2 (USA)', 'Mega Man 3 (USA)', 'Solstice (Japan)', 'Solstice - The Quest for the Staff of Demnos (USA)',
    'Legend of Zelda, The - Ocarina of Time (USA)', "Legend of Zelda, The - Majora's Mask (USA)", 'Madden NFL 99 (USA)', 'Madden NFL 2000 (USA)',
    'Virtual Pool 64 (USA)', "Toy Story 2 - Buzz l'Eclair (France)", 'Toy Story 2 - Buzz Lightyear to the Rescue! (USA)', 'NFL (USA)',
  ]
  it.each([
    ['Mega Man 2', 'Mega Man 2 (USA)'],
    ['Zelda Ocarina of Time', 'Legend of Zelda, The - Ocarina of Time (USA)'],
    ['Madden 99', 'Madden NFL 99 (USA)'],
    ['Virtual Pool', 'Virtual Pool 64 (USA)'],
    ['Toy Story 2', 'Toy Story 2 - Buzz Lightyear to the Rescue! (USA)'],
    ['Solstice', 'Solstice - The Quest for the Staff of Demnos (USA)'],
  ])('is sure about %j', (title, name) => expect(rankCovers(title, names)).toMatchObject({ sure: true, names: expect.arrayContaining([name]) }))
  it.each(['Mega Man 7', 'Zelda', 'NFL Football', 'Earthbound'])('does not guess for %j', (title) =>
    expect(rankCovers(title, names).sure).toBe(false))
  it('puts the best match first', () => expect(rankCovers('Toy Story 2', names).names[0]).toContain('USA'))
})
