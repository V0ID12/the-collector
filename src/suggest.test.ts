import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COVER_REPOS } from './coverRepos'
import { readableTitle, suggestTitles } from './suggest'

const list = (console: string) => {
  const [slug, repo] = COVER_REPOS[console]
  return { console, repo, names: JSON.parse(readFileSync(`public/covers/${slug}.json`, 'utf8')) as string[] }
}
const titles = (typed: string, ...consoles: string[]) => suggestTitles(typed, consoles.map(list)).map((s) => s.title)

it.each([
  ['Legend of Zelda, The - Ocarina of Time (USA)', 'The Legend of Zelda: Ocarina of Time'],
  ['Last Starfighter, The (USA)', 'The Last Starfighter'],
  ['Track _ Field II (USA)', 'Track & Field II'],
  ['Where in Time Is Carmen Sandiego_ (USA)', 'Where in Time Is Carmen Sandiego?'],
  ['Mega Man 2 (USA)', 'Mega Man 2'],
])('writes %j as %j', (name, title) => expect(readableTitle(name)).toBe(title))

describe('suggestions from the real lists', () => {
  it.each([
    ['chrono tr', 'SNES', 'Chrono Trigger'],
    ['zelda oc', 'N64', 'The Legend of Zelda: Ocarina of Time'],
    ['mega man', 'NES', 'Mega Man'],
    ['ff7', 'PS1', 'Final Fantasy VII'],
    ['castelvania', 'NES', 'Castlevania'],
    ['halo', 'Xbox', 'Halo: Combat Evolved'],
    ['resident evil 4', 'GameCube', 'Resident Evil 4'],
    ['sonic', 'Genesis', 'Sonic The Hedgehog'],
  ])('typing %j on %s offers %j', (typed, console, title) => expect(titles(typed, console)).toContain(title))

  it('says which console each comes from when several are searched', () =>
    expect(suggestTitles('castlevania', [list('NES'), list('N64')]).map((s) => s.console)).toEqual(expect.arrayContaining(['NES', 'N64'])))
  it('waits for two letters and stays short', () => {
    expect(titles('m', 'NES')).toEqual([])
    expect(titles('ma', 'NES')).toHaveLength(6)
  })
  it('offers nothing for nonsense', () => expect(titles('qqqzzzxxx', 'NES')).toEqual([]))
})
