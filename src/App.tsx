import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BackupPanel, BackupReminder } from './BackupPanel'
import { findCovers, saveListsForOffline } from './covers'
import { db, loadPrices, markOwned, recordHistory, recordPrice, undoAddMany } from './db'
import { GameForm, type Draft } from './GameForm'
import { GameList } from './GameList'
import { compareConsoles, compareTitles, type Game } from './games'
import { search, type SearchResult } from './match'
import { formatMoney } from './money'
import { parsePrices } from './priceFile'
import { PriceList } from './PriceList'
import type { PriceOrder } from './prices'
import { QuickAdd } from './QuickAdd'
import { Stats } from './StatsPage'
import { SpareList } from './SpareList'
import { findDuplicates } from './spares'
import { useBackup } from './useBackup'
import { decide } from './verdict'

interface Toast {
  message: string
  undo?: () => void
  /** Something worth doing next. */
  next?: { label: string; run: () => void }
}

/** Stands in for a console name in the filters. Real names never start with a space. */
const SPARES = ' spares'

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
  const [view, setView] = useState<'own' | 'want' | 'price' | 'stats'>('own')
  const [priceOrder, setPriceOrder] = useState<PriceOrder>('oldest')
  const [chosenConsole, setChosenConsole] = useState('')
  const [form, setForm] = useState<{ editing?: Game; draft: Draft; askPaid?: boolean } | null>(null)
  const [quickAdding, setQuickAdding] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const searchBox = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), toast.undo ? 8000 : 4000)
    return () => clearTimeout(timer)
  }, [toast])

  const games = useMemo(() => loaded?.games ?? [], [loaded])
  const backup = useBackup(games, (message) => setToast({ message }))
  const owned = useMemo(() => games.filter((g) => !g.wanted), [games])
  const wanted = useMemo(() => games.filter((g) => g.wanted), [games])
  const shelves = useMemo(() => {
    const byConsole = new Map<string, Game[]>()
    for (const g of view === 'want' ? wanted : owned) byConsole.set(g.console, [...(byConsole.get(g.console) ?? []), g])
    return [...byConsole].sort(([a], [b]) => compareConsoles(a, b)).map(([name, list]) => ({ name, list: list.sort(compareTitles) }))
  }, [view, wanted, owned])

  // Once the app has settled, save the title lists so suggestions work with no signal.
  useEffect(() => {
    const timer = setTimeout(() => void saveListsForOffline().catch(() => {}), 3000)
    return () => clearTimeout(timer)
  }, [])

  // Keep the day's total, so the value can be followed over time.
  useEffect(() => void recordHistory().catch(() => {}), [games])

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
  const duplicates = useMemo(() => findDuplicates(owned), [owned])
  const showingSpares = view === 'own' && chosenConsole === SPARES && duplicates.length > 0
  const typed = query.trim()
  const own = useMemo(() => search(owned, typed), [owned, typed])
  const want = useMemo(() => search(wanted, typed), [wanted, typed])
  const listing = view === 'own' || view === 'want'
  const addingWanted = !typed && view === 'want'

  const openNew = useCallback(
    (title: string, wanted: boolean) =>
      setForm({ draft: { title, console: activeConsole || localStorage.getItem('last-console') || '', ...(wanted && { wanted }) } }),
    [activeConsole],
  )
  const openGame = useCallback((game: Game) => setForm({ editing: game, draft: game }), [])

  async function remove(game: Game) {
    await db.games.delete(game.id)
    setForm(null)
    setToast({ message: `Deleted ${game.title}`, undo: () => void db.games.put(game).then(() => setToast(null)) })
  }

  async function gotIt(game: Game) {
    await markOwned(game.id)
    const bought = await db.games.get(game.id)
    setToast({
      message: `${game.title} is now in your collection`,
      undo: () => void db.games.put(game).then(() => setToast(null)),
      next: bought && {
        label: 'Add price paid',
        run: () => {
          setToast(null)
          setForm({ editing: bought, draft: bought, askPaid: true })
        },
      },
    })
  }

  async function savePrice(game: Game, cents: number) {
    await recordPrice(game.id, cents)
    setToast({
      message: cents === game.value ? `${game.title} is still ${formatMoney(cents)}` : `${game.title} is now ${formatMoney(cents)}`,
      undo: () => void db.games.put(game).then(() => setToast(null)),
    })
  }

  async function loadPriceFile(file: File) {
    const { before, missing } = await loadPrices(parsePrices(await file.text()))
    const manual = missing ? ` ${countOf(missing)} ${missing === 1 ? "isn't" : "aren't"} in the file.` : ''
    if (!before.length) {
      setToast({ message: missing === owned.length ? 'No games matched. The title, console and condition must be the same as in the file.' : `Your prices are already as new as that file.${manual}` })
      return
    }
    const total = (list: Game[]) => formatMoney(list.reduce((sum, g) => sum + (g.wanted ? 0 : (g.value ?? 0)), 0))
    const [was, now] = [total(games), total(await db.games.toArray())]
    setToast({
      message: `Checked ${countOf(before.length)}. Your total ${was === now ? `is still ${now}` : `went from ${was} to ${now}`}.${manual}`,
      undo: () => void db.games.bulkPut(before).then(() => setToast(null)),
    })
  }

  if (!loaded) return null

  return (
    <>
      <header className="top">
        <div className="top-inner">
          <div className="brand">
            <h1>The Collector</h1>
            <p>{summarize(owned)}</p>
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

        {!typed && !loaded.failed && backup.due && <BackupReminder backup={backup} />}

        {typed ? (
          <Results query={typed} own={own} want={want} onOpen={openGame} onGotIt={gotIt} onAdd={(wanted) => openNew(typed, wanted)} />
        ) : games.length === 0 ? (
          <section className="empty">
            <h2>No games logged yet</h2>
            <p>Add the games on your shelf. After that, type a title above to see whether you already own it.</p>
          </section>
        ) : (
          <>
            <div className="views" role="group" aria-label="Show">
              <button type="button" aria-pressed={view === 'own'} onClick={() => setView('own')}>
                Collection <span>{owned.length}</span>
              </button>
              <button type="button" aria-pressed={view === 'want'} onClick={() => setView('want')}>
                Wishlist <span>{wanted.length}</span>
              </button>
              <button type="button" aria-pressed={view === 'price'} onClick={() => setView('price')}>
                Prices
              </button>
              <button type="button" aria-pressed={view === 'stats'} onClick={() => setView('stats')}>
                Stats
              </button>
            </div>
            {view === 'price' && owned.length > 0 && <PriceList games={owned} order={priceOrder} onOrder={setPriceOrder} onSave={savePrice} onLoadFile={loadPriceFile} />}
            {view === 'stats' && owned.length > 0 && (
              <Stats
                games={owned}
                onOpen={openGame}
                onShowConsole={(name) => {
                  setChosenConsole(name)
                  setView('own')
                  scrollTo(0, 0)
                }}
                onAddPrices={() => {
                  setPriceOrder('none')
                  setView('price')
                  scrollTo(0, 0)
                }}
              />
            )}
            {shelves.length === 0 && (
              <section className="empty">
                <h2>{view === 'want' ? 'Nothing on your wishlist yet' : 'No games logged yet'}</h2>
                <p>
                  {view === 'want'
                    ? "Add the games you're hunting for. When you search for one in a store, you'll see that it's on your list."
                    : 'Add the games on your shelf. After that, type a title above to see whether you already own it.'}
                </p>
              </section>
            )}
            {listing && (shelves.length > 1 || (view === 'own' && duplicates.length > 0)) && (
              <div className="filters" role="group" aria-label="Filter">
                <button type="button" aria-pressed={!activeConsole && !showingSpares} onClick={() => setChosenConsole('')}>
                  All
                </button>
                {view === 'own' && duplicates.length > 0 && (
                  <button type="button" aria-pressed={showingSpares} onClick={() => setChosenConsole(SPARES)}>
                    Spares <span>{duplicates.reduce((sum, d) => sum + d.spares.length, 0)}</span>
                  </button>
                )}
                {shelves.map((s) => (
                  <button key={s.name} type="button" aria-pressed={activeConsole === s.name} onClick={() => setChosenConsole(s.name)}>
                    {s.name} <span>{s.list.length}</span>
                  </button>
                ))}
              </div>
            )}
            {showingSpares && <SpareList duplicates={duplicates} onOpen={openGame} />}
            {(listing && !showingSpares ? shelves : [])
              .filter((s) => !activeConsole || s.name === activeConsole)
              .map((s) => (
                <section key={s.name} className="shelf">
                  <h2>
                    {s.name} <span>{summarize(s.list)}</span>
                  </h2>
                  <GameList games={s.list} onOpen={openGame} onGotIt={gotIt} />
                </section>
              ))}
          </>
        )}

        {!typed && !loaded.failed && <BackupPanel count={games.length} backup={backup} />}
      </main>

      <div className="dock">
        {toast && (
          <div className="toast">
            <span>{toast.message}</span>
            {(toast.next || toast.undo) && (
              <div>
                {toast.next && (
                  <button type="button" onClick={toast.next.run}>
                    {toast.next.label}
                  </button>
                )}
                {toast.undo && (
                  <button type="button" onClick={toast.undo}>
                    Undo
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        <div className="dock-buttons">
          <button type="button" className="primary add" onClick={() => openNew(typed && !own.exact.length && !want.exact.length ? typed : '', addingWanted)}>
            {addingWanted ? 'Add to wishlist' : 'Add a game'}
          </button>
          {!typed && view === 'own' && (
            <button type="button" className="secondary add" onClick={() => setQuickAdding(true)}>
              Quick add
            </button>
          )}
        </div>
      </div>
      <p className="sr-only" role="status">
        {toast?.message}
      </p>

      {quickAdding && (
        <QuickAdd
          startConsole={activeConsole}
          games={games}
          onClose={() => setQuickAdding(false)}
          onAdded={(result) => {
            setQuickAdding(false)
            setToast({ message: `Added ${countOf(result.count)}`, undo: () => void undoAddMany(result).then(() => setToast(null)) })
          }}
        />
      )}

      {form && (
        <GameForm
          key={form.editing?.id ?? 'new'}
          editing={form.editing}
          draft={form.draft}
          games={games}
          askPaid={form.askPaid}
          onClose={() => setForm(null)}
          onSaved={(game, more) => {
            // While adding several, the form shows its own confirmation; a toast would sit behind it.
            if (!more) {
              setToast({ message: form.editing ? `Saved ${game.title}` : `Added ${game.title} (${game.console})${game.wanted ? ' to your wishlist' : ''}` })
              setForm(null)
              // The search was for this game, and it's answered now.
              if (!form.editing) {
                setQuery('')
                setView(game.wanted ? 'want' : 'own')
              }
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
  own: SearchResult
  want: SearchResult
  onOpen: (game: Game) => void
  onGotIt: (game: Game) => void
  onAdd: (wanted: boolean) => void
}

function Results({ query, own, want, onOpen, onGotIt, onAdd }: ResultsProps) {
  const { tone, heading, detail } = decide(query, own, want)
  const ownOthers = [...own.partial, ...own.close]
  // Misspelled wishlist matches would only distract from games that are really in the collection.
  const wantOthers = [...want.partial, ...(own.exact.length || own.partial.length ? [] : want.close)]
  const wants = [...want.exact, ...wantOthers]
  const show = { onOpen, onGotIt, showConsole: true }

  return (
    <section className="results">
      <div className={`verdict ${tone}`} role="status">
        <h2>{heading}</h2>
        <p>{detail}</p>
      </div>
      {tone === 'wanted' && <GameList games={want.exact} {...show} />}
      {own.exact.length > 0 && <GameList games={own.exact} {...show} />}
      {ownOthers.length > 0 && (
        <>
          {(own.exact.length > 0 || wants.length > 0) && <h3>{own.exact.length ? 'Other matches in your collection' : 'In your collection'}</h3>}
          <GameList games={ownOthers} {...show} />
        </>
      )}
      {(tone === 'wanted' ? wantOthers : wants).length > 0 && (
        <>
          <h3>{tone === 'wanted' ? 'Also on your wishlist' : 'On your wishlist'}</h3>
          <GameList games={tone === 'wanted' ? wantOthers : wants} {...show} />
        </>
      )}
      {!own.exact.length && !want.exact.length && (
        <div className="add-choices">
          <button type="button" className="secondary" onClick={() => onAdd(false)}>
            Add to collection
          </button>
          <button type="button" className="secondary" onClick={() => onAdd(true)}>
            Add to wishlist
          </button>
        </div>
      )}
    </section>
  )
}
