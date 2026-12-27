import { useEffect, useRef, useState, type FormEvent } from 'react'
import { db } from './db'
import { CONDITIONS, CONSOLES, compareConsoles, newId, resolveConsole, type Condition, type Game } from './games'
import { sameTitle } from './match'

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
  const owned = games.filter((g) => g.id !== editing?.id && sameTitle(g.title, title))
  const sameConsole = owned.filter((g) => g.console === consoleName)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    const addMore = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'more'
    const cleanTitle = title.trim().replace(/\s+/g, ' ')
    if (!cleanTitle) return setError('Enter the game title.')
    if (!consoleName) return setError('Choose a console.')

    busy.current = true
    const now = Date.now()
    const game: Game = {
      id: editing?.id ?? newId(),
      title: cleanTitle,
      console: consoleName,
      condition,
      notes: notes.trim(),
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
          <input id="title" ref={titleBox} type="text" autoComplete="off" enterKeyHint="done" value={title} onChange={(e) => setTitle(e.target.value)} />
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
          <select id="console" value={picked} onChange={(e) => setPicked(e.target.value)}>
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
