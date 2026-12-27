/** The art itself is gone or unreadable, so trying again won't help. */
export class CoverMissing extends Error {}

export interface SaveResult {
  saved: number
  /** Covers that don't exist any more. */
  missing: string[]
  /** Why it ended early, if it did. */
  ended?: 'stopped' | 'full' | 'connection'
}

const AT_ONCE = 3

/**
 * Saves covers a few at a time. One missing cover doesn't matter, but a lost connection or a full device
 * would fail every one after it, so that ends the run. Covers already saved stay saved.
 */
export async function saveCovers(ids: string[], save: (id: string) => Promise<void>, onProgress: (done: number) => void, signal: AbortSignal): Promise<SaveResult> {
  const waiting = [...ids]
  const result: SaveResult = { saved: 0, missing: [] }

  async function work() {
    while (waiting.length && !result.ended) {
      if (signal.aborted) {
        result.ended = 'stopped'
        return
      }
      const id = waiting.shift()!
      try {
        await save(id)
        result.saved++
      } catch (e) {
        if (e instanceof CoverMissing) result.missing.push(id)
        else {
          result.ended ??= isFull(e) ? 'full' : 'connection'
          return
        }
      }
      onProgress(result.saved + result.missing.length)
    }
  }

  await Promise.all(Array.from({ length: AT_ONCE }, work))
  return result
}

/** Dexie sometimes wraps the browser's own error. */
function isFull(e: unknown): boolean {
  const { name, inner } = (e ?? {}) as { name?: string; inner?: { name?: string } }
  return name === 'QuotaExceededError' || inner?.name === 'QuotaExceededError'
}
