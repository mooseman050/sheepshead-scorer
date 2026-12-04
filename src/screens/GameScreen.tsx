// Score view (SPEC 5.3): the running-score grid, the status bar and the main buttons.
// Every number comes from the engine (`scoreGrid`, `statusBar`); nothing is worked out here.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DoublersDialog } from '../components/DoublersDialog'
import {
  canScoreNewHand,
  nobodyPicked,
  scoreGrid,
  statusBar,
  undoPass,
  type Game,
  type GridCell,
  type Player,
} from '../engine'
import { formatScore, type ScoreUnit } from '../format'

interface Props {
  game: Game
  /** Saves a change made on this screen (passes, doublers). */
  onChange: (game: Game) => void
  /** Show numbers as points or as dollars. */
  unit: ScoreUnit
  onToggleUnit: () => void
  onScoreHand: () => void
  /** Opens a scored hand for editing. `index` is its position in `game.entries`. */
  onEditHand: (index: number) => void
  /** Opens the payment form: `null` for a new payment, or the index of one to edit. */
  onPayment: (index: number | null) => void
  onPlayers: () => void
  onHome: () => void
  /** A row to scroll to and highlight (the hand just edited). Otherwise opens at the bottom. */
  focusIndex?: number | null
}

/** How long the full name stays up after tapping a nickname, in milliseconds. */
const NAME_SHOW_MS = 2500

