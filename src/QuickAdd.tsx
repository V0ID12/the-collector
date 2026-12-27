import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { checklist, filterChecklist, type Listed } from './checklist'
import { COVER_REPOS } from './coverRepos'
import { titleList } from './covers'
import { addMany, alreadyLogged, type AddedMany } from './db'
import { CONDITIONS, CONSOLES, type Condition, type Game } from './games'

/** Lists up to this long are shown whole; longer ones are browsed by letter. */
const WHOLE = 150
const MOST_RESULTS = 100
const TICKED = 'ticked'

interface Props {
  startConsole: string
  games: Game[]
  onClose: () => void
  onAdded: (result: AddedMany) => void
}

const countOf = (n: number) => `${n} ${n === 1 ? 'game' : 'games'}`

/** Tick off everything on a shelf, then add it in one go. */
export function QuickAdd({ startConsole, games, onClose, onAdded }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const top = useRef<HTMLDivElement>(null)
  const [console, setConsole] = useState(COVER_REPOS[startConsole] ? startConsole : '')
  const [loaded, setLoaded] = useState<{ console: string; list: Listed[] | null }>()
  const [filter, setFilter] = useState('')
  const [section, setSection] = useState('')
  const [picks, setPicks] = useState<ReadonlyMap<string, Listed>>(new Map())
  const [condition, setCondition] = useState<Condition | ''>('')
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const busy = useRef(false)
  const leaving = useRef(false)

  useEffect(() => dialog.current?.showModal(), [])

  useEffect(() => {
    if (!console) return
    let current = true
    titleList(console).then(
      (names) => current && setLoaded({ console, list: checklist(names) }),
      () => current && setLoaded({ console, list: null }),
    )
    return () => {
      current = false
      setLoaded(undefined)
    }
  }, [console, attempt])

  const ready = loaded?.console === console ? loaded : undefined
  const common = useMemo(() => ready?.list?.filter((g) => g.common) ?? [], [ready])
  const letters = useMemo(() => (common.length > WHOLE ? [...new Set(common.map((g) => g.letter))] : []), [common])
  const typed = useDeferredValue(filter.trim())
  const results = useMemo(() => (ready?.list && typed ? filterChecklist(ready.list, typed) : []), [ready, typed])
  const logged = useMemo(() => alreadyLogged(games), [games])

  const showTicked = section === TICKED && !typed
  const letter = letters.includes(section) ? section : letters.includes('A') ? 'A' : letters[0]
  const shown = typed ? results.slice(0, MOST_RESULTS) : showTicked ? [...picks.values()] : letter ? common.filter((g) => g.letter === letter) : common

  function toggle(game: Listed) {
    const next = new Map(picks)
    if (!next.delete(game.cover)) next.set(game.cover, game)
    setPicks(next)
  }

  function show(next: string) {
    setSection(next)
    setFilter('')
    top.current?.scrollIntoView({ block: 'start' })
  }

  function mayClose() {
    leaving.current ||= !picks.size || window.confirm(`Close without adding ${countOf(picks.size)}?`)
    return leaving.current
  }

  async function save() {
    if (busy.current || !picks.size) return
    busy.current = true
    try {
      const result = await addMany([...picks.values()], condition)
      if (console) localStorage.setItem('last-console', console)
      // Ask the browser not to clear the collection when space runs low.
      void navigator.storage?.persist?.()
      onAdded(result)
    } catch {
      setError("The games couldn't be saved. Your device may be out of storage. Free some space and try again.")
    } finally {
      busy.current = false
    }
  }

  return (
    <dialog
      ref={dialog}
      className="sheet quick"
      aria-labelledby="quick-title"
      onCancel={(e) => {
        if (e.cancelable && !mayClose()) e.preventDefault()
      }}
      onClose={() => {
        // Browsers can insist on closing when Back or Escape is pressed again, so ask here too and reopen.
        if (mayClose()) onClose()
        else dialog.current?.showModal()
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          ;(document.activeElement as HTMLElement | null)?.blur() // Put the phone keyboard away.
        }}
      >
        <div className="sheet-head">
          <h2 id="quick-title">Quick add</h2>
          <button type="button" className="quiet" onClick={() => mayClose() && dialog.current?.close()}>
            Close
          </button>
        </div>

        <div className="quick-choices">
          <div className="field">
            <label htmlFor="quick-console">Console</label>
            <select
              id="quick-console"
              value={console}
              onChange={(e) => {
                setConsole(e.target.value)
                setFilter('')
                setSection('')
              }}
            >
              <option value="">Choose a console</option>
              {Object.entries(CONSOLES).map(([maker, names]) => (
                <optgroup key={maker} label={maker}>
                  {names.filter((c) => COVER_REPOS[c]).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="quick-condition">Condition for all</label>
            <select id="quick-condition" value={condition} onChange={(e) => setCondition(e.target.value as Condition | '')}>
              <option value="">Not set</option>
              {CONDITIONS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        {!console && <p className="price-intro">Choose a console, then tick every game you own. You can switch consoles and keep your ticks.</p>}
        {console && !ready && <p className="price-intro">Loading titles…</p>}
        {ready && !ready.list && (
          <div>
            <p className="problem" role="alert">
              The {console} title list isn't on this device yet. Connect to the internet and try again.
            </p>
            <button type="button" className="secondary retry" onClick={() => setAttempt(attempt + 1)}>
              Try again
            </button>
          </div>
        )}

        {(ready?.list || showTicked) && (
          <div ref={top} className="quick-body">
            {ready?.list && (
              <input
                type="text"
                className="quick-filter"
                aria-label={`Search ${console} games`}
                placeholder={`Search ${console} games`}
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            )}
            <div className="filters" role="group" aria-label="Show">
              <button type="button" aria-pressed={showTicked} disabled={!picks.size} onClick={() => show(TICKED)}>
                Ticked <span>{picks.size}</span>
              </button>
              {letters.length ? (
                letters.map((l) => (
                  <button key={l} type="button" aria-label={l === '#' ? 'Numbers' : l} aria-pressed={!typed && !showTicked && l === letter} onClick={() => show(l)}>
                    {l}
                  </button>
                ))
              ) : (
                <button type="button" aria-pressed={!typed && !showTicked} onClick={() => show('')}>
                  All <span>{common.length}</span>
                </button>
              )}
            </div>

            {typed && !results.length && <p className="price-intro">No {console} title matches “{typed}”. Close this and use Add a game to type it in.</p>}
            <ul className="ticks">
              {shown.map((g) => {
                const same = logged(g)
                const have = same.some((s) => !s.wanted)
                const side = [showTicked && g.console, g.region, have ? 'have it' : same.length > 0 && 'on wishlist'].filter(Boolean)
                return (
                  <li key={g.cover}>
                    <label>
                      <input type="checkbox" checked={have || picks.has(g.cover)} disabled={have} onChange={() => toggle(g)} />
                      <span>{g.title}</span>
                      {side.length > 0 && <span className={have ? 'side have' : same.length ? 'side want' : 'side'}>{side.join(', ')}</span>}
                    </label>
                  </li>
                )
              })}
            </ul>
            {typed && results.length > MOST_RESULTS && <p className="price-intro">Showing the first {MOST_RESULTS}. Type more of the title to narrow it down.</p>}
          </div>
        )}

        <div className="quick-save">
          {error && (
            <p className="problem" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="primary" disabled={!picks.size} onClick={() => void save()}>
            {picks.size ? `Add ${countOf(picks.size)}` : 'Tick the games you own'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
