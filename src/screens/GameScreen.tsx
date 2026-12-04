// Score view (SPEC 5.3): the running-score grid, the status bar and the main buttons.
// Every number comes from the engine (`scoreGrid`, `statusBar`); nothing is worked out here.
// On a phone that isn't scoring it's view-only (SPEC 5.14): a "Viewing" banner,
// nothing that changes the game, and tapping a hand shows its details.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DoublersDialog } from '../components/DoublersDialog'
import { NumberPad } from '../components/NumberPad'
import { ViewingBanner, type ViewingProps } from '../components/ScorerDialogs'
import {
  isLatePayment,
  addOneToNextMultiplier,
  canScoreNewHand,
  checkMultiplier,
  currentDealer,
  currentMultiplier,
  dealerChoices,
  handDetails,
  scoreGrid,
  setNextDealer,
  setNextMultiplier,
  statusBar,
  upcomingDoublerRows,
  type Game,
  type GridCell,
  type HandEntry,
  type Player,
  type Profile,
} from '../engine'
import { formatScore, formatScoreChange, type ScoreUnit } from '../format'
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
  /** Set on a phone that isn't scoring: the screen is view-only (SPEC 5.14). */
  viewing?: ViewingProps | null
  /** Set for a finished game from Past Games: read-only, with Back and Delete (SPEC 5.7). */
  archived?: ArchivedProps | null
}

