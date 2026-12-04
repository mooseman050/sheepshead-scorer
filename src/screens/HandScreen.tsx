// Hand scoring screen (SPEC 5.4): choose roles, result, bump and multiplier,
// see each player's +/−, then Score. All rules and math come from the engine.
// Also used to edit a hand that was already scored (SPEC 5.3 "Editing").
import { useRef, useState, type PointerEvent } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { NumberPad } from '../components/NumberPad'
import {
  addOneToMultiplier,
  checkHand,
  checkMultiplier,
  editChangesPoints,
  previewHand,
  RESULT_LABELS,
  RESULTS,
  setBump,
  setDealer,
  setMultiplier,
  setResult,
  setRole,
  stepResult,
  togglePartner,
  togglePicker,
  toggleSitting,
  type HandEntry,
  type Player,
  type PlayerId,
  type Role,
} from '../engine'
import { formatChange, formatPoints } from '../format'
import { useLongPress } from '../hooks/useLongPress'

interface Props {
  /** The players at the table for this hand, in seat order (`active` = still in the game). */
  players: Player[]
  /** The hand to start from: the engine's defaults for a new hand, or the saved hand being edited. */
  initialHand: HandEntry
  /** Set when editing a hand that was already scored. */
  editing?: boolean
  /** Each player's score before this hand. */
  scoresBefore: Record<PlayerId, number>
  onScore: (hand: HandEntry) => void
  onCancel: () => void
  /** Bump was just checked (SPEC 5.8): called during the tap, so the phone allows sound. */
  onBump?: (hand: HandEntry) => void
}

const ROLE_LABELS: Record<Role, string> = {
  picker: 'Picker',
  partner: 'Partner',
  defender: 'Defender',
  sitting: 'Sitting',
}

/** How far (in pixels) a finger must slide to count as a swipe. */
const SWIPE_DISTANCE = 40

