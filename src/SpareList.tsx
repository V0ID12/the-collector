import { Cover } from './Cover'
import { makerOf, type Game } from './games'
import { formatMoney } from './money'
import type { Duplicate } from './spares'

interface Props {
  duplicates: Duplicate[]
  onOpen: (game: Game) => void
}

/** Every copy of the games owned more than once, with the one to keep first. */
export function SpareList({ duplicates, onOpen }: Props) {
  const spares = duplicates.flatMap((d) => d.spares)
  const worth = spares.reduce((sum, g) => sum + (g.value ?? 0), 0)
  const unpriced = spares.filter((g) => g.value === undefined).length

  return (
    <section>
      <p className="spare-total">
        {spares.length} {spares.length === 1 ? 'spare copy' : 'spare copies'}
        {worth > 0 && `, worth ${formatMoney(worth)}`}
      </p>
      <p className="price-intro">
        {worth > 0 && unpriced > 0 && `${unpriced} ${unpriced === 1 ? 'has' : 'have'} no price yet. `}
        The copy to keep is the one in the best condition, or the most valuable if they match. When you sell or trade one, tap it and choose Delete this copy.
      </p>
      <ul className="spares">
        {duplicates.map(({ keep, spares }) => (
          <li key={keep.id} className="copies" data-maker={makerOf(keep.console)}>
            <div className="copies-head">
              <Cover id={keep.cover} />
              <h2>{keep.title}</h2>
              <span>{keep.console}</span>
            </div>
            <ul>
              {[keep, ...spares].map((g) => (
                <li key={g.id}>
                  <button type="button" onClick={() => onOpen(g)}>
                    <span className="sr-only">{g.title}: </span>
                    <span className={g === keep ? 'tag keep' : 'tag'}>{g === keep ? 'Keep' : 'Spare'}</span>
                    <span className="copy">
                      {g.condition || 'No condition set'}
                      {[g.title !== keep.title && g.title, g.notes].filter(Boolean).map((text) => (
                        <span key={String(text)} className="notes">
                          {text}
                        </span>
                      ))}
                    </span>
                    <span className="value">{g.value === undefined ? 'No price' : formatMoney(g.value)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  )
}
