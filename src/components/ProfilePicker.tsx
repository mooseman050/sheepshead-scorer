// Picking people from the group's roster (SPEC 5.11): a grid of profiles to
// tap, and "+ New player", which makes a profile on the spot.
import { useState } from 'react'
import type { Check, Profile } from '../engine'
import { ProfileForm } from './ProfileForm'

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
 * "+ New player": a button that opens the full profile form (name, nickname,
 * optional Venmo, and "Save to roster" or "Guest (this game only)", SPEC
 * 5.11). The new profile goes into the group's profiles (`onCreate`), checked
 * against all of them (and anything else `extraCheck` says, e.g. a nickname
 * used in the game).
 */
export function NewProfileButton({
  roster,
  onCreate,
  extraCheck,
  label = '+ New player',
  allowGuest = true,
}: {
  roster: Profile[]
  onCreate: (profile: Profile) => void
  extraCheck?: (name: string, nickname: string) => Check
  label?: string
  allowGuest?: boolean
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
      <ProfileForm
        roster={roster}
        allowGuest={allowGuest}
        extraCheck={extraCheck}
        onSave={(profile) => {
          onCreate(profile)
          setOpen(false)
        }}
        onCancel={() => setOpen(false)}
      />
    </div>
  )
}