export function HandScreen({
  players,
  initialHand,
  editing = false,
  scoresBefore,
  onScore,
  onCancel,
  onBump,
}: Props) {
  const [hand, setHand] = useState(initialHand)
  const [menuFor, setMenuFor] = useState<PlayerId | null>(null)
  const [padOpen, setPadOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  // Bumped each time Bump is checked, to restart the shake animation.
  const [shakes, setShakes] = useState(0)

  const check = checkHand(hand)
  const preview = previewHand(hand)
  // Players who have left are hidden (SPEC 5.4).
  const shown = players.filter((p) => p.active)
  const dealer = players.find((p) => p.id === hand.dealerId)
  const menuPlayer = shown.find((p) => p.id === menuFor)

  const multiplierPress = useLongPress(
    () => setPadOpen(true),
    () => setHand((h) => addOneToMultiplier(h)),
  )

  function score() {
    // Changing a saved hand's points recalculates every row after it: ask first.
    if (editing && editChangesPoints(initialHand, hand)) setConfirming(true)
    else onScore(hand)
  }

  return (
    <main className="screen hand-screen">
      <header className="hand-header">
        <h1>{editing ? `Edit hand ${hand.handNumber}` : `Hand ${hand.handNumber}`}</h1>
        <span className="muted">Dealer: {dealer?.name}</span>
      </header>
      <p className="muted hint">
        Tap <b>P</b> for the picker, <b>★</b> for the partner, <b>🪑</b> for sitting. Press and hold a name for more.
      </p>

      <ol className="hand-list">
        {shown.map((p) => (
          <PlayerRow
            key={p.id}
            player={p}
            role={hand.roles[p.id] ?? 'sitting'}
            isDealer={p.id === hand.dealerId}
            scoreBefore={scoresBefore[p.id] ?? 0}
            change={preview ? preview[p.id] : null}
            onPicker={() => setHand((h) => togglePicker(h, p.id))}
            onPartner={() => setHand((h) => togglePartner(h, p.id))}
            onSitting={() => setHand((h) => toggleSitting(h, p.id))}
            onHold={() => setMenuFor(p.id)}
          />
        ))}
      </ol>

      <section className="hand-controls" aria-label="Result">
        <ResultSelector
          value={hand.result}
          onChange={(result) => setHand((h) => setResult(h, result))}
        />

        <div className="control-row">
          <label key={shakes} className={`bump-box${hand.bump ? ' checked shake' : ''}`}>
            <input
              type="checkbox"
              checked={hand.bump}
              onChange={(e) => {
                const bump = e.target.checked
                setHand((h) => setBump(h, bump))
                if (bump) {
                  setShakes((n) => n + 1)
                  onBump?.(setBump(hand, true))
                }
              }}
            />
            <span>Bump</span>
          </label>

          <button
            type="button"
            className={`button multiplier-button${hand.multiplier > 1 ? ' raised' : ''}`}
            aria-label={`Multiplier x${hand.multiplier}. Tap to add one, press and hold to type a number.`}
            {...multiplierPress}
          >
            <span className="multiplier-value">x{hand.multiplier}</span>
            <small>tap +1 · hold to type</small>
          </button>
        </div>
      </section>

      <footer className="bottom-bar hand-bottom">
        <p className={`bottom-reason ${check.ok ? 'ready' : 'problem'}`} role="status">
          {check.ok ? 'Ready to score' : check.reason}
        </p>
        <div className="bottom-buttons">
          <button type="button" className="button" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="button primary grow"
            disabled={!check.ok}
            onClick={score}
          >
            Score
          </button>
        </div>
      </footer>

      {menuPlayer && (
        <RoleMenu
          player={menuPlayer}
          role={hand.roles[menuPlayer.id] ?? 'sitting'}
          isDealer={menuPlayer.id === hand.dealerId}
          onRole={(role) => {
            setHand((h) => setRole(h, menuPlayer.id, role))
            setMenuFor(null)
          }}
          onMakeDealer={() => {
            setHand((h) => setDealer(h, menuPlayer.id))
            setMenuFor(null)
          }}
          onClose={() => setMenuFor(null)}
        />
      )}

      {confirming && (
        <ConfirmDialog
          title={`Change hand #${hand.handNumber}?`}
          message={`Are you sure you want to change hand #${hand.handNumber}? Scores after it will be recalculated.`}
          confirmLabel="Change it"
          onConfirm={() => onScore(hand)}
          onCancel={() => setConfirming(false)}
        />
      )}

      {padOpen && (
        <NumberPad
          title="Multiplier"
          prefix="x"
          current={hand.multiplier}
          check={checkMultiplier}
          onDone={(m) => {
            setHand((h) => setMultiplier(h, m))
            setPadOpen(false)
          }}
          onCancel={() => setPadOpen(false)}
        />
      )}
    </main>
  )
}

// ---- One player's row -------------------------------------------------------

interface RowProps {
  player: Player
  role: Role
  isDealer: boolean
  scoreBefore: number
  /** This hand's +/−, or null while the hand can't be scored yet. */
  change: number | null
  onPicker: () => void
  onPartner: () => void
  onSitting: () => void
  onHold: () => void
}

function PlayerRow({
  player,
  role,
  isDealer,
  scoreBefore,
  change,
  onPicker,
  onPartner,
  onSitting,
  onHold,
}: RowProps) {
  const hold = useLongPress(onHold)
  const sitting = role === 'sitting'

  return (
    <li className={`hand-row role-${role}`}>
      <div className="hand-who" {...hold}>
        <span className="hand-name">
          {player.name}
          {isDealer && (
            <span className="dealer-badge" aria-label="dealer">
              D
            </span>
          )}
        </span>
        <span className="hand-sub">
          <span className="nick small">{player.nickname}</span>
          <span>Score {formatPoints(scoreBefore)}</span>
          <span className="role-label">{ROLE_LABELS[role]}</span>
        </span>
      </div>

      <span
        className={`hand-change${change && change > 0 ? ' up' : ''}${change && change < 0 ? ' down' : ''}`}
        aria-label="this hand"
      >
        {change === null || sitting ? '' : formatChange(change)}
      </span>

      <span className="role-buttons">
        <button
          type="button"
          className="role-button picker"
          aria-pressed={role === 'picker'}
          aria-label={`${player.name} picked`}
          onClick={onPicker}
        >
          P
        </button>
        <button
          type="button"
          className="role-button partner"
          aria-pressed={role === 'partner'}
          aria-label={`${player.name} is partner`}
          onClick={onPartner}
        >
          ★
        </button>
        <button
          type="button"
          className="role-button sitting"
          aria-pressed={sitting}
          aria-label={`${player.name} is sitting`}
          onClick={onSitting}
        >
          🪑
        </button>
      </span>
    </li>
  )
}

// ---- Result selector: tap or swipe -----------------------------------------

function ResultSelector({ value, onChange }: { value: HandEntry['result']; onChange: (r: HandEntry['result']) => void }) {
  const startX = useRef<number | null>(null)
  const swiped = useRef(false)

  return (
    <div
      className="result-selector"
      role="radiogroup"
      aria-label="Result"
      onPointerDown={(e: PointerEvent) => {
        startX.current = e.clientX
        swiped.current = false
      }}
      onPointerUp={(e: PointerEvent) => {
        if (startX.current === null) return
        const dx = e.clientX - startX.current
        startX.current = null
        if (Math.abs(dx) >= SWIPE_DISTANCE) {
          swiped.current = true
          onChange(stepResult(value, dx > 0 ? 1 : -1))
        }
      }}
      onPointerCancel={() => {
        startX.current = null
      }}
    >
      {RESULTS.map((r) => (
        <button
          key={r}
          type="button"
          role="radio"
          aria-checked={value === r}
          className={`result-option${value === r ? ' selected' : ''}`}
          onClick={() => {
            // A swipe that ends on a button is not a tap.
            if (swiped.current) {
              swiped.current = false
              return
            }
            onChange(r)
          }}
        >
          {RESULT_LABELS[r]}
        </button>
      ))}
    </div>
  )
}

// ---- Press-and-hold menu ------------------------------------------------------

interface MenuProps {
  player: Player
  role: Role
  isDealer: boolean
  onRole: (role: Role) => void
  onMakeDealer: () => void
  onClose: () => void
}

const MENU_ROLES: Role[] = ['picker', 'partner', 'defender', 'sitting']

function RoleMenu({ player, role, isDealer, onRole, onMakeDealer, onClose }: MenuProps) {
  return (
    <div className="overlay sheet-overlay" onClick={onClose}>
      <div
        className="dialog sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="menu-title">{player.name}</h2>
        <div className="menu-buttons">
          {MENU_ROLES.map((r) => (
            <button
              key={r}
              type="button"
              className={`button menu-button${role === r ? ' current' : ''}`}
              aria-pressed={role === r}
              onClick={() => onRole(r)}
            >
              {ROLE_LABELS[r]}
              {role === r && ' ✓'}
            </button>
          ))}
          <button type="button" className="button menu-button" disabled={isDealer} onClick={onMakeDealer}>
            {isDealer ? 'Dealing now' : 'Make dealer'}
          </button>
          <button type="button" className="button link" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
