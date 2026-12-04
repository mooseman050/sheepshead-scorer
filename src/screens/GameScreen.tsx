// Score view (SPEC 5.3): the running-score grid, the status bar and the main buttons.
// Every number comes from the engine (`scoreGrid`, `gameStatus`); nothing is worked out here.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { canScoreNewHand, gameStatus, scoreGrid, type Game, type GridCell, type Player } from '../engine'
import { formatPoints } from '../format'

interface Props {
  game: Game
  onScoreHand: () => void
  /** Opens a scored hand for editing. `index` is its position in `game.entries`. */
  onEditHand: (index: number) => void
  onPlayers: () => void
  onHome: () => void
  /** A row to scroll to and highlight (the hand just edited). Otherwise opens at the bottom. */
  focusIndex?: number | null
}

/** How long the full name stays up after tapping a nickname, in milliseconds. */
const NAME_SHOW_MS = 2500

export function GameScreen({ game, onScoreHand, onEditHand, onPlayers, onHome, focusIndex = null }: Props) {
  const status = gameStatus(game)
  const rows = scoreGrid(game)
  const dealer = game.players.find((p) => p.id === status.dealerId)
  const canScore = canScoreNewHand(game)
  const scroller = useRef<HTMLDivElement>(null)
  const [nameShown, setNameShown] = useState<Player | null>(null)

  // Open scrolled to the bottom (newest row), or to the row that was just edited.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const focused = focusIndex === null ? null : el.querySelector(`[data-index="${focusIndex}"]`)
    if (focused) focused.scrollIntoView({ block: 'center', inline: 'nearest' })
    else el.scrollTop = el.scrollHeight
  }, [focusIndex])

  useEffect(() => {
    if (!nameShown) return
    const t = window.setTimeout(() => setNameShown(null), NAME_SHOW_MS)
    return () => window.clearTimeout(t)
  }, [nameShown])

  return (
    <main className="score-screen">
      <div className="grid-scroll" ref={scroller}>
        <table className="score-grid">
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
              const rowClass = `grid-${row.kind}${row.index === focusIndex ? ' focused' : ''}`
              const cells = game.players.map((p) => <Cell key={p.id} cell={row.cells[p.id]} />)
              if (row.kind === 'payment') {
                return [
                  <tr key={`${row.index}-note`} className="payment-note" data-index={row.index}>
                    <td colSpan={game.players.length + 2}>
                      <span>{row.note}</span>
                    </td>
                  </tr>,
                  <tr key={row.index} className={rowClass}>
                    <th scope="row" className="col-num" />
                    <td className="col-code">{row.code}</td>
                    {cells}
                  </tr>,
                ]
              }
              return (
                <tr
                  key={row.index}
                  className={rowClass}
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
        <div className="status-bar" role="status">
          Hand {status.handNumber} · Dealer: {dealer?.name}
        </div>
        {!canScore.ok && <p className="bottom-reason problem">{canScore.reason}</p>}
        <button type="button" className="button primary big" disabled={!canScore.ok} onClick={onScoreHand}>
          Score next hand
        </button>
        {/* Room for Nobody picked, Doublers, Points/$ and Payment (Phase 5). */}
        <div className="score-buttons">
          <button type="button" className="button" onClick={onPlayers}>
            Players
          </button>
          <button type="button" className="button" onClick={onHome}>
            Home
          </button>
        </div>
      </footer>
    </main>
  )
}

/** One player's cell: running total, markers (d, P, *) and colour. */
function Cell({ cell }: { cell: GridCell }) {
  const marks = `${cell.dealer ? 'd' : ''}${cell.picker ? 'P' : ''}${cell.partner ? '*' : ''}`
  return (
    <td className={`cell ${cell.tone}`}>
      {formatPoints(cell.total)}
      {marks && <sup>{marks}</sup>}
    </td>
  )
}
