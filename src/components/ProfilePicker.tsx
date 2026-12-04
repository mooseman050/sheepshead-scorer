// Picking people from the group's roster (SPEC 5.11): a grid of profiles to
// tap, and "+ New player", which makes a profile on the spot.
import { useState } from 'react'
import { checkProfile, makeProfile, type Check, type Profile } from '../engine'
import { PlayerForm } from './PlayerForm'

interface Props {
  /** The profiles to show (normally the roster without archived ones, A to Z). */
  profiles: Profile[]
  /** IDs shown as picked. */
  picked?: string[]
  onTap: (profile: Profile) => void
  /** A profile that can't be picked, and why (shown under its name), or null. */
  why?: (profile: Profile) => string | null
}

export function ProfileGrid({ profiles, picked = [], onTap, why }: Props) {
  if (profiles.length === 0) return <p className="muted">Nobody in the roster yet. Tap “+ New player”.</p>
  return (
    <div className="player-picker">
      {profiles.map((p) => {
        const reason = why?.(p) ?? null
        const on = picked.includes(p.id)
        return (
          <button
            key={p.id}
            type="button"
            className={`pick-chip${reason && !on ? ' unavailable' : ''}`}
            aria-pressed={on}
            aria-disabled={!!reason && !on}
            onClick={() => (!reason || on) && onTap(p)}
          >
            <span className="pick-name">{p.name}</span>
            <span className="nick small">{p.nickname}</span>
            {reason && !on && <span className="pick-left">{reason}</span>}
          </button>
        )
      })}
    </div>
  )
}

/**
 * "+ New player": a button that opens a name + nickname form. The new
 * profile goes into the roster (`onCreate`), checked against the whole
 * roster (and anything else `extraCheck` says, e.g. a nickname used in the game).
 */
export function NewProfileButton({
  roster,
  onCreate,
  extraCheck,
  label = '+ New player',
}: {
  roster: Profile[]
  onCreate: (profile: Profile) => void
  extraCheck?: (name: string, nickname: string) => Check
  label?: string
}) {
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <button type="button" className="button new-player" onClick={() => setOpen(true)}>
        {label}
      </button>
    )
  }
  return (
    <div className="card new-player-card">
      <h2>New player</h2>
      <p className="muted small-print">Saved to the roster for next time.</p>
      <PlayerForm
        submitLabel="Add"
        check={(name, nickname) => {
          const check = checkProfile({ name, nickname }, roster)
          return check.ok && extraCheck ? extraCheck(name, nickname) : check
        }}
        onSubmit={(name, nickname) => {
          onCreate(makeProfile({ name, nickname }))
          setOpen(false)
        }}
        onCancel={() => setOpen(false)}
      />
    </div>
  )
}
