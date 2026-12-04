// New game setup (SPEC 5.2): pick the players from the roster (SPEC 5.11).
// Seat order = the order they're tapped; drag ☰ (or ▲ ▼) to change it.
import { useState } from 'react'
import { NewProfileButton, ProfileGrid } from '../components/ProfilePicker'
import { SeatList } from '../components/SeatList'
import {
  checkNewGame,
  MAX_PLAYERS,
  MIN_PLAYERS,
  moveSeat,
  pickableProfiles,
  playerFromProfile,
  profilesFromLastGame,
  type Player,
  type Profile,
} from '../engine'

interface Props {
  /** The group's roster. */
  roster: Profile[]
  /** Players from the last game, if there was one. */
  lastPlayers: Player[] | null
  /** "+ New player": saves a new profile to the roster. */
  onCreateProfile: (profile: Profile) => void
  onStart: (players: Player[]) => void
  onCancel: () => void
}

export function SetupScreen({ roster, lastPlayers, onCreateProfile, onStart, onCancel }: Props) {
  /** Picked profiles' IDs, in seat order. */
  const [picked, setPicked] = useState<string[]>([])
  const byId = new Map(roster.map((p) => [p.id, p]))
  const players = picked
    .map((id) => byId.get(id))
    .filter((p): p is Profile => !!p)
    .map(playerFromProfile)
  const ready = checkNewGame(players)
  const last = profilesFromLastGame(lastPlayers, roster)
  const full = players.length >= MAX_PLAYERS

  function toggle(profile: Profile) {
    setPicked((list) => (list.includes(profile.id) ? list.filter((id) => id !== profile.id) : [...list, profile.id]))
  }

  return (
    <main className="screen">
      <h1>New Game</h1>

      {last.length > 0 && (
        <button
          type="button"
          className="button big same-as-last"
          onClick={() => setPicked(last.map((p) => p.id))}
        >
          Same as last game
          <small>{last.map((p) => p.nickname).join(' · ')}</small>
        </button>
      )}

      <section>
        <h2>Who’s playing?</h2>
        <p className="muted small-print">
          Tap players in the order they sit (seat 1 deals first). {MIN_PLAYERS}–{MAX_PLAYERS} players.
        </p>
        <ProfileGrid
          profiles={pickableProfiles(roster)}
          picked={picked}
          onTap={toggle}
          why={() => (full ? 'full' : null)}
        />
        <NewProfileButton
          roster={roster}
          onCreate={(profile) => {
            onCreateProfile(profile)
            if (!full) setPicked((list) => [...list, profile.id])
          }}
        />
      </section>

      {players.length > 0 && (
        <section>
          <h2>Seats</h2>
          <p className="muted small-print">Drag ☰ or use ▲ ▼ to change the order.</p>
          <SeatList
            players={players}
            onMove={(from, to) => setPicked((list) => moveSeat(list, from, to))}
            actions={(p) => (
              <button
                type="button"
                className="icon-button remove"
                aria-label={`Remove ${p.name}`}
                onClick={() => setPicked((list) => list.filter((id) => id !== p.id))}
              >
                ✕
              </button>
            )}
          />
        </section>
      )}

      <footer className="bottom-bar">
        <button type="button" className="button" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="button primary grow"
          aria-disabled={!ready.ok}
          onClick={() => ready.ok && onStart(players)}
        >
          Start Game ({players.length})
        </button>
      </footer>
      {!ready.ok && <p className="problem bottom-reason">{ready.reason}</p>}
    </main>
  )
}
