// Players screen (SPEC 5.5): add, edit, reorder, leave and rejoin.
import { useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PlayerForm } from '../components/PlayerForm'
import { NewProfileButton, ProfileGrid } from '../components/ProfilePicker'
import { SeatList } from '../components/SeatList'
import {
  addProfileToGame,
  checkAddProfile,
  checkLeave,
  checkNickname,
  checkPlayerEdit,
  checkProfile,
  checkRoomForPlayer,
  inGame,
  pickableProfiles,
  type Profile,
  currentTotals,
  editPlayer,
  leaveGame,
  leaveMessage,
  moveSeatInGame,
  rejoinGame,
  type Game,
  type Player,
  type PlayerId,
} from '../engine'
import { formatPoints } from '../format'

interface Props {
  game: Game
  onChange: (game: Game) => void
  onDone: () => void
  /** The group's roster: players are added from it, and editing a player edits their profile. */
  roster?: Profile[]
  onSaveProfile?: (profile: Profile) => void
}

export function PlayersScreen({ game, onChange, onDone, roster = [], onSaveProfile = () => {} }: Props) {
  const [editingId, setEditingId] = useState<PlayerId | null>(null)
  const [leaving, setLeaving] = useState<Player | null>(null)
  const room = checkRoomForPlayer(game.players)
  const totals = currentTotals(game)
  const profileOf = (id: string | undefined) => (id ? roster.find((r) => r.id === id) : undefined)

  return (
    <main className="screen">
      <h1>Players</h1>
      <p className="muted">
        Drag ☰ or use ▲ ▼ to change seats. Past hands don’t change. Tap ✎ to edit a player or to leave the game.
      </p>

      <SeatList
        players={game.players}
        onMove={(from, to) => onChange(moveSeatInGame(game, from, to))}
        actions={(p) => (
          <button
            type="button"
            className="icon-button"
            aria-label={`Edit ${p.name}`}
            onClick={() => setEditingId(editingId === p.id ? null : p.id)}
          >
            ✎
          </button>
        )}
        below={(p) => {
          const leave = checkLeave(game, p.id)
          return (
            <>
              {!p.active && (
                <div className="left-note">
                  <span>Left the game · score {formatPoints(totals[p.id] ?? 0)}</span>
                  <button type="button" className="button" onClick={() => onChange(rejoinGame(game, p.id))}>
                    Rejoin
                  </button>
                </div>
              )}
              {editingId === p.id && (
                <>
                  {profileOf(p.profileId) && (
                    <p className="muted small-print">Changes their name everywhere, past games included.</p>
                  )}
                  <PlayerForm
                    initialName={p.name}
                    initialNickname={p.nickname}
                    submitLabel="Save"
                    check={(name, nick) => {
                      const profile = profileOf(p.profileId)
                      const inRoster = profile ? checkProfile({ name, nickname: nick }, roster, profile.id) : { ok: true as const }
                      return inRoster.ok ? checkPlayerEdit(p.id, name, nick, game.players) : inRoster
                    }}
                    onSubmit={(name, nick) => {
                      const profile = profileOf(p.profileId)
                      const edited = editPlayer(game, p.id, name, nick)
                      const player = edited.players.find((x) => x.id === p.id)!
                      if (profile) onSaveProfile({ ...profile, name: player.name, nickname: player.nickname })
                      onChange(edited)
                      setEditingId(null)
                    }}
                    onCancel={() => setEditingId(null)}
                  />
                  {p.active && (
                    <div className="leave-area">
                      <button
                        type="button"
                        className="button danger"
                        disabled={!leave.ok}
                        onClick={() => setLeaving(p)}
                      >
                        Leave game
                      </button>
                      {!leave.ok && <p className="muted small-print">{leave.reason}</p>}
                    </div>
                  )}
                </>
              )}
            </>
          )
        }}
      />

      <section className="card">
        <h2>Add a player</h2>
        <p className="muted">Tap someone from the roster. They go in the last seat and start at 0.</p>
        {room.ok ? (
          <>
            <ProfileGrid
              profiles={pickableProfiles(roster).filter((profile) => !inGame(game, profile.id))}
              onTap={(profile) => onChange(addProfileToGame(game, profile))}
              why={(profile) => {
                const check = checkAddProfile(game, profile)
                return check.ok ? null : 'nickname taken'
              }}
            />
            <NewProfileButton
              roster={roster}
              extraCheck={(_name, nick) => checkNickname(nick, game.players)}
              onCreate={(profile) => {
                onSaveProfile(profile)
                onChange(addProfileToGame(game, profile))
              }}
            />
          </>
        ) : (
          <p className="muted">{room.reason}</p>
        )}
      </section>

      <footer className="bottom-bar">
        <button type="button" className="button primary grow" onClick={onDone}>
          Done
        </button>
      </footer>

      {leaving && (
        <ConfirmDialog
          title={`${leaving.name} leaves the game?`}
          message={leaveMessage(game, leaving.id)}
          confirmLabel="Leave game"
          onConfirm={() => {
            onChange(leaveGame(game, leaving.id))
            setLeaving(null)
            setEditingId(null)
          }}
          onCancel={() => setLeaving(null)}
        />
      )}
    </main>
  )
}
