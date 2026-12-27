import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Cover } from './Cover'
import { recordPrice } from './db'
import type { Condition, Game } from './games'
import { parseMoney, priceLink, soldLink } from './money'
import { priceQueue } from './prices'

/** Which of PriceCharting's prices fits each condition. */
const WHICH: Record<Condition | '', string> = {
  'Game only': 'On PriceCharting, use the Loose price.',
  'With box': 'On PriceCharting, use the Item & Box price. If there is none, pick one between Loose and Complete (CIB).',
  Complete: 'On PriceCharting, use the Complete (CIB) price.',
  Sealed: 'On PriceCharting, use the New price.',
  '': "Its condition isn't set. On PriceCharting, Loose is the game on its own, and Complete (CIB) has the box and manual.",
}

interface Props {
  games: Game[]
  /** How many games got a price, and how many were left without one. */
  onClose: (priced: number, left: number) => void
}

/** Prices games one after another. Each is saved as you go, so stopping early loses nothing. */
export function PriceRun({ games, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // Saving a price must not reorder or shorten what's still to come.
  const [queue] = useState(() => priceQueue(games))
  const [at, setAt] = useState(0)
  const [texts, setTexts] = useState<Record<number, string>>({})
  const [error, setError] = useState('')
  const priced = useRef(new Set<number>())
  const busy = useRef(false)

  const copies = queue[at]
  const game = copies[0]
  const last = at === queue.length - 1

  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  // Puts the phone keyboard away, and has a screen reader say which game is next.
  useEffect(() => {
    dialog.current?.scrollTo(0, 0)
    heading.current?.focus()
  }, [at])

  function go(to: number) {
    setError('')
    if (to < queue.length) setAt(to)
    else dialog.current?.close()
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy.current) return
    const cents = parseMoney(texts[at] ?? '')
    if (cents === null || cents === undefined) return setError('Enter the price as an amount, such as 24.99.')
    busy.current = true
    try {
      await recordPrice(copies.map((g) => g.id), cents)
      priced.current.add(at)
      go(at + 1)
    } catch {
      setError("The price couldn't be saved. Your device may be out of storage. Free some space and try again.")
    } finally {
      busy.current = false
    }
  }

  function close() {
    const done = queue.reduce((sum, group, i) => sum + (priced.current.has(i) ? group.length : 0), 0)
    onClose(done, queue.flat().length - done)
  }

  return (
    <dialog ref={dialog} className="sheet entry run" aria-labelledby="run-title" onClose={close}>
      <form onSubmit={save} noValidate>
        <div className="sheet-head">
          <h2 id="run-title">Add prices</h2>
          <button type="button" className="quiet" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        <div className="run-place">
          <p>
            {at + 1} of {queue.length}
          </p>
          {at > 0 && (
            <button type="button" className="quiet" onClick={() => go(at - 1)}>
              Previous
            </button>
          )}
        </div>

        <div className="run-game">
          <Cover key={game.id} id={game.cover} />
          <div>
            <h3 ref={heading} tabIndex={-1}>
              {game.title}
            </h3>
            <p>{[game.console, game.condition].filter(Boolean).join(', ')}</p>
            {copies.length > 1 && <p>{copies.length} copies, priced together</p>}
          </div>
        </div>

        <ul className="rows">
          <li>
            <a href={priceLink(game)} target="_blank" rel="noreferrer">
              Look up on PriceCharting
            </a>
          </li>
          <li>
            <a href={soldLink(game)} target="_blank" rel="noreferrer">
              See recent eBay sales
            </a>
          </li>
        </ul>

        <div className="field">
          <label htmlFor="run-price">Price in dollars</label>
          <input
            id="run-price"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint={last ? 'done' : 'next'}
            placeholder="$0.00"
            aria-describedby="run-which"
            value={texts[at] ?? ''}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setTexts({ ...texts, [at]: e.target.value })}
          />
          <p id="run-which" className="value-help">
            {WHICH[game.condition]}
          </p>
        </div>

        <div className="save-bar">
          {error && (
            <p className="problem" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="primary">
            {last ? 'Save and finish' : 'Save and next'}
          </button>
          <button type="button" className="secondary" onClick={() => go(at + 1)}>
            Skip
          </button>
        </div>
      </form>
    </dialog>
  )
}