export function GameScreen({
  game,
  onChange,
  unit,
  onToggleUnit,
  onScoreHand,
  onEditHand,
  onPayment,
  onPlayers,
  onHome,
  focusIndex = null,
}: Props) {
  const bar = statusBar(game)
  const rows = scoreGrid(game)
  const canScore = canScoreNewHand(game)
  const scroller = useRef<HTMLDivElement>(null)
  const [nameShown, setNameShown] = useState<Player | null>(null)
  const [doublersOpen, setDoublersOpen] = useState(false)
  const columns = game.players.length + 2

  // Open scrolled to the bottom (newest row), or to the row that was just edited.
  // Also jump to the bottom when a new row is added.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const focused = focusIndex === null ? null : el.querySelector(`[data-index="${focusIndex}"]`)
    if (focused) focused.scrollIntoView({ block: 'center', inline: 'nearest' })
    else el.scrollTop = el.scrollHeight
  }, [focusIndex, rows.length])

  useEffect(() => {
    if (!nameShown) return
    const t = window.setTimeout(() => setNameShown(null), NAME_SHOW_MS)
    return () => window.clearTimeout(t)
  }, [nameShown])

  return (
    <main className="score-screen">
      <div className="grid-scroll" ref={scroller}>
        <table className={`score-grid${unit === 'money' ? ' money' : ''}`}>
          <thead>
            <tr>
              <th className="col-num" scope="col" aria-label="Hand number">
                #
              </th>
              <th className="col-code" scope="col" aria-label="Code" />
              {game.players.map((p) => (
                <th key={p.id} scope="col" className={p.active ? '' : 'left-game'}>
                  <button
                    type="button"
                    className="nick-head"
                    aria-label={`${p.nickname}: ${p.name}`}
                    onClick={() => setNameShown(p)}
                  >
                    {p.nickname}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const focused = row.index === focusIndex ? ' focused' : ''
              if (row.kind === 'leave' || row.kind === 'rejoin') {
                return (
                  <tr key={row.index} className={`status-note ${row.kind}`} data-index={row.index}>
                    <td colSpan={columns}>
                      <span>{row.note}</span>
                    </td>
                  </tr>
                )
              }
              const cells = game.players.map((p) => <Cell key={p.id} cell={row.cells[p.id]} unit={unit} />)
              if (row.kind === 'payment') {
                const edit = () => onPayment(row.index)
                return [
                  <tr
                    key={`${row.index}-note`}
                    className="payment-note"
                    data-index={row.index}
                    onClick={edit}
                  >
                    <td colSpan={columns}>
                      <span>{row.note}</span>
                    </td>
                  </tr>,
                  <tr
                    key={row.index}
                    className={`grid-payment${focused}`}
                    onClick={edit}
                    aria-label={`Payment ${row.note}. Tap to edit or remove.`}
                  >
                    <th scope="row" className="col-num" />
                    <td className="col-code">{row.code}</td>
                    {cells}
                  </tr>,
                ]
              }
              return (
                <tr
                  key={row.index}
                  className={`grid-hand${focused}`}
                  data-index={row.index}
                  onClick={() => onEditHand(row.index)}
                  aria-label={`Hand ${row.handNumber}. Tap to edit.`}
                >
                  <th scope="row" className="col-num">
                    {row.handNumber}
                  </th>
                  <td className="col-code">{row.code}</td>
                  {cells}
                </tr>
              )
            })}
          </tbody>
        </table>
        {rows.length === 0 && <p className="muted grid-empty">No hands yet. Tap “Score next hand” to start.</p>}
      </div>

      {nameShown && (
        <div className="name-toast" role="status" onClick={() => setNameShown(null)}>
          <b>{nameShown.nickname}</b> = {nameShown.name}
          {!nameShown.active && <span className="muted"> (left the game)</span>}
        </div>
      )}

      <footer className="score-footer">
        <div className="status-row">
          <div className="status-bar" role="status">
            <span className="status-part">{bar.hand} ·</span> <span className="status-part">{bar.dealer}</span>
            {bar.badge && (
              <>
                {' · '}
                <span className="multiplier-badge">{bar.badge}</span>
              </>
            )}
            {bar.doublers && (
              <>
                {' · '}
                <span className="status-part">{bar.doublers}</span>
              </>
            )}
          </div>
          <button type="button" className="button home-button" onClick={onHome}>
            Home
          </button>
        </div>
        {!canScore.ok && <p className="bottom-reason problem">{canScore.reason}</p>}
        <button type="button" className="button primary big" disabled={!canScore.ok} onClick={onScoreHand}>
          Score next hand
        </button>
        <div className="score-buttons">
          <button
            type="button"
            className={`button${game.currentPasses > 0 ? '' : ' span-2'}`}
            disabled={!canScore.ok}
            onClick={() => onChange(nobodyPicked(game))}
          >
            Nobody picked
          </button>
          {game.currentPasses > 0 && (
            <button type="button" className="button" onClick={() => onChange(undoPass(game))}>
              Undo pass
            </button>
          )}
          <button type="button" className="button" onClick={() => setDoublersOpen(true)}>
            Doublers
          </button>
          <button type="button" className="button" onClick={() => onPayment(null)}>
            Payment
          </button>
          <button
            type="button"
            className="button unit-toggle"
            aria-label={`Showing ${unit === 'money' ? 'dollars' : 'points'}. Tap to switch.`}
            onClick={onToggleUnit}
          >
            <span className={unit === 'points' ? 'on' : ''}>Points</span>
            {' / '}
            <span className={unit === 'money' ? 'on' : ''}>$</span>
          </button>
          <button type="button" className="button" onClick={onPlayers}>
            Players
          </button>
        </div>
      </footer>

      {doublersOpen && (
        <DoublersDialog game={game} onChange={onChange} onClose={() => setDoublersOpen(false)} />
      )}
    </main>
  )
}

/** One player's cell: running total, markers (d, P, *) and colour. */
function Cell({ cell, unit }: { cell: GridCell; unit: ScoreUnit }) {
  const marks = `${cell.dealer ? 'd' : ''}${cell.picker ? 'P' : ''}${cell.partner ? '*' : ''}`
  return (
    <td className={`cell ${cell.tone}`}>
      {formatScore(cell.total, unit)}
      {marks && <sup>{marks}</sup>}
    </td>
  )
}
