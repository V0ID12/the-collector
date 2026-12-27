import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BackupPanel } from './BackupPanel'
import { Cover } from './Cover'
import { findCovers, saveListsForOffline } from './covers'
import { db } from './db'
import { GameForm, type Draft } from './GameForm'
import { compareConsoles, compareTitles, makerOf, type Game } from './games'
import { search } from './match'
import { formatMoney } from './money'

interface Toast {
  message: string
  undo?: () => void
}

const countOf = (n: number) => `${n} ${n === 1 ? 'game' : 'games'}`

/** "50 games, $718.40". The amount covers only games that have a value. */
function summarize(games: Game[]): string {
  const total = games.reduce((sum, g) => sum + (g.value ?? 0), 0)
  return total ? `${countOf(games.length)}, ${formatMoney(total)}` : countOf(games.length)
}

/** Games already looked up this session, so ones without box art aren't searched for again and again. */
const lookedUp = new Set<string>()

export function App() {
  const loaded = useLiveQuery(async () => {
    try {
      return { games: await db.games.toArray() }
    } catch {
      return { games: [], failed: true }
    }
  })
  const [query, setQuery] = useState('')
  const [chosenConsole, setChosenConsole] = useState('')
  const [form, setForm] = useState<{ editing?: Game; draft: Draft } | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const searchBox = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), toast.undo ? 8000 : 4000)
    return () => clearTimeout(timer)
  }, [toast])

  const games = useMemo(() => loaded?.games ?? [], [loaded])
  const shelves = useMemo(() => {
    const byConsole = new Map<string, Game[]>()
    for (const g of games) byConsole.set(g.console, [...(byConsole.get(g.console) ?? []), g])
    return [...byConsole].sort(([a], [b]) => compareConsoles(a, b)).map(([name, list]) => ({ name, list: list.sort(compareTitles) }))
  }, [games])

  // Once the app has settled, save the title lists so suggestions work with no signal.
  useEffect(() => {
    const timer = setTimeout(() => void saveListsForOffline().catch(() => {}), 3000)
    return () => clearTimeout(timer)
  }, [])

  // Match box art for games that have none yet, such as ones added offline.
  useEffect(() => {
    for (const g of games) {
      const key = `${g.id} ${g.title} ${g.console}`
      if (g.cover !== undefined || lookedUp.has(key)) continue
      lookedUp.add(key)
      findCovers(g.title, g.console).then(
        async ({ ids, sure }) => {
          if (!sure) return
          await db.games.where('id').equals(g.id).modify((now) => {
            // It may have been edited while we were looking.
            if (now.cover === undefined && now.title === g.title && now.console === g.console) now.cover = ids[0]
          })
        },
        () => lookedUp.delete(key),
      )
    }
  }, [games])

  // Deleting a console's last game must not leave an invisible filter behind.
  const activeConsole = shelves.some((s) => s.name === chosenConsole) ? chosenConsole : ''
  const typed = query.trim()
  const results = useMemo(() => search(games, typed), [games, typed])

  const openNew = useCallback(
    (title = '') => setForm({ draft: { title, console: activeConsole || localStorage.getItem('last-console') || '' } }),
    [activeConsole],
  )
  const openGame = useCallback((game: Game) => setForm({ editing: game, draft: game }), [])

  async function remove(game: Game) {
    await db.games.delete(game.id)
    setForm(null)
    setToast({ message: `Deleted ${game.title}`, undo: () => void db.games.put(game).then(() => setToast(null)) })
  }

  if (!loaded) return null

  return (
    <>
      <header className="top">
        <div className="top-inner">
          <div className="brand">
            <h1>The Collector</h1>
            <p>{summarize(games)}</p>
          </div>
          <div className="search">
            <label htmlFor="search">Do I have it?</label>
            <div className="search-field">
              <input
                id="search"
                ref={searchBox}
                type="text"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Type a game title"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur() // Put the phone keyboard away.
                  if (e.key === 'Escape') setQuery('')
                }}
              />
              {query && (
                <button
                  type="button"
                  className="clear"
                  onClick={() => {
                    setQuery('')
                    searchBox.current?.focus()
                  }}
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main>
        {loaded.failed && (
          <p className="problem" role="alert">
            This browser is blocking storage, so games can't be saved. Leave private browsing, or allow site data, then reload.
          </p>
        )}

        {typed ? (
          <Results query={typed} {...results} onOpen={openGame} onAdd={() => openNew(typed)} />
        ) : games.length === 0 ? (
          <section className="empty">
            <h2>No games logged yet</h2>
            <p>Add the games on your shelf. After that, type a title above to see whether you already own it.</p>
          </section>
        ) : (
          <>
            {shelves.length > 1 && (
              <div className="filters" role="group" aria-label="Show one console">
                <button type="button" aria-pressed={!activeConsole} onClick={() => setChosenConsole('')}>
                  All
                </button>
                {shelves.map((s) => (
                  <button key={s.name} type="button" aria-pressed={activeConsole === s.name} onClick={() => setChosenConsole(s.name)}>
                    {s.name} <span>{s.list.length}</span>
                  </button>
                ))}
              </div>
            )}
            {shelves
              .filter((s) => !activeConsole || s.name === activeConsole)
              .map((s) => (
                <section key={s.name} className="shelf">
                  <h2>
                    {s.name} <span>{summarize(s.list)}</span>
                  </h2>
                  <GameList games={s.list} onOpen={openGame} />
                </section>
              ))}
          </>
        )}

        {!typed && !loaded.failed && <BackupPanel games={games} onDone={(message) => setToast({ message })} />}
      </main>

      <div className="dock">
        {toast && (
          <div className="toast">
            <span>{toast.message}</span>
            {toast.undo && (
              <button type="button" onClick={toast.undo}>
                Undo
              </button>
            )}
          </div>
        )}
        <button type="button" className="primary add" onClick={() => openNew(typed && !results.exact.length ? typed : '')}>
          Add a game
        </button>
      </div>
      <p className="sr-only" role="status">
        {toast?.message}
      </p>

      {form && (
        <GameForm
          key={form.editing?.id ?? 'new'}
          editing={form.editing}
          draft={form.draft}
          games={games}
          onClose={() => setForm(null)}
          onSaved={(game, more) => {
            // While adding several, the form shows its own confirmation; a toast would sit behind it.
            if (!more) {
              setToast({ message: form.editing ? `Saved ${game.title}` : `Added ${game.title} (${game.console})` })
              setForm(null)
              // The search was for this game, and it's answered now.
              if (!form.editing) setQuery('')
            }
          }}
          onDelete={remove}
        />
      )}
    </>
  )
}

