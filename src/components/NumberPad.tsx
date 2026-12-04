// A big number pad in a box over the screen, for typing a whole number.
import { useState } from 'react'
import type { Check } from '../engine'

interface Props {
  title: string
  /** Shown before the number, e.g. "x" for a multiplier. */
  prefix?: string
  /** The value now, shown faintly until something is typed. */
  current: number
  /** The engine check for the typed number. */
  check: (value: number) => Check
  onDone: (value: number) => void
  onCancel: () => void
}

const MAX_DIGITS = 3
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back']

export function NumberPad({ title, prefix = '', current, check, onDone, onCancel }: Props) {
  const [typed, setTyped] = useState('')
  const value = Number(typed)
  const result = typed === '' ? null : check(value)

  function press(key: string) {
    if (key === 'clear') setTyped('')
    else if (key === 'back') setTyped((t) => t.slice(0, -1))
    else setTyped((t) => (t.length >= MAX_DIGITS ? t : (t + key).replace(/^0+(?=\d)/, '')))
  }

  return (
    <div className="overlay" onClick={onCancel}>
      <div
        className="dialog number-pad"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pad-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="pad-title">{title}</h2>
        <output className={`pad-display${typed === '' ? ' placeholder' : ''}`} aria-live="polite">
          {prefix}
          {typed === '' ? current : typed}
        </output>
        <p className="problem pad-problem" role="alert">
          {result && !result.ok ? result.reason : ' '}
        </p>
        <div className="pad-keys">
          {KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className="button pad-key"
              aria-label={key === 'back' ? 'Delete' : key === 'clear' ? 'Clear' : undefined}
              onClick={() => press(key)}
            >
              {key === 'back' ? '⌫' : key === 'clear' ? 'C' : key}
            </button>
          ))}
        </div>
        <div className="form-buttons">
          <button type="button" className="button" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="button primary grow"
            disabled={!result?.ok}
            onClick={() => onDone(value)}
          >
            OK
          </button>
        </div>
      </div>
    </div>
  )
}
