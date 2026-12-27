import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { formatDate, startOf } from './dates'
import { db } from './db'
import { GameList } from './GameList'
import type { Game } from './games'
import { formatMoney, versusPaid } from './money'
import { gamesToPrice } from './prices'
import { byConsole, paidStats, snapshotOf, timeline, type Snapshot } from './stats'
import { ValueChart } from './ValueChart'

const countOf = (n: number) => `${n} ${n === 1 ? 'game' : 'games'}`

function change(first: Snapshot, now: Snapshot): string {
  const [value, games] = [now.value - first.value, now.games - first.games]
  const worth = value ? `${value > 0 ? 'Up' : 'Down'} ${formatMoney(Math.abs(value))}` : 'No change'
  const count = games ? `, with ${Math.abs(games)} ${games > 0 ? 'more' : 'fewer'} ${Math.abs(games) === 1 ? 'game' : 'games'}` : ''
  return `${worth} since ${formatDate(startOf(first.day))}${count}.`
}

interface Props {
  games: Game[]
  onOpen: (game: Game) => void
  onShowConsole: (name: string) => void
  onAddPrices: () => void
}

export function Stats({ games, onOpen, onShowConsole, onAddPrices }: Props) {
  const history = useLiveQuery(() => db.history.toArray().catch(() => []))
  const consoles = useMemo(() => byConsole(games), [games])
  const top = useMemo(() => gamesToPrice(games, 'highest').slice(0, 5), [games])
  const today = snapshotOf(games, Date.now())
  const points = timeline(history ?? [], today)
  const unpriced = games.filter((g) => g.value === undefined).length
  const most = consoles[0].value
  const { games: bought, paid, compared } = paidStats(games)

  return (
    <section className="stats">
      <p className="hero">{most ? formatMoney(today.value) : countOf(games.length)}</p>
      <p>
        {most ? `${countOf(games.length)} on ${consoles.length} ${consoles.length === 1 ? 'console' : 'consoles'}.` : 'None of your games has a price yet.'}{' '}
        {most > 0 && unpriced > 0 && `${unpriced} ${unpriced === 1 ? "has no price, so it isn't" : "have no price, so they aren't"} counted in the total.`}
      </p>
      {unpriced > 0 && (
        <button type="button" className="secondary" onClick={onAddPrices}>
          Add missing prices
        </button>
      )}

      <h2>By console</h2>
      <ul className="consoles">
        {consoles.map((c) => (
          <li key={c.name}>
            <button type="button" onClick={() => onShowConsole(c.name)}>
              <span className="name">{c.name}</span>
              <span className="amount">{c.unpriced === c.games ? 'No price' : formatMoney(c.value)}</span>
              {most > 0 && (
                <span className="track">
                  <span className="bar" style={{ width: `${(c.value / most) * 100}%` }} />
                </span>
              )}
              <span className="detail">
                {countOf(c.games)}
                {c.unpriced > 0 && c.unpriced < c.games && `, ${c.unpriced} without a price`}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {history && most > 0 && (
        <>
          <h2>Value over time</h2>
          <div className="card">
            {points.length > 1 ? (
              <>
                <p>{change(points[0], today)}</p>
                <ValueChart points={points} />
              </>
            ) : (
              <p>Tracking starts today at {formatMoney(today.value)}. Come back another day to see how it changes.</p>
            )}
          </div>
        </>
      )}

      <h2>What you paid</h2>
      <div className="card">
        {bought === 0 ? (
          <p>Nothing recorded yet. Tap a game in your collection to add what you paid, and you'll see here how that compares with its value.</p>
        ) : (
          <>
            <p className="readout">
              <strong>{formatMoney(paid)}</strong> for {countOf(bought)}
            </p>
            {compared.games > 0 && (
              <p>
                {compared.games < bought ? `The ${compared.games} with a value ${compared.games === 1 ? 'is' : 'are'}` : compared.games === 1 ? "It's" : "They're"} worth {formatMoney(compared.value)} now,{' '}
                {versusPaid(compared.value, compared.paid)} for {compared.games === 1 ? 'it' : 'them'}.
              </p>
            )}
            {bought < games.length && <p>The other {countOf(games.length - bought)} {games.length - bought === 1 ? "isn't" : "aren't"} included, because what you paid isn't recorded.</p>}
          </>
        )}
      </div>

      {top.length > 0 && (
        <>
          <h2>Most valuable</h2>
          <GameList games={top} onOpen={onOpen} showConsole />
        </>
      )}
    </section>
  )
}
