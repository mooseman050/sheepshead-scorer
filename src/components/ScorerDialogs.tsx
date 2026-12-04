// Boxes for the scorer role (SPEC 5.14): the name question, short notices,
// changes that couldn't be saved, and the "Viewing · Mike is scoring" banner.
import { useState } from 'react'
import { cleanScorerName, SCORER_NAME_MAX, type Scorer } from '../group/scorer'
import type { LostChanges } from '../group/unsaved'

/** "Who's scoring on this phone?" — asked the first time this phone scores or takes over. */
export function ScorerNameDialog({
  initial = '',
  onSave,
  onCancel,
}: {
  initial?: string
  onSave: (name: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial)
  const clean = cleanScorerName(name)
  return (
    <div className="overlay" onClick={onCancel}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="scorer-name-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          if (clean) onSave(clean)
        }}
      >
        <h2 id="scorer-name-title">Who’s scoring on this phone?</h2>
        <label className="field">
          <span className="visually-hidden">Your name</span>
          <input
            value={name}
            maxLength={SCORER_NAME_MAX}
            placeholder="Your name"
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <p className="muted small-print">
          Other phones will see “{clean || 'Mike'} is scoring”. This phone remembers it; change it in Group settings.
        </p>
        <div className="form-buttons">
          <button type="button" className="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={!clean}>
            Save
          </button>
        </div>
      </form>
    </div>
  )
}

/** A short message with an OK button. */
export function NoticeDialog({ title, message, onOk }: { title: string; message: string; onOk: () => void }) {
  return (
    <div className="overlay" onClick={onOk}>
      <div
        className="dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="notice-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="notice-title">{title}</h2>
        <p>{message}</p>
        <div className="form-buttons">
          <button type="button" className="button primary grow" onClick={onOk} autoFocus>
            OK
          </button>
        </div>
      </div>
    </div>
  )
}

/** Changes made offline that were refused because someone else took over scoring. */
export function LostChangesDialog({ lost, onOk }: { lost: LostChanges; onOk: () => void }) {
  return (
    <div className="overlay">
      <div className="dialog lost-dialog" role="alertdialog" aria-modal="true" aria-labelledby="lost-title">
        <h2 id="lost-title">
          {lost.items.length === 1 ? 'This change wasn’t saved' : `These ${lost.items.length} changes weren’t saved`}
        </h2>
        <p>
          {lost.takenBy} took over scoring while this phone was offline, so these couldn’t be saved. Ask {lost.takenBy}{' '}
          to enter them again:
        </p>
        <ul className="lost-list">
          {lost.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
        <div className="form-buttons">
          <button type="button" className="button primary grow" onClick={onOk}>
            OK, they’ve been re-entered
          </button>
        </div>
      </div>
    </div>
  )
}

/** The banner at the top of the score view on every phone that isn't scoring. */
export function ViewingBanner({ scorer, onTakeOver }: { scorer: Scorer | null; onTakeOver: () => void }) {
  return (
    <div className="viewing-banner" role="status">
      <span className="viewing-text">
        <b>Viewing</b> · {scorer ? `${scorer.name} is scoring` : 'Nobody is scoring'}
      </span>
      <button type="button" className="button take-over" onClick={onTakeOver}>
        Take over scoring
      </button>
    </div>
  )
}
