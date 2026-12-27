import { Cover } from './Cover'
import { boxShape, type Game } from './games'
import { formatMoney } from './money'

interface Props {
  console: string
  /** Copies of the same game together, the best one first. */
  groups: Game[][]
  onOpen: (game: Game) => void
  /** Needed only for shelves of wanted games. */
  onGotIt?: (game: Game) => void
}

/** A shelf seen from the front: one box per game, however many copies there are. */
export function GameGrid({ console, groups, onOpen, onGotIt }: Props) {
  return (
    <ul className={`boxes ${boxShape(console)}`}>
      {groups.map(([best, ...others]) => (
        <li key={best.id}>
          <button type="button" className="tile" onClick={() => onOpen(best)}>
            <span className="art">
              <span className="blank" aria-hidden="true">
                {console}
              </span>
              <Cover id={best.cover} />
              {others.length > 0 && (
                <span className="count" aria-hidden="true">
                  ×{others.length + 1}
                </span>
              )}
            </span>
            <span className="title">{best.title}</span>
            {others.length > 0 && <span className="sr-only">, {others.length + 1} copies</span>}
            {best.wanted
              ? best.maxPrice !== undefined && <span className="value">up to {formatMoney(best.maxPrice)}</span>
              : best.value !== undefined && <span className="value">{formatMoney(best.value)}</span>}
          </button>
          {best.wanted && onGotIt && (
            <button type="button" className="got-it" aria-label={`Got it: ${best.title}`} onClick={() => onGotIt(best)}>
              Got it
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}