interface ResultsProps {
  query: string
  exact: Game[]
  partial: Game[]
  close: Game[]
  onOpen: (game: Game) => void
  onAdd: () => void
}

function Results({ query, exact, partial, close, onOpen, onAdd }: ResultsProps) {
  const consoles = [...new Set(exact.map((g) => g.console))].sort(compareConsoles)
  const found = exact.length + partial.length

  return (
    <section className="results">
      <div className={`verdict ${exact.length ? 'owned' : found || close.length ? 'maybe' : 'missing'}`} role="status">
        {exact.length ? (
          <>
            <h2>Yes, you have it</h2>
            <p>
              {exact[0].title} on {new Intl.ListFormat('en').format(consoles)}
              {exact.length > consoles.length && `, ${exact.length} copies in total`}
            </p>
          </>
        ) : found ? (
          <>
            <h2>
              {found} {found === 1 ? 'title matches' : 'titles match'}
            </h2>
            <p>Check the list for the exact game and console.</p>
          </>
        ) : (
          <>
            <h2>{close.length ? 'No exact match' : 'Not in your collection'}</h2>
            <p>{close.length ? 'These titles are similar, so check before you buy.' : `Nothing logged matches “${query}”.`}</p>
          </>
        )}
      </div>
      {exact.length > 0 && <GameList games={exact} onOpen={onOpen} showConsole />}
      {exact.length > 0 && partial.length > 0 && <h3>Other matches</h3>}
      {partial.length > 0 && <GameList games={partial} onOpen={onOpen} showConsole />}
      {close.length > 0 && <GameList games={close} onOpen={onOpen} showConsole />}
      {!exact.length && (
        <button type="button" className="secondary" onClick={onAdd}>
          Add “{query}”
        </button>
      )}
    </section>
  )
}

function GameList({ games, onOpen, showConsole }: { games: Game[]; onOpen: (game: Game) => void; showConsole?: boolean }) {
  return (
    <ul className="games">
      {games.map((g) => (
        <li key={g.id}>
          <button type="button" className="spine" data-maker={makerOf(g.console)} onClick={() => onOpen(g)}>
            <Cover id={g.cover} />
            <span className="spine-text">
              <span className="title">{g.title}</span>
              {g.notes && <span className="notes">{g.notes}</span>}
            </span>
            <span className="meta">
              {showConsole && <span className="console">{g.console}</span>}
              {g.value !== undefined && <span className="value">{formatMoney(g.value)}</span>}
              {g.condition && <span>{g.condition}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
