import { useEffect, useRef } from 'react'
import { Cover } from './Cover'
import { formatDate } from './dates'
import type { Focus } from './GameForm'
import type { Game } from './games'
import { Icon } from './Icon'
import { formatMoney, priceLink, soldLink, versusPaid } from './money'

interface Props {
  game: Game
  /** Every copy of it in the collection, this one included. */
  copies: Game[]
  saved: boolean
  onShow: (copy: Game) => void
  onEdit: (game: Game, focus?: Focus) => void
  onAddCopy: (game: Game) => void
  onGotIt: (game: Game) => void
  onDelete: (game: Game) => void
  onClose: () => void
}

/** Everything about one game. Changing it is a tap away, but never the first thing in the way. */
export function GamePage({ game, copies, saved, onShow, onEdit, onAddCopy, onGotIt, onDelete, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { value, valuedAt, paid } = game

  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  // Braces matter: newer browsers return a promise from scrollTo, which React would take for a clean-up function.
  useEffect(() => {
    dialog.current?.scrollTo(0, 0)
  }, [game.id])

  return (
    <dialog ref={dialog} className="sheet page" aria-labelledby="page-title" onClose={onClose}>
      <div className="page-head">
        <button type="button" className="quiet back" aria-label="Back" onClick={() => dialog.current?.close()}>
          <Icon name="back" />
        </button>
        <p role="status">{saved && 'Saved'}</p>
        <button type="button" className="quiet" onClick={() => onEdit(game)}>
          Edit
        </button>
      </div>

      <div className="page-body">
        <Cover id={game.cover} />
        <div>
          <h2 id="page-title">{game.title}</h2>
          <p className="soft">{[game.console, game.wanted ? 'on your wishlist' : game.condition].filter(Boolean).join(', ')}</p>
          {game.notes && <p className="page-notes">{game.notes}</p>}
        </div>

        {game.wanted ? (
          <>
            <div className="facts">
              <button type="button" onClick={() => onEdit(game, 'amount')}>
                <span>Most you'd pay</span>
                {game.maxPrice === undefined ? <strong className="add-fact">Add</strong> : <strong>{formatMoney(game.maxPrice)}</strong>}
              </button>
            </div>
            <button type="button" className="primary" onClick={() => onGotIt(game)}>
              Got it
            </button>
          </>
        ) : (
          <>
            <div className="facts">
              <button type="button" onClick={() => onEdit(game, 'amount')}>
                <span>Worth</span>
                {value === undefined ? <strong className="add-fact">Add</strong> : <strong>{formatMoney(value)}</strong>}
                <small>{value === undefined ? 'No price yet' : valuedAt !== undefined && `Checked ${formatDate(valuedAt)}`}</small>
              </button>
              <button type="button" onClick={() => onEdit(game, 'paid')}>
                <span>You paid</span>
                {paid === undefined ? <strong className="add-fact">Add</strong> : <strong>{formatMoney(paid)}</strong>}
                <small>{paid === undefined ? 'Not recorded' : paid === 0 && 'A gift'}</small>
              </button>
            </div>
            {value !== undefined && !!paid && <p className="soft">It's worth {versusPaid(value, paid)}.</p>}
          </>
        )}

        {copies.length > 1 && (
          <section aria-labelledby="copies-title">
            <h3 id="copies-title">Your {copies.length} copies</h3>
            <ul className="rows">
              {copies.map((copy) => (
                <li key={copy.id}>
                  <button type="button" aria-current={copy.id === game.id || undefined} onClick={() => onShow(copy)}>
                    <span>
                      {copy.condition || 'No condition set'}
                      {copy.notes && <small>{copy.notes}</small>}
                    </span>
                    <span>{copy.id === game.id ? 'Shown' : copy.value === undefined ? 'No price' : formatMoney(copy.value)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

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
          {!game.wanted && (
            <li>
              <button type="button" onClick={() => onAddCopy(game)}>
                Add another copy
              </button>
            </li>
          )}
          <li>
            <button type="button" className="remove" onClick={() => onDelete(game)}>
              {copies.length > 1 ? 'Delete this copy' : 'Delete'}
            </button>
          </li>
        </ul>
      </div>
    </dialog>
  )
}
