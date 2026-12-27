import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useRef, useState } from 'react'
import { saveCover } from './covers'
import { db } from './db'
import type { Game } from './games'
import { saveCovers, type SaveResult } from './saveCovers'

const covers = (n: number) => `${n} ${n === 1 ? 'cover' : 'covers'}`

/** Pictures are about 400 KB each to download. */
const size = (n: number) => (n < 3 ? 'under 1 MB' : `about ${Math.round(n * 0.4)} MB`)

function outcome({ saved, missing, ended }: SaveResult): string {
  const did = saved ? `Saved ${covers(saved)}.` : ''
  if (ended === 'connection') return `${did} The download stopped. Check your connection, then carry on.`.trim()
  if (ended === 'full') return `${did} Your device is out of storage. Free some space, then carry on.`.trim()
  if (missing.length) return `${did} ${covers(missing.length)} couldn't be found.`.trim()
  return did
}

interface Props {
  games: Game[]
  /** Told how it went only when this panel isn't on screen to show it. */
  onDone: (message: string) => void
}

/** Saves all the box art in one go, so it shows in a store with no signal. Carries on while the menu is closed. */
export function CoverPanel({ games, onDone }: Props) {
  const box = useRef<HTMLElement>(null)
  const stop = useRef<AbortController | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [message, setMessage] = useState('')
  const [gone, setGone] = useState<string[]>([])

  const wanted = useMemo(() => [...new Set(games.flatMap((g) => g.cover || []))], [games])
  const saved = useLiveQuery(async () => new Set(await db.covers.where('id').anyOf(wanted).primaryKeys()), [wanted])
  const missing = saved && wanted.filter((id) => !saved.has(id) && !gone.includes(id))

  async function start(ids: string[]) {
    stop.current = new AbortController()
    setMessage('')
    setProgress({ done: 0, total: ids.length })
    // Ask the browser not to clear them when space runs low.
    void navigator.storage?.persist?.()
    const result = await saveCovers(ids, saveCover, (done) => setProgress({ done, total: ids.length }), stop.current.signal)
    setProgress(null)
    setGone((before) => [...before, ...result.missing])
    const text = outcome(result)
    setMessage(text)
    if (text && !box.current?.getClientRects().length) onDone(text)
  }

  return (
    <section ref={box} className="backup">
      <h2>Box art</h2>
      {progress ? (
        <>
          <p>
            Saving {Math.min(progress.done + 1, progress.total)} of {progress.total}. Keep the app open until it's done.
          </p>
          <progress aria-label="Box art saved" value={progress.done} max={progress.total} />
          <div className="backup-actions">
            <button type="button" className="secondary" onClick={() => stop.current?.abort()}>
              Stop
            </button>
          </div>
        </>
      ) : (
        <>
          {message && <p role="status">{message}</p>}
          {missing && missing.length > 0 && (
            <>
              <p>
                {covers(missing.length)} {missing.length === 1 ? "isn't" : "aren't"} on this device yet, so {missing.length === 1 ? "it won't" : "they won't"} show without a signal. This downloads{' '}
                {size(missing.length)}, so Wi-Fi is best.
              </p>
              <div className="backup-actions">
                <button type="button" className="secondary" onClick={() => void start(missing)}>
                  Save {covers(missing.length)}
                </button>
              </div>
            </>
          )}
          {missing?.length === 0 && wanted.length > gone.length && <p>{gone.length ? 'The rest of' : 'All'} your box art is on this device, so it shows without a signal.</p>}
        </>
      )}
      <p className="credits">
        Box art comes from the{' '}
        <a href="https://github.com/libretro-thumbnails/libretro-thumbnails" target="_blank" rel="noreferrer">
          libretro-thumbnails
        </a>{' '}
        project.
      </p>
    </section>
  )
}
