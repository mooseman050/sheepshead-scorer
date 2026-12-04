// Boxes for the scorer role (SPEC 5.14): who's scoring on this phone, short notices,
// changes that couldn't be saved, and the "Viewing · Mike is scoring" banner.
import { useState } from 'react'
import { pickableProfiles, type Profile } from '../engine'
import { NEED_CONNECTION, type Scorer } from '../group/scorer'
import { NewProfileButton, ProfileGrid } from './ProfilePicker'
import type { LostChanges } from '../group/unsaved'

/**
 * Who to offer first in "Who's scoring on this phone?": the game's players
 * (with a profile), in seat order. Empty = no game: the whole roster.
 */
export function scorerFirstChoices(roster: Profile[], profileIds: (string | undefined)[]): Profile[] {
  const byId = new Map(roster.map((p) => [p.id, p]))
  const found: Profile[] = []
  for (const id of profileIds) {
    const profile = id ? byId.get(id) : undefined
    if (profile && !found.includes(profile)) found.push(profile)
  }
  return found
}

/**
 * "Who's scoring on this phone?" — a pick from the roster (SPEC 5.14, 5.11),
 * asked the first time this phone scores or takes over. The current game's
 * players come first, with "Other players…" for the whole roster.
 * "+ New player" adds someone to the roster on the spot.
 */
export function ScorerPickerDialog({
  roster,
  current = null,
  first = [],
  onPick,
  onCreate,
  onCancel,
}: {
  roster: Profile[]
  /** The profile chosen before, if any. */
  current?: string | null
  /** Profile IDs of the game's players, offered first (SPEC 5.14). */
  first?: (string | undefined)[]
  onPick: (profileId: string) => void
  /** Saves a new profile to the roster (then it's picked). */
  onCreate: (profile: Profile) => void
  onCancel: () => void
}) {
  const firstChoices = scorerFirstChoices(roster, first)
  const [showAll, setShowAll] = useState(firstChoices.length === 0)
  return (
    <div className="overlay" onClick={onCancel}>
      <div
        className="dialog scorer-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby="scorer-name-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="scorer-name-title">Who’s scoring on this phone?</h2>
        {firstChoices.length > 0 && (
          <>
            {!showAll && <p className="muted small-print">Players in this game:</p>}
            <ProfileGrid profiles={firstChoices} picked={current ? [current] : []} onTap={(p) => onPick(p.id)} />
          </>
        )}
        {!showAll ? (
          <button type="button" className="button link other-players" onClick={() => setShowAll(true)}>
            Other players…
          </button>
        ) : (
          <>
            {firstChoices.length > 0 && <p className="muted small-print">Everyone else in the roster:</p>}
            <ProfileGrid
              profiles={pickableProfiles(roster).filter((p) => !firstChoices.includes(p))}
              picked={current ? [current] : []}
              onTap={(p) => onPick(p.id)}
            />
            <NewProfileButton
              roster={roster}
              onCreate={(profile) => {
                onCreate(profile)
                onPick(profile.id)
              }}
            />
          </>
        )}
        <p className="muted small-print">
          Other phones will see “Mike is scoring”. This phone remembers it; change it in Group settings.
        </p>
        <div className="form-buttons">
          <button type="button" className="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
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
  const one = lost.items.length === 1
  return (
    <div className="overlay">
      <div className="dialog lost-dialog" role="alertdialog" aria-modal="true" aria-labelledby="lost-title">
        <h2 id="lost-title">
          {one ? 'This change wasn’t saved' : `These ${lost.items.length} changes weren’t saved`}
        </h2>
        <p>
          {lost.takenBy
            ? `${lost.takenBy} took over scoring while this phone was offline, so ${one ? 'it' : 'these'} couldn’t be saved. Ask ${lost.takenBy} to enter ${one ? 'it' : 'them'} again:`
            : `The game changed on another phone while this one was offline, so ${one ? 'it' : 'these'} couldn’t be saved. Enter ${one ? 'it' : 'them'} again if still needed:`}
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

/** What the "Viewing" banner needs. */
export interface ViewingProps {
  scorer: Scorer | null
  /** The scorer's phone hasn't been seen for over a minute. */
  scorerOffline?: boolean
  /** This phone has a live connection (taking over needs one). */
  online?: boolean
  /** A take-over is waiting for the database. */
  busy?: boolean
  onTakeOver: () => void
}

/** The banner at the top of the score view on every phone that isn't scoring. */
export function ViewingBanner({ scorer, scorerOffline = false, online = true, busy = false, onTakeOver }: ViewingProps) {
  return (
    <div className="viewing-banner" role="status">
      <div className="viewing-row">
        <span className="viewing-text">
          <b>Viewing</b> · {scorer ? `${scorer.name} is scoring` : 'Nobody is scoring'}
          {scorer && scorerOffline && <span className="scorer-offline"> · offline</span>}
        </span>
        <button type="button" className="button take-over" disabled={!online || busy} onClick={onTakeOver}>
          {busy ? 'Taking over…' : 'Take over scoring'}
        </button>
      </div>
      {!online && <p className="viewing-note">{NEED_CONNECTION}</p>}
    </div>
  )
}
