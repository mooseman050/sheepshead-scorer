// Players screen (SPEC 5.5): add, edit, reorder. Leave/rejoin comes in Phase 5.
import { useState } from 'react'
import { PlayerForm } from '../components/PlayerForm'
import { SeatList } from '../components/SeatList'
import {
  addPlayerToGame,
  checkNewPlayer,
  checkPlayerEdit,
  checkRoomForPlayer,
  editPlayer,
  moveSeatInGame,
  type Game,
  type PlayerId,
} from '../engine'

interface Props {
  game: Game
  onChange: (game: Game) => void
  onDone: () => void
}

export function PlayersScreen({ game, onChange, onDone }: Props) {
  const [editingId, setEditingId] = useState<PlayerId | null>(null)
  const room = checkRoomForPlayer(game.players)

  return (
    <main className="screen">
      <h1>Players</h1>
      <p className="muted">Drag ☰ or use ▲ ▼ to change seats. Past hands don’t change.</p>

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
        below={(p) =>
          editingId === p.id && (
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
          )
        }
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
    </main>
  )
}