/** What the score view needs to show a game from Past Games. */
export interface ArchivedProps {
  /** E.g. "Fri, Dec 4 · 23 hands". */
  title: string
  /** E.g. "Ended automatically" or "Started offline". */
  labels: string[]
  onBack: () => void
  onDelete: () => void
  /** Guests who played in it (SPEC 5.11), each with "Add to roster". */
  guests?: Profile[]
  onAddToRoster?: (guest: Profile) => void
  /** "Settled" or "$12.50 still owed" (SPEC 5.7). */
  settled?: string
  /** Records a payment on this past game (any phone in the group). */
  onPayment?: () => void
  /** Opens a payment recorded after the game, to change or remove it. */
  onEditPayment?: (index: number) => void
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
  viewing = null,
  archived = null,
}: Props) {
  const readOnly = viewing !== null || archived !== null
  const bar = statusBar(game)
  const rows = scoreGrid(game)
  const canScore = canScoreNewHand(game)
  const scroller = useRef<HTMLDivElement>(null)
  const [nameShown, setNameShown] = useState<Player | null>(null)
  const [doublersOpen, setDoublersOpen] = useState(false)
  const [padOpen, setPadOpen] = useState(false)
  const [dealerOpen, setDealerOpen] = useState(false)
  /** A hand whose details are showing (view-only phones). */
  const [detailsOf, setDetailsOf] = useState<HandEntry | null>(null)
  const upcoming = archived ? [] : upcomingDoublerRows(game)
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
    <main className={`score-screen${readOnly ? ' viewing' : ''}`}>
      {viewing && <ViewingBanner {...viewing} />}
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
                const late = isLatePayment(game.entries[row.index])
                const edit = !readOnly
                  ? () => onPayment(row.index)
                  : archived?.onEditPayment && late
                    ? () => archived.onEditPayment?.(row.index)
                    : undefined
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
                    aria-label={edit ? `Payment ${row.note}. Tap to edit or remove.` : `Payment ${row.note}`}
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
                  onClick={() => {
                    const entry = game.entries[row.index]
                    if (!readOnly) onEditHand(row.index)
                    else if (entry?.kind === 'hand') setDetailsOf(entry)
                  }}
                  aria-label={`Hand ${row.handNumber}. Tap to ${readOnly ? 'see its details' : 'edit'}.`}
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
        {rows.length === 0 && (
          <p className="muted grid-empty">
            {archived ? 'No hands were scored.' : readOnly ? 'No hands yet.' : 'No hands yet. Tap “Score next hand” to start.'}
          </p>
        )}
      </div>

      {nameShown && (
        <div className="name-toast" role="status" onClick={() => setNameShown(null)}>
          <b>{nameShown.nickname}</b> = {nameShown.name}
          {!nameShown.active && <span className="muted"> (left the game)</span>}
        </div>
      )}

      {archived && (
        <footer className="score-footer">
          <div className="status-row">
            <div className="status-bar">
              <span className="status-part">{archived.title}</span>
              {archived.settled && (
                <span className={`past-label ${archived.settled === 'Settled' ? 'settled' : 'owed'}`}>{archived.settled}</span>
              )}
              {archived.labels.map((label) => (
                <span key={label} className="past-label">
                  {label}
                </span>
              ))}
            </div>
          </div>
          {archived.guests?.map((guest) => (
            <div key={guest.id} className="guest-row">
              <span>
                Guest: <b>{guest.name}</b> ({guest.nickname})
              </span>
              <button type="button" className="button" onClick={() => archived.onAddToRoster?.(guest)}>
                Add to roster
              </button>
            </div>
          ))}
          <div className="score-buttons">
            <button type="button" className="button" onClick={archived.onBack}>
              Back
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
            {archived.onPayment && (
              <button type="button" className="button" onClick={archived.onPayment}>
                Payment
              </button>
            )}
            <button type="button" className="button danger" onClick={archived.onDelete}>
              Delete
            </button>
          </div>
        </footer>
      )}

      {!archived && (
      <footer className="score-footer">
        <div className="status-row" role="status">
          <div className="status-bar">
            <span className="status-part">{bar.hand} ·</span>{' '}
            {readOnly ? (
              <span className="status-part">{bar.dealer}</span>
            ) : (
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
            )}
          </div>
          <button type="button" className="button home-button" onClick={onHome}>
            Home
          </button>
        </div>
        <div className="multiplier-row">
          {readOnly ? (
            <span
              className={`multiplier-tap multiplier-shown${bar.raised ? ' multiplier-badge' : ''}`}
              aria-label={`Multiplier ${bar.multiplier}`}
            >
              {bar.multiplier}
            </span>
          ) : (
            <button
              type="button"
              className={`multiplier-tap${bar.raised ? ' multiplier-badge' : ''}`}
              aria-label={`Multiplier ${bar.multiplier}. Tap to add one, press and hold to type a number.`}
              {...multiplierPress}
            >
              {bar.multiplier}
            </button>
          )}
          {bar.doublers && <span className="status-part doublers-left">{bar.doublers}</span>}
          {!readOnly && <span className="multiplier-hint">tap +1 · hold to type</span>}
        </div>
        {!readOnly && !canScore.ok && <p className="bottom-reason problem">{canScore.reason}</p>}
        {!readOnly && (
          <button type="button" className="button primary big" disabled={!canScore.ok} onClick={onScoreHand}>
            Score next hand
          </button>
        )}
        <div className="score-buttons">
          {!readOnly && (
            <button type="button" className="button" onClick={() => setDoublersOpen(true)}>
              Add doublers
            </button>
          )}
          {!readOnly && (
            <button type="button" className="button" onClick={() => onPayment(null)}>
              Payment
            </button>
          )}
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
          {!readOnly && (
            <button type="button" className="button" onClick={onPlayers}>
              Players
            </button>
          )}
        </div>
      </footer>
      )}

      {readOnly && detailsOf && (
        <HandDetailsDialog hand={detailsOf} players={game.players} unit={unit} onClose={() => setDetailsOf(null)} />
      )}

      {!readOnly && padOpen && (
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

      {!readOnly && dealerOpen && (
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

      {!readOnly && doublersOpen && (
        <DoublersDialog game={game} onChange={onChange} onClose={() => setDoublersOpen(false)} />
      )}
    </main>
  )
}

/** One player's cell: running total, markers (P, *), colour, and a gold corner for the dealer. */
function Cell({ cell, unit }: { cell: GridCell; unit: ScoreUnit }) {
  const marks = `${cell.picker ? 'P' : ''}${cell.partner ? '*' : ''}`
  return (
    <td className={`cell ${cell.tone}${cell.dealer ? ' dealer' : ''}`}>
      {formatScore(cell.total, unit)}
      {marks && <sup>{marks}</sup>}
      {cell.dealer && <span className="visually-hidden"> (dealer)</span>}
    </td>
  )
}

/** A scored hand's details, read-only (tap a hand row on a phone that isn't scoring). */
function HandDetailsDialog({
  hand,
  players,
  unit,
  onClose,
}: {
  hand: HandEntry
  players: Player[]
  unit: ScoreUnit
  onClose: () => void
}) {
  const details = handDetails(hand, players)
  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="dialog hand-details"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hand-details-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="hand-details-title">{details.title}</h2>
        <ul className="details-lines">
          {details.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <table className="details-changes">
          <tbody>
            {details.changes.map(({ player, change }) => (
              <tr key={player.id}>
                <th scope="row">{player.name}</th>
                <td className={change > 0 ? 'up' : change < 0 ? 'down' : ''}>{formatScoreChange(change, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="form-buttons">
          <button type="button" className="button primary grow" onClick={onClose} autoFocus>
            Close
          </button>
        </div>
      </div>
    </div>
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
