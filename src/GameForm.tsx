import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Cover } from './Cover'
import { findCovers } from './covers'
import { TitleField } from './TitleField'
import { db } from './db'
import { CONDITIONS, CONSOLES, compareConsoles, newId, resolveConsole, type Condition, type Game } from './games'
import { sameTitle } from './match'
import { formatMoney, parseMoney, priceLink } from './money'

export type Draft = Pick<Game, 'title' | 'console'> & Partial<Game>

const OTHER = '__other__'

interface Props {
  editing?: Game
  draft: Draft
  games: Game[]
  onClose: () => void
  onSaved: (game: Game, addMore: boolean) => void
  onDelete: (game: Game) => Promise<void>
}

export function GameForm({ editing, draft, games, onClose, onSaved, onDelete }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleBox = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState(draft.title)
  const [picked, setPicked] = useState(draft.console)
  const [otherConsole, setOtherConsole] = useState('')
  const [condition, setCondition] = useState<Condition | ''>(draft.condition ?? '')
  const [notes, setNotes] = useState(draft.notes ?? '')
  const [value, setValue] = useState(draft.value === undefined ? '' : (draft.value / 100).toFixed(2))
  /** The cover in use; undefined lets the app pick one for the title. */
  const [cover, setCover] = useState(draft.cover)
  const [found, setFound] = useState<{ ids: string[]; sure: boolean }>({ ids: [], sure: false })
  const [choosing, setChoosing] = useState(false)
  const [error, setError] = useState('')
  const [justAdded, setJustAdded] = useState('')
  const busy = useRef(false)

  useEffect(() => {
    dialog.current?.showModal()
    if (!editing) titleBox.current?.focus()
  }, [editing])

  const builtIn = Object.values(CONSOLES).flat()
  const inUse = [...new Set([...games.map((g) => g.console), draft.console])].filter(Boolean)
  const custom = inUse.filter((c) => !builtIn.includes(c)).sort(compareConsoles)
  const consoleName = picked === OTHER ? resolveConsole(otherConsole, inUse) : picked

  useEffect(() => {
    let current = true
    const timer = setTimeout(() => {
      findCovers(title, consoleName).then(
        (result) => current && setFound(result),
        () => current && setFound({ ids: [], sure: false }),
      )
    }, 250)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [title, consoleName])

  const shownCover = cover ?? (found.sure ? found.ids[0] : undefined)
  // Matching box art catches the same game logged under a shorter name, such as "Zelda Ocarina of Time".
  const owned = games.filter((g) => g.id !== editing?.id && (sameTitle(g.title, title) || (!!shownCover && g.cover === shownCover)))
  const sameConsole = owned.filter((g) => g.console === consoleName)

  // A different title or console is a different game, so its PriceCharting page no longer applies.
  const samePage = title.trim() === draft.title && consoleName === draft.console
  const priceId = samePage ? draft.priceId : undefined

  function changeGame(change: () => void) {
    change()
    setCover(undefined)
    setChoosing(false)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    const addMore = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'more'
    const cleanTitle = title.trim().replace(/\s+/g, ' ')
    if (!cleanTitle) return setError('Enter the game title.')
    if (!consoleName) return setError('Choose a console.')
    const cents = parseMoney(value)
    if (cents === null) return setError('Enter the value as an amount, such as 24.99.')

    busy.current = true
    const now = Date.now()
    const game: Game = {
      id: editing?.id ?? newId(),
      title: cleanTitle,
      console: consoleName,
      condition,
      notes: notes.trim(),
      cover: shownCover,
      value: cents,
      valuedAt: cents === undefined ? undefined : cents === editing?.value ? editing.valuedAt : now,
      priceId,
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
    }
    try {
      await db.games.put(game)
    } catch {
      setError("The game couldn't be saved. Your device may be out of storage. Free some space and try again.")
      return
    } finally {
      busy.current = false
    }
    if (!editing) localStorage.setItem('last-console', consoleName)
    // Ask the browser not to clear the collection when space runs low.
    void navigator.storage?.persist?.()
    onSaved(game, addMore)
    if (addMore) {
      // Keep the console and condition: people log a shelf at a time.
      setTitle('')
      setNotes('')
      setValue('')
      setCover(undefined)
      setChoosing(false)
      setError('')
      setPicked(consoleName)
      setJustAdded(`${game.title} (${game.console})`)
      titleBox.current?.focus()
    }
  }

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="form-title" onClose={onClose}>
      <form onSubmit={save} noValidate>
        <div className="sheet-head">
          <h2 id="form-title">{editing ? 'Edit game' : 'Add a game'}</h2>
          <button type="button" className="quiet" onClick={() => dialog.current?.close()}>
            {editing ? 'Cancel' : 'Close'}
          </button>
        </div>

        {justAdded && (
          <p className="added" role="status">
            Added {justAdded}
          </p>
        )}

        <div className="field">
          <label htmlFor="title">Title</label>
          <TitleField
            inputRef={titleBox}
            title={title}
            // With no console chosen yet, look through the ones already in the collection.
            consoles={consoleName ? [consoleName] : inUse}
            showConsole={!consoleName}
            games={games}
            suggestAtOnce={!editing && draft.title !== ''}
            onType={(text) => changeGame(() => setTitle(text))}
            onPick={(pick) => {
              setTitle(pick.title)
              setPicked(pick.console)
              setCover(pick.cover)
              setChoosing(false)
            }}
          />
          {!editing && owned.length > 0 && (
            <p className="hint" role="status">
              {sameConsole.length
                ? `You already have this on ${consoleName}. Saving adds another copy.`
                : `You already have this on ${new Intl.ListFormat('en').format([...new Set(owned.map((g) => g.console))])}.`}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="console">Console</label>
          <select id="console" value={picked} onChange={(e) => changeGame(() => setPicked(e.target.value))}>
            <option value="">Choose a console</option>
            {custom.length > 0 && (
              <optgroup label="Added by you">
                {custom.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </optgroup>
            )}
            {Object.entries(CONSOLES).map(([maker, names]) => (
              <optgroup key={maker} label={maker}>
                {names.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </optgroup>
            ))}
            <option value={OTHER}>Another console…</option>
          </select>
          {picked === OTHER && (
            <input type="text" aria-label="Console name" placeholder="Console name" autoFocus value={otherConsole} onChange={(e) => setOtherConsole(e.target.value)} />
          )}
        </div>

        {(shownCover || found.ids.length > 0) && (
          <div className="field">
            <div className="cover-row">
              <Cover id={shownCover} />
              <div>
                <p>{shownCover ? 'Box art' : 'No box art chosen'}</p>
                <button type="button" className="quiet" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
                  {choosing ? 'Done' : shownCover ? 'Change' : 'Choose'}
                </button>
              </div>
            </div>
            {choosing && (
              <div className="cover-choices">
                {found.ids.map((id) => {
                  const name = id.slice(id.indexOf('/') + 1)
                  return (
                    <button key={id} type="button" aria-pressed={id === shownCover} onClick={() => setCover(id)}>
                      <Cover id={id} />
                      <span>{name}</span>
                    </button>
                  )
                })}
                <button type="button" aria-pressed={cover === ''} onClick={() => setCover('')}>
                  <Cover />
                  <span>No box art</span>
                </button>
              </div>
            )}
          </div>
        )}

        <fieldset className="field">
          <legend>
            Condition <span>optional</span>
          </legend>
          <div className="choices">
            {CONDITIONS.map((c) => (
              <label key={c}>
                <input
                  type="radio"
                  name="condition"
                  checked={condition === c}
                  onChange={() => setCondition(c)}
                  onClick={() => condition === c && setCondition('')}
                />
                <span>{c}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <label htmlFor="value">
            Value in dollars <span>optional</span>
          </label>
          <input id="value" type="text" inputMode="decimal" autoComplete="off" enterKeyHint="done" placeholder="0.00" value={value} onChange={(e) => setValue(e.target.value)} />
          <p className="value-help">
            {editing?.value !== undefined && editing.valuedAt !== undefined && (
              <>
                {formatMoney(editing.value)} as of {new Date(editing.valuedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}.{' '}
              </>
            )}
            {title.trim() && consoleName && (
              <a href={priceLink({ title: title.trim(), console: consoleName, priceId })} target="_blank" rel="noreferrer">
                Check the price on PriceCharting
              </a>
            )}
          </p>
        </div>

        <div className="field">
          <label htmlFor="notes">
            Notes <span>optional</span>
          </label>
          <input id="notes" type="text" autoComplete="off" enterKeyHint="done" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}

        <div className="actions">
          <button type="submit" className="primary">
            {editing ? 'Save changes' : 'Save'}
          </button>
          {editing ? (
            <button type="button" className="danger" onClick={() => void onDelete(editing)}>
              Delete
            </button>
          ) : (
            <button type="submit" className="secondary" value="more">
              Save and add another
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}
