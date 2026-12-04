// Players screen (SPEC 5.5): add, edit, reorder, leave and rejoin.
import { useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PlayerForm } from '../components/PlayerForm'
import { SeatList } from '../components/SeatList'
import {
  addPlayerToGame,
  checkLeave,
  checkNewPlayer,
  checkPlayerEdit,
  checkRoomForPlayer,
  currentTotals,
  editPlayer,
  formatMoney,
  leaveGame,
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
}

export function PlayersScreen({ game, onChange, onDone }: Props) {
  const [editingId, setEditingId] = useState<PlayerId | null>(null)
  const [leaving, setLeaving] = useState<Player | null>(null)
  const room = checkRoomForPlayer(game.players)
  const totals = currentTotals(game)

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
                  <PlayerForm
                    initialName={p.name}
                    initialNickname={p.nickname}
                    submitLabel="Save"
                    check={(name, nick) => checkPlayerEdit(p.id, name, nick, game.players)}
                    onSubmit={(name, nick) => {
                      onChange(editPlayer(game, p.id, name, nick))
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
        <p className="muted">They go in the last seat and start at 0.</p>
        {room.ok ? (
          <PlayerForm
            submitLabel="Add"
            clearAfterSubmit
            check={(name, nick) => checkNewPlayer(name, nick, game.players)}
            onSubmit={(name, nick) => onChange(addPlayerToGame(game, name, nick))}
          />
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
          message={`${leaving.name}’s score stays at ${formatPoints(totals[leaving.id] ?? 0)} (${formatMoney(totals[leaving.id] ?? 0)}) and no payment is recorded. To settle up, use the Payment button. ${leaving.name} can rejoin later.`}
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
