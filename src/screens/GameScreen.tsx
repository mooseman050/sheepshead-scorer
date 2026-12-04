// Score view (SPEC 5.3): the running-score grid, the status bar and the main buttons.
// Every number comes from the engine (`scoreGrid`, `statusBar`); nothing is worked out here.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DoublersDialog } from '../components/DoublersDialog'
import { NumberPad } from '../components/NumberPad'
import {
  addOneToNextMultiplier,
  canScoreNewHand,
  checkMultiplier,
  currentDealer,
  currentMultiplier,
  dealerChoices,
  scoreGrid,
  setNextDealer,
  setNextMultiplier,
  statusBar,
  upcomingDoublerRows,
  type Game,
  type GridCell,
  type Player,
} from '../engine'
import { formatScore, type ScoreUnit } from '../format'
import { useLongPress } from '../hooks/useLongPress'

interface Props {
  game: Game
  /** Saves a change made on this screen (multiplier, doublers). */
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
  /** A row to highlight (the hand just edited). The view still opens at the last scored row. */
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
  const [padOpen, setPadOpen] = useState(false)
  const [dealerOpen, setDealerOpen] = useState(false)
  const upcoming = upcomingDoublerRows(game)
  const columns = game.players.length + 2
  const lastIndex = rows.length > 0 ? rows[rows.length - 1].index : null

  // The multiplier in the command box: tap +1, press and hold to type a number.
  const multiplierPress = useLongPress(
    () => setPadOpen(true),
    () => onChange(addOneToNextMultiplier(game)),
  )

  // Scroll so the last scored row is fully visible, its bottom edge right at
  // the top of the command box, every time the score view opens (including
  // after scoring or editing a hand). Upcoming doubler rows stay out of view
  // below it. A hand that was just edited flashes if it's on screen.
  //
  // Phones can still be settling the layout when the screen first appears
  // (fonts, the address bar, row heights), so the scroll is done again after
  // the next frames and whenever the grid changes size, until the
  // scorekeeper touches the grid themselves.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    let userScrolled = false

    function align() {
      if (!el || userScrolled) return
      const last = el.querySelector<HTMLElement>('[data-last]')
      if (!last) {
        el.scrollTop = 0
        return
      }
      const box = el.getBoundingClientRect()
      // clientHeight leaves out a sideways scrollbar, if there is one.
      const visibleBottom = box.top + el.clientTop + el.clientHeight
      el.scrollTop += Math.ceil(last.getBoundingClientRect().bottom - visibleBottom)
    }

    align()
    let frame = requestAnimationFrame(() => {
      align()
      frame = requestAnimationFrame(align)
    })
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => align())
    resize?.observe(el)
    const table = el.querySelector('table')
    if (table) resize?.observe(table)
    // Stop re-aligning once the scorekeeper scrolls the grid themselves.
    const stop = () => {
      userScrolled = true
    }
    el.addEventListener('touchstart', stop, { passive: true })
    el.addEventListener('wheel', stop, { passive: true })
    el.addEventListener('pointerdown', stop)
    return () => {
      cancelAnimationFrame(frame)
      resize?.disconnect()
      el.removeEventListener('touchstart', stop)
      el.removeEventListener('wheel', stop)
      el.removeEventListener('pointerdown', stop)
    }
  }, [rows.length, upcoming.length])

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
                  <tr
                    key={row.index}
                    className={`status-note ${row.kind}`}
                    data-index={row.index}
                    data-last={row.index === lastIndex ? '' : undefined}
                  >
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
                    data-last={row.index === lastIndex ? '' : undefined}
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
                  data-last={row.index === lastIndex ? '' : undefined}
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
            {upcoming.map((u) => (
              <tr key={`up-${u.handNumber}`} className="grid-upcoming" aria-label={`Hand ${u.handNumber}: doubler to come`}>
                <th scope="row" className="col-num">
                  {u.handNumber}
                </th>
                <td className="col-code">{u.code}</td>
                {game.players.map((p) => (
                  <td key={p.id} className="cell blank" />
                ))}
              </tr>
            ))}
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
        <div className="status-row" role="status">
          <div className="status-bar">
            <span className="status-part">{bar.hand} ·</span>{' '}
            <button
              type="button"
              className="dealer-tap"
              aria-label={`${bar.dealer}. Tap to choose who deals next.`}
              onClick={() => setDealerOpen(true)}
            >
              <span className="status-part">{bar.dealer}</span>
              <span className="dealer-caret" aria-hidden="true">
                ▾
              </span>
            </button>
          </div>
          <button type="button" className="button home-button" onClick={onHome}>
            Home
          </button>
        </div>
        <div className="multiplier-row">
          <button
            type="button"
            className={`multiplier-tap${bar.raised ? ' multiplier-badge' : ''}`}
            aria-label={`Multiplier ${bar.multiplier}. Tap to add one, press and hold to type a number.`}
            {...multiplierPress}
          >
            {bar.multiplier}
          </button>
          {bar.doublers && <span className="status-part doublers-left">{bar.doublers}</span>}
          <span className="multiplier-hint">tap +1 · hold to type</span>
        </div>
        {!canScore.ok && <p className="bottom-reason problem">{canScore.reason}</p>}
        <button type="button" className="button primary big" disabled={!canScore.ok} onClick={onScoreHand}>
          Score next hand
        </button>
        <div className="score-buttons">
          <button type="button" className="button" onClick={() => setDoublersOpen(true)}>
            Add doublers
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

      {padOpen && (
        <NumberPad
          title="Multiplier"
          prefix="x"
          current={currentMultiplier(game)}
          check={checkMultiplier}
          onDone={(m) => {
            onChange(setNextMultiplier(game, m))
            setPadOpen(false)
          }}
          onCancel={() => setPadOpen(false)}
        />
      )}

      {dealerOpen && (
        <DealerPicker
          players={dealerChoices(game)}
          current={currentDealer(game)}
          onPick={(id) => {
            onChange(setNextDealer(game, id))
            setDealerOpen(false)
          }}
          onClose={() => setDealerOpen(false)}
        />
      )}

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

/** Tap "Dealer: …" in the command box → pick who deals the next hand. */
function DealerPicker({
  players,
  current,
  onPick,
  onClose,
}: {
  players: Player[]
  current: string
  onPick: (id: string) => void
  onClose: () => void
}) {
  return (
    <div className="overlay sheet-overlay" onClick={onClose}>
      <div
        className="dialog sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dealer-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="dealer-title">Who deals next?</h2>
        <div className="menu-buttons">
          <div className="dealer-choices">
            {players.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`button menu-button${p.id === current ? ' current' : ''}`}
              aria-pressed={p.id === current}
              onClick={() => onPick(p.id)}
            >
              {p.name}
              {p.id === current && ' ✓'}
            </button>
          ))}
          </div>
          <button type="button" className="button link" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
