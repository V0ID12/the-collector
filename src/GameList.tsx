import { Cover } from './Cover'
import { makerOf, type Game } from './games'
import { formatMoney } from './money'

interface GameListProps {
  games: Game[]
  onOpen: (game: Game) => void
  /** Needed only for lists that can hold wanted games. */
  onGotIt?: (game: Game) => void
  showConsole?: boolean
}

export function GameList({ games, onOpen, onGotIt, showConsole }: GameListProps) {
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
              {g.wanted && g.maxPrice !== undefined && <span>up to {formatMoney(g.maxPrice)}</span>}
              {!g.wanted && g.value !== undefined && <span className="value">{formatMoney(g.value)}</span>}
              {g.condition && <span>{g.condition}</span>}
            </span>
          </button>
          {g.wanted && onGotIt && (
            <button type="button" className="got-it" aria-label={`Got it: ${g.title}`} onClick={() => onGotIt(g)}>
              Got it
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}
