import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Cover } from './Cover'
import { formatDate } from './dates'
import { makerOf, type Game } from './games'
import { formatMoney, parseMoney, priceLink, soldLink } from './money'
import { gamesToPrice, type PriceOrder } from './prices'

const ORDERS: { order: PriceOrder; label: string; empty: string }[] = [
  { order: 'oldest', label: 'Oldest price', empty: 'None of your games has a price yet.' },
  { order: 'highest', label: 'Most valuable', empty: 'None of your games has a price yet.' },
  { order: 'none', label: 'No price', empty: 'Every game has a price.' },
]

interface Props {
  games: Game[]
  order: PriceOrder
  onOrder: (order: PriceOrder) => void
  /** Goes through the games with no price, one after another. */
  onPriceAll: () => void
  /** Records the price as checked today, even when it hasn't changed. */
  onSave: (game: Game, cents: number) => Promise<void>
  /** Throws an Error whose message can be shown as is. */
  onLoadFile: (file: File) => Promise<void>
}

export function PriceList({ games, order, onOrder, onPriceAll, onSave, onLoadFile }: Props) {
  const picker = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState('')
  const listed = useMemo(() => gamesToPrice(games, order), [games, order])

  return (
    <section>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          setError('')
          if (file) onLoadFile(file).catch((problem) => setError(problem instanceof Error ? problem.message : "Those prices couldn't be loaded."))
        }}
      />
      <div className="filters" role="group" aria-label="Order">
        {ORDERS.map((o) => (
          <button key={o.order} type="button" aria-pressed={o.order === order} onClick={() => onOrder(o.order)}>
            {o.label}
            {o.order === 'none' && <span>{games.filter((g) => g.value === undefined).length}</span>}
          </button>
        ))}
      </div>
      <div className="price-head">
        <p>{listed.length > 0 && 'Tap a game to update its price.'}</p>
        <button type="button" className="quiet" onClick={() => picker.current?.click()}>
          Load a price file
        </button>
      </div>
      {error && (
        <p className="problem price-intro" role="alert">
          {error}
        </p>
      )}
      {order === 'none' && listed.length > 1 && (
        <button type="button" className="primary price-all" onClick={onPriceAll}>
          Price them one by one
        </button>
      )}
      {listed.length === 0 && <p className="price-intro">{ORDERS.find((o) => o.order === order)!.empty}</p>}
      <ul className="games">
        {listed.map((g) => {
          const open = g.id === openId
          return (
            <li key={g.id} className="price-item">
              <button
                type="button"
                className="spine"
                data-maker={makerOf(g.console)}
                aria-expanded={open}
                onClick={() => setOpenId(open ? '' : g.id)}
              >
                <Cover id={g.cover} />
                <span className="spine-text">
                  <span className="title">{g.title}</span>
                  <span className="notes">{[g.console, g.condition].filter(Boolean).join(', ')}</span>
                </span>
                <span className="meta">
                  {g.value === undefined ? <span>No price</span> : <span className="value">{formatMoney(g.value)}</span>}
                  {g.valuedAt !== undefined && <span>{formatDate(g.valuedAt)}</span>}
                </span>
              </button>
              {open && (
                <PriceCheck
                  game={g}
                  onSave={async (cents) => {
                    await onSave(g, cents)
                    setOpenId('')
                  }}
                />
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function PriceCheck({ game, onSave }: { game: Game; onSave: (cents: number) => Promise<void> }) {
  const [text, setText] = useState(game.value === undefined ? '' : (game.value / 100).toFixed(2))
  const [error, setError] = useState('')
  const cents = parseMoney(text)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (cents === null || cents === undefined) return setError('Enter the price as an amount, such as 24.99.')
    try {
      await onSave(cents)
    } catch {
      setError("The price couldn't be saved. Your device may be out of storage. Free some space and try again.")
    }
  }

  return (
    <form className="price-check" onSubmit={save} noValidate>
      <a href={priceLink(game)} target="_blank" rel="noreferrer">
        Look up on PriceCharting
      </a>
      <a href={soldLink(game)} target="_blank" rel="noreferrer">
        See recent eBay sales
      </a>
      <label htmlFor="price">Price in dollars</label>
      <div className="price-entry">
        <input
          id="price"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="0.00"
          value={text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="primary">
          {cents !== undefined && cents === game.value ? 'Still right' : 'Save price'}
        </button>
      </div>
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}
