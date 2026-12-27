import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { checklist, filterChecklist, type Listed } from './checklist'
import { COVER_REPOS } from './coverRepos'
import { addMany, db, undoAddMany } from './db'
import type { Game } from './games'

const load = (console: string) => {
  const [slug, repo] = COVER_REPOS[console]
  return checklist({ console, repo, names: JSON.parse(readFileSync(`public/covers/${slug}.json`, 'utf8')) as string[] })
}
const find = (list: Listed[], title: string) => list.find((g) => g.title === title)

describe('checklists from the real lists', () => {
  it('has something to browse for every console, each game once', () => {
    for (const console of Object.keys(COVER_REPOS)) {
      const list = load(console)
      expect(list.filter((g) => g.common).length, console).toBeGreaterThan(5)
      expect(new Set(list.map((g) => g.cover)).size, console).toBe(list.length)
    }
  })
  it.each([
    ['SNES', 'Super Metroid'], ['SNES', 'Chrono Trigger'], ['PS1', 'Final Fantasy VII'], ['PS2', 'Shadow of the Colossus'],
    ['Xbox', 'Halo: Combat Evolved'], ['Game Boy', 'Super Mario Land'], ['Game Boy', 'Tetris'], ['Genesis', 'Sonic The Hedgehog'], ['GameCube', 'Metroid Prime'],
  ])('lets you browse to %s %s', (console, title) => expect(find(load(console), title)?.common).toBe(true))
  it('keeps downloads and modern releases out of browsing, but searchable', () => {
    const wii = load('Wii')
    const download = wii.find((g) => g.cover.includes('(WiiWare)'))!
    expect(download.common).toBe(false)
    expect(filterChecklist(wii, download.title)).toContainEqual(download)
  })
  it('sorts past leading articles and groups by letter', () => {
    const n64 = load('N64')
    expect(find(n64, 'The Legend of Zelda: Ocarina of Time')?.letter).toBe('L')
    expect(n64[0].letter).toBe('#')
    const letters = n64.map((g) => g.letter)
    expect(letters).toEqual([...letters].sort())
  })
  it('names the region of games with no American version', () => {
    const [first] = filterChecklist(load('SNES'), 'Terranigma')
    expect(first).toMatchObject({ common: false, region: 'Europe' })
  })
  it('forgives a misspelling', () => expect(filterChecklist(load('PS1'), 'metal geer solid')[0].title).toBe('Metal Gear Solid'))
})

describe('adding many games', () => {
  const pick = (title: string): Listed => ({ title, console: 'SNES', cover: `r/${title} (USA)`, region: '', common: true, letter: 'A' })
  const wish: Game = { id: 'w', title: 'EarthBound', console: 'SNES', condition: '', notes: 'Cart only', wanted: true, maxPrice: 15000, createdAt: 1, updatedAt: 1 }
  const owned: Game = { id: 'o', title: 'Zelda Link to the Past', console: 'SNES', condition: 'Complete', notes: '', cover: 'r/Zelda (USA)', createdAt: 1, updatedAt: 1 }
  beforeEach(async () => {
    await db.games.clear()
    await db.games.bulkAdd([wish, owned])
  })

  it('adds new games, moves wished ones over, skips owned ones, and can be undone', async () => {
    const result = await addMany([pick('Super Metroid'), pick('EarthBound'), pick('Zelda')], 'Game only')
    expect(result.count).toBe(2)
    const games = await db.games.toArray()
    expect(games).toHaveLength(3)
    expect(games.find((g) => g.title === 'Super Metroid')).toMatchObject({ console: 'SNES', condition: 'Game only', cover: 'r/Super Metroid (USA)' })
    const moved = await db.games.get('w')
    expect(moved).toMatchObject({ notes: 'Cart only', condition: 'Game only' })
    expect(moved).not.toHaveProperty('wanted')
    expect(moved).not.toHaveProperty('maxPrice')
    expect(await db.games.get('o')).toEqual(owned)
    await undoAddMany(result)
    expect((await db.games.toArray()).sort((a, b) => a.id.localeCompare(b.id))).toEqual([owned, wish])
  })
})
