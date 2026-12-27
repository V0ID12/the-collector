import { expect, it } from 'vitest'
import { CoverMissing, saveCovers } from './saveCovers'

const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const never = new AbortController().signal
const tick = () => new Promise((r) => setTimeout(r, 1))

it('saves every cover once, a few at a time, and counts up to the end', async () => {
  const [seen, steps]: [string[], number[]] = [[], []]
  let [now, most] = [0, 0]
  const save = async (id: string) => {
    seen.push(id)
    most = Math.max(most, ++now)
    await tick()
    now--
  }
  expect(await saveCovers(ids, save, (n) => steps.push(n), never)).toEqual({ saved: 8, missing: [] })
  expect(seen).toEqual(ids)
  expect(most).toBe(3)
  expect(steps).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
})

it('carries on past a cover that no longer exists', async () => {
  const save = async (id: string) => {
    if (id === 'b') throw new CoverMissing()
  }
  expect(await saveCovers(ids, save, () => {}, never)).toEqual({ saved: 7, missing: ['b'] })
})

it.each([
  ['connection', new TypeError('Failed to fetch')],
  ['full', new DOMException('', 'QuotaExceededError')],
  ['full', Object.assign(new Error(), { name: 'AbortError', inner: { name: 'QuotaExceededError' } })],
] as const)('ends early on a %s problem instead of failing one by one', async (ended, error) => {
  let tries = 0
  const save = async () => {
    await tick()
    if (++tries > 2) throw error
  }
  const result = await saveCovers(ids, save, () => {}, never)
  expect(result).toEqual({ saved: 2, missing: [], ended })
  expect(tries).toBeLessThan(ids.length)
})

it('stops when asked, keeping what is already on its way', async () => {
  const stop = new AbortController()
  const save = async (id: string) => {
    await tick()
    if (id === 'a') stop.abort()
  }
  expect(await saveCovers(ids, save, () => {}, stop.signal)).toEqual({ saved: 3, missing: [], ended: 'stopped' })
})
