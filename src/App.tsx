import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BackupPanel, BackupReminder } from './BackupPanel'
import { Cover } from './Cover'
import { CoverPanel } from './CoverPanel'
import { findCovers, saveListsForOffline } from './covers'
import { db, loadPrices, markOwned, recordHistory, recordPrice, undoAddMany } from './db'
import { Drawer } from './Drawer'
import { GameForm, type Draft, type Focus } from './GameForm'
import { GameGrid } from './GameGrid'
import { GameList } from './GameList'
import { GamePage } from './GamePage'
import { compareConsoles, compareTitles, type Game } from './games'
import { Icon } from './Icon'
import { search, type SearchResult } from './match'
import { formatMoney } from './money'
import { parsePrices } from './priceFile'
import { PriceList } from './PriceList'
import { PriceRun } from './PriceRun'
import type { PriceOrder } from './prices'
import { QuickAdd } from './QuickAdd'
import { Stats } from './StatsPage'
import { SpareList } from './SpareList'
import { findDuplicates, groupCopies } from './spares'
import { TabBar, type View } from './TabBar'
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
  const [view, setView] = useState<View>('own')
  const [priceOrder, setPriceOrder] = useState<PriceOrder>('oldest')
  const [chosenConsole, setChosenConsole] = useState('')
  const [form, setForm] = useState<{ editing?: Game; draft: Draft; focus?: Focus } | null>(null)
  /** The game whose page is open. */
  const [page, setPage] = useState<{ id: string; saved?: boolean } | null>(null)
  const [asList, setAsList] = useState(() => localStorage.getItem('show-as') === 'list')
  const [quickAdding, setQuickAdding] = useState(false)
  /** The games being priced one after another. */
  const [pricing, setPricing] = useState<Game[] | null>(null)
  const [drawer, setDrawer] = useState<'' | 'menu' | 'add'>('')
  const [toast, setToast] = useState<Toast | null>(null)
  const searchBox = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), toast.undo ? 8000 : 4000)
    return () => clearTimeout(timer)
  }, [toast])

  const games = useMemo(() => loaded?.games ?? [], [loaded])
  const backup = useBackup(games, (message) => {
    setDrawer('')
    setToast({ message })
  })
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
  const copies = useMemo(() => groupCopies(owned).sort(([a], [b]) => compareTitles(a, b)), [owned])
  const pageGame = page && games.find((g) => g.id === page.id)
  const showingSpares = view === 'own' && chosenConsole === SPARES && duplicates.length > 0
  const typed = query.trim()

  // Each tab keeps its place in the list. Search results always start at the top.
  const screen = typed ? 'search' : view
  const places = useRef<Record<string, number>>({})
  const screenNow = useRef(screen)
  useEffect(() => {
    const remember = () => void (places.current[screenNow.current] = scrollY)
    addEventListener('scroll', remember, { passive: true })
    return () => removeEventListener('scroll', remember)
  }, [])
  useLayoutEffect(() => {
    screenNow.current = screen
    scrollTo(0, screen === 'search' ? 0 : (places.current[screen] ?? 0))
  }, [screen])

  function show(next: View, fromTop = next === screen) {
    if (fromTop) {
      places.current[next] = 0
      scrollTo(0, 0)
    }
    setQuery('')
    setView(next)
  }

  const own = useMemo(() => search(owned, typed), [owned, typed])
  const want = useMemo(() => search(wanted, typed), [wanted, typed])
  const listing = view === 'own' || view === 'want'

  const openNew = useCallback(
    (title: string, wanted: boolean) =>
      setForm({ draft: { title, console: activeConsole || localStorage.getItem('last-console') || '', ...(wanted && { wanted }) } }),
    [activeConsole],
  )
  const openGame = useCallback((game: Game) => setPage({ id: game.id }), [])
  const addCopy = (game: Game) => setForm({ draft: { title: game.title, console: game.console } })

  function showAs(list: boolean) {
    localStorage.setItem('show-as', list ? 'list' : 'covers')
    setAsList(list)
  }

  /** From the Add button. A title that was just searched for and not found is probably the one to add. */
  function addNew(wanted: boolean) {
    setDrawer('')
    openNew(typed && !own.exact.length && !want.exact.length ? typed : '', wanted)
  }

  async function remove(game: Game) {
    await db.games.delete(game.id)
    setForm(null)
    setPage(null)
    setToast({ message: `Deleted ${game.title}`, undo: () => void db.games.put(game).then(() => setToast(null)) })
  }

  async function gotIt(game: Game) {
    await markOwned(game.id)
    const bought = await db.games.get(game.id)
    setPage(null)
    setToast({
      message: `${game.title} is now in your collection`,
      undo: () => void db.games.put(game).then(() => setToast(null)),
      next: bought && {
        label: 'Add price paid',
        run: () => {
          setToast(null)
          setForm({ editing: bought, draft: bought, focus: 'paid' })
        },
      },
    })
  }

  async function savePrice(game: Game, cents: number) {
    await recordPrice([game.id], cents)
    setToast({
      message: cents === game.value ? `${game.title} is still ${formatMoney(cents)}` : `${game.title} is now ${formatMoney(cents)}`,
      undo: () => void db.games.put(game).then(() => setToast(null)),
    })
  }

  async function startPricing(ids: string[]) {
    const added = (await db.games.bulkGet(ids)).filter((g) => g !== undefined && g.value === undefined) as Game[]
    setToast(null)
    if (added.length) setPricing(added)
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
          <h1 className="sr-only">The Collector</h1>
          <div className="search-field">
            <Icon name="search" />
            <input
              id="search"
              ref={searchBox}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Do I have it? Type a game title"
              placeholder="Do I have it?"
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
          <button type="button" className="menu-button" aria-label="Menu" aria-haspopup="dialog" onClick={() => setDrawer('menu')}>
            <Icon name="menu" />
          </button>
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
          <Results query={typed} own={own} want={want} onOpen={openGame} onGotIt={gotIt} onAdd={(wanted) => openNew(typed, wanted)} onAddCopy={addCopy} />
        ) : (
          <>
            {view === 'price' && owned.length > 0 && <PriceList games={owned} order={priceOrder} onOrder={setPriceOrder} onPriceAll={() => setPricing(owned)} onSave={savePrice} onLoadFile={loadPriceFile} />}
            {view === 'stats' && owned.length > 0 && (
              <Stats
                games={owned}
                onOpen={openGame}
                onShowConsole={(name) => {
                  setChosenConsole(name)
                  show('own', true)
                }}
                onAddPrices={() => {
                  setPriceOrder('none')
                  show('price', true)
                }}
              />
            )}
            {shelves.length === 0 && (
              <section className="empty">
                <h2>{view === 'want' ? 'Nothing on your wishlist yet' : 'No games logged yet'}</h2>
                <p>
                  {view === 'want'
                    ? "Add the games you're hunting for. When you search for one in a store, you'll see that it's on your list."
                    : 'Tap Add to log the games on your shelf. After that, type a title above to see whether you already own it.'}
                </p>
                {games.length === 0 && view !== 'want' && !loaded.failed && (
                  <button type="button" className="secondary" onClick={() => setDrawer('menu')}>
                    I have a backup
                  </button>
                )}
              </section>
            )}
            {listing && shelves.length > 0 && (
              <div className="list-head">
                {(shelves.length > 1 || (view === 'own' && duplicates.length > 0)) && (
                  <div className="filters" role="group" aria-label="Filter">
                    <button type="button" aria-pressed={!activeConsole && !showingSpares} onClick={() => setChosenConsole('')}>
                      All
                    </button>
                    {shelves.map((s) => (
                      <button key={s.name} type="button" aria-pressed={activeConsole === s.name} onClick={() => setChosenConsole(s.name)}>
                        {s.name} <span>{s.list.length}</span>
                      </button>
                    ))}
                    {view === 'own' && duplicates.length > 0 && (
                      <button type="button" aria-pressed={showingSpares} onClick={() => setChosenConsole(SPARES)}>
                        Spares <span>{duplicates.reduce((sum, d) => sum + d.spares.length, 0)}</span>
                      </button>
                    )}
                  </div>
                )}
                {!showingSpares && (
                  <button type="button" className="show-as" aria-label={asList ? 'Show as covers' : 'Show as a list'} onClick={() => showAs(!asList)}>
                    <Icon name={asList ? 'games' : 'list'} />
                  </button>
                )}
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
                  {!asList ? (
                    <GameGrid
                      console={s.name}
                      groups={view === 'want' ? s.list.map((g) => [g]) : copies.filter(([g]) => g.console === s.name)}
                      onOpen={openGame}
                      onGotIt={gotIt}
                    />
                  ) : (
                    <GameList games={s.list} onOpen={openGame} onGotIt={gotIt} />
                  )}
                </section>
              ))}
          </>
        )}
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
        <TabBar view={view} onShow={show} onAdd={() => setDrawer('add')} />
      </div>
      <p className="sr-only" role="status">
        {toast?.message}
      </p>

      <Drawer open={drawer === 'add'} labelledBy="add-title" onClose={() => setDrawer('')}>
        <h2 id="add-title">What are you adding?</h2>
        <ul className="add-options">
          <li>
            <button type="button" onClick={() => addNew(false)}>
              Add a game
              <span>One game, with its condition, value and notes</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => {
                setDrawer('')
                setQuickAdding(true)
              }}
            >
              Quick add
              <span>Tick off many games from a console's list</span>
            </button>
          </li>
          <li>
            <button type="button" onClick={() => addNew(true)}>
              Add to wishlist
              <span>A game you're hunting for</span>
            </button>
          </li>
        </ul>
      </Drawer>

      <Drawer open={drawer === 'menu'} labelledBy="menu-title" onClose={() => setDrawer('')}>
        <div className="brand">
          <h2 id="menu-title">The Collector</h2>
          <p>{summarize(owned)}</p>
        </div>
        {!loaded.failed && <BackupPanel count={games.length} backup={backup} />}
        {!loaded.failed && <CoverPanel games={games} onDone={(message) => setToast({ message })} />}
      </Drawer>

      {quickAdding && (
        <QuickAdd
          startConsole={activeConsole}
          games={games}
          onClose={() => setQuickAdding(false)}
          onAdded={(result) => {
            setQuickAdding(false)
            const ids = [...result.addedIds, ...result.movedFrom.map((g) => g.id)]
            setToast({
              message: `Added ${countOf(result.count)}`,
              undo: () => void undoAddMany(result).then(() => setToast(null)),
              next: result.count > 0 ? { label: 'Add prices', run: () => void startPricing(ids) } : undefined,
            })
          }}
        />
      )}

      {pricing && (
        <PriceRun
          games={pricing}
          onClose={(priced, left) => {
            setPricing(null)
            if (priced) setToast({ message: `Priced ${countOf(priced)}.${left ? ` ${left} still ${left === 1 ? 'has' : 'have'} no price.` : ''}` })
          }}
        />
      )}

      {page && pageGame && (
        <GamePage
          game={pageGame}
          copies={copies.find((group) => group.includes(pageGame)) ?? []}
          saved={!!page.saved}
          onShow={openGame}
          onEdit={(game, focus) => {
            setPage({ id: game.id })
            setForm({ editing: game, draft: game, focus })
          }}
          onAddCopy={addCopy}
          onGotIt={(game) => void gotIt(game)}
          onDelete={(game) => void remove(game)}
          onClose={() => setPage(null)}
        />
      )}

      {form && (
        <GameForm
          key={form.editing?.id ?? 'new'}
          editing={form.editing}
          draft={form.draft}
          games={games}
          focus={form.focus}
          onClose={() => setForm(null)}
          onSaved={(game, more) => {
            // While adding several, the form shows its own confirmation; a toast would sit behind it.
            if (!more && form.editing && page) {
              setPage({ id: game.id, saved: true }) // Its page shows the change; a message would be hidden behind it.
              setForm(null)
            } else if (!more) {
              setPage(null)
              setToast({ message: form.editing ? `Saved ${game.title}` : `Added ${game.title} (${game.console})${game.wanted ? ' to your wishlist' : ''}` })
              setForm(null)
              // The search was for this game, and it's answered now.
              if (!form.editing) {
                setQuery('')
                setView(game.wanted ? 'want' : 'own')
              }
            }
          }}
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
  onAddCopy: (game: Game) => void
}

function Results({ query, own, want, onOpen, onGotIt, onAdd, onAddCopy }: ResultsProps) {
  const { tone, heading, detail, hit } = decide(query, own, want)
  // A single copy is shown as part of the answer, so it isn't listed again.
  const ownExact = own.exact.filter((g) => g !== hit)
  const ownOthers = [...own.partial, ...own.close].filter((g) => g !== hit)
  // Misspelled wishlist matches would only distract from games that are really in the collection.
  const wantOthers = [...want.partial, ...(own.exact.length || own.partial.length ? [] : want.close)]
  const wants = [...want.exact, ...wantOthers]
  const show = { onOpen, onGotIt, showConsole: true }

  return (
    <section className="results">
      <div className={`verdict ${tone}`} role="status">
        <h2>{heading}</h2>
        {hit && (
          <button type="button" className="hit" aria-label={`Open ${hit.title}`} onClick={() => onOpen(hit)}>
            <Cover id={hit.cover} />
            <span>
              <strong>{hit.console}</strong>
              {hit.condition && <span>{hit.condition}</span>}
              {hit.value !== undefined && <span>{formatMoney(hit.value)}</span>}
              {hit.notes && <span>{hit.notes}</span>}
            </span>
          </button>
        )}
        {detail && <p>{detail}</p>}
      </div>
      {hit && (
        <p className="better">
          Found a better copy?{' '}
          <button type="button" className="quiet" onClick={() => onAddCopy(hit)}>
            Add another copy
          </button>
        </p>
      )}
      {tone === 'wanted' && <GameList games={want.exact} {...show} />}
      {ownExact.length > 0 && <GameList games={ownExact} {...show} />}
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
      {!own.exact.length && !want.exact.length && tone === 'owned' && <h3>Looking for a different game?</h3>}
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
