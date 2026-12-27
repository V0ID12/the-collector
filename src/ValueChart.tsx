import { useEffect, useRef, useState } from 'react'
import { formatDate, startOf } from './dates'
import { formatMoney } from './money'
import { axisTicks, type Snapshot } from './stats'

const HEIGHT = 200
const PLOT = { top: 10, bottom: 28, right: 8 }
const whole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

const describe = (s: Snapshot) => `${s.games} ${s.games === 1 ? 'game' : 'games'}, ${formatDate(startOf(s.day))}`

/** Value over time. It holds level between records, because nothing changed in between. */
export function ValueChart({ points }: { points: Snapshot[] }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  const values = points.map((p) => p.value)
  const ticks = axisTicks(Math.min(...values), Math.max(...values))
  const left = Math.max(...ticks.map((t) => whole.format(t / 100).length)) * 8 + 10
  const [start, end] = [startOf(points[0].day), startOf(points.at(-1)!.day)]
  const x = (p: Snapshot) => left + ((startOf(p.day) - start) / (end - start)) * (width - left - PLOT.right)
  const y = (cents: number) => PLOT.top + (1 - (cents - ticks[0]) / (ticks.at(-1)! - ticks[0])) * (HEIGHT - PLOT.top - PLOT.bottom)
  const line = points.map((p, i) => (i ? `H${x(p)}V${y(p.value)}` : `M${x(p)} ${y(p.value)}`)).join('')

  const at = Math.min(picked ?? points.length - 1, points.length - 1)
  const shown = points[at]

  function pick(clientX: number) {
    const from = clientX - box.current!.getBoundingClientRect().left
    setPicked(points.reduce((best, p, i) => (Math.abs(x(p) - from) < Math.abs(x(points[best]) - from) ? i : best), 0))
  }

  return (
    <>
      <p className="readout">
        <strong>{formatMoney(shown.value)}</strong> {describe(shown)}
      </p>
      <div
        ref={box}
        className="chart"
        role="slider"
        tabIndex={0}
        aria-label="Value on each day it changed"
        aria-valuemin={0}
        aria-valuemax={points.length - 1}
        aria-valuenow={at}
        aria-valuetext={`${formatMoney(shown.value)}, ${describe(shown)}`}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerMove={(e) => pick(e.clientX)}
        // Lifting a finger also counts as leaving, and the reading should stay up after a tap.
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}
        onBlur={() => setPicked(null)}
        onKeyDown={(e) => {
          const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: points.length - 1 }[e.key]
          if (to === undefined) return
          e.preventDefault()
          setPicked(Math.max(0, Math.min(points.length - 1, to)))
        }}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden="true">
            {ticks.map((t) => (
              <g key={t}>
                <line className="grid" x1={left} x2={width} y1={y(t)} y2={y(t)} />
                <text x={left - 10} y={y(t)} dy="0.35em" textAnchor="end">
                  {whole.format(t / 100)}
                </text>
              </g>
            ))}
            <text x={left} y={HEIGHT - 6}>
              {formatDate(start)}
            </text>
            <text x={width} y={HEIGHT - 6} textAnchor="end">
              Today
            </text>
            {picked !== null && <line className="crosshair" x1={x(shown)} x2={x(shown)} y1={PLOT.top} y2={HEIGHT - PLOT.bottom} />}
            <path className="line" d={line} />
            <circle cx={x(shown)} cy={y(shown.value)} r="5" />
          </svg>
        )}
      </div>
      <details>
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Games</th>
              <th scope="col">Value</th>
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((p) => (
              <tr key={p.day}>
                <td>{formatDate(startOf(p.day))}</td>
                <td>{p.games}</td>
                <td>{formatMoney(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}
