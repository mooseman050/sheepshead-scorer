// The Doublers box (SPEC 3.7, 5.3): add scheduled doublers, or set the count to any number.
import { useState } from 'react'
import {
  addDoublers,
  checkDoublers,
  currentMultiplier,
  doublersPerRound,
  multiplierBadge,
  setDoublers,
  type Game,
} from '../engine'
import { NumberPad } from './NumberPad'

interface Props {
  game: Game
  onChange: (game: Game) => void
  onClose: () => void
}

export function DoublersDialog({ game, onChange, onClose }: Props) {
  const [padOpen, setPadOpen] = useState(false)
  const round = doublersPerRound(game)
  const next = multiplierBadge(currentMultiplier(game)) ?? 'x1'

  if (padOpen) {
    return (
      <NumberPad
        title="Doublers left"
        current={game.doublersLeft}
        check={checkDoublers}
        onDone={(n) => {
          onChange(setDoublers(game, n))
          setPadOpen(false)
        }}
        onCancel={() => setPadOpen(false)}
      />
    )
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="doublers-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="doublers-title">Add doublers</h2>
        <p className="doublers-count" aria-live="polite">
          Doublers left: <b>{game.doublersLeft}</b>
        </p>
        <p className="muted">
          Each doubler hand starts at x2. This hand: <b>{next}</b>
        </p>
        <div className="doubler-buttons">
          <button type="button" className="button" onClick={() => onChange(addDoublers(game, 1))}>
            +1
          </button>
          <button type="button" className="button" onClick={() => onChange(addDoublers(game, 5))}>
            +5
          </button>
          <button type="button" className="button" onClick={() => onChange(addDoublers(game, round))}>
            +1 round
            <small>{round} hands</small>
          </button>
        </div>
        <div className="form-buttons">
          <button type="button" className="button" onClick={() => setPadOpen(true)}>
            Set number…
          </button>
          <button type="button" className="button primary" onClick={onClose}>
            Done
          </button>
        </div>
        <p className="muted small-print">To cancel doublers, tap “Set number…” and enter 0.</p>
      </div>
    </div>
  )
}
