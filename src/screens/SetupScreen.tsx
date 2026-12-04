// New game setup (SPEC 5.2).
import { useState } from 'react'
import { PlayerForm } from '../components/PlayerForm'
import { SeatList } from '../components/SeatList'
import {
  addPlayerToList,
  checkNewGame,
  checkNewPlayer,
  checkRoomForPlayer,
  MAX_PLAYERS,
  MIN_PLAYERS,
  moveSeat,
  playersForNewGame,
  removePlayerFromList,
  type Player,
} from '../engine'

interface Props {
  /** Players from the last game, if there was one. */
  lastPlayers: Player[] | null
  onStart: (players: Player[]) => void
  onCancel: () => void
}

export function SetupScreen({ lastPlayers, onStart, onCancel }: Props) {
  const [players, setPlayers] = useState<Player[]>([])
  const [askLast, setAskLast] = useState(!!lastPlayers && lastPlayers.length > 0)
  const room = checkRoomForPlayer(players)
  const ready = checkNewGame(players)

  if (askLast && lastPlayers) {
    return (
      <main className="screen">
        <h1>New Game</h1>
        <div className="card">
          <h2>Use players from the last game?</h2>
          <p className="chips">
            {lastPlayers.map((p) => (
              <span key={p.id} className="nick">
                {p.nickname}
              </span>
            ))}
          </p>
          <p className="muted">{lastPlayers.map((p) => p.name).join(', ')}</p>
          <div className="form-buttons">
            <button type="button" className="button" onClick={() => setAskLast(false)}>
              No
            </button>
            <button
              type="button"
              className="button primary"
              onClick={() => {
                setPlayers(playersForNewGame(lastPlayers))
                setAskLast(false)
              }}
            >
              Yes
            </button>
          </div>
        </div>
        <button type="button" className="button link" onClick={onCancel}>
          Back
        </button>
      </main>
    )
  }

  return (
    <main className="screen">
      <h1>New Game</h1>
      <p className="muted">
        Seat order, left to right as you sit. Seat 1 deals first. {MIN_PLAYERS}–{MAX_PLAYERS} players.
      </p>

      {players.length > 0 && (
        <SeatList
          players={players}
          onMove={(from, to) => setPlayers((list) => moveSeat(list, from, to))}
          actions={(p) => (
            <button
              type="button"
              className="icon-button remove"
              aria-label={`Remove ${p.name}`}
              onClick={() => setPlayers((list) => removePlayerFromList(list, p.id))}
            >
              ✕
            </button>
          )}
        />
      )}

      <section className="card">
        <h2>Add a player</h2>
        {room.ok ? (
          <PlayerForm
            submitLabel="Add"
            clearAfterSubmit
            check={(name, nick) => checkNewPlayer(name, nick, players)}
            onSubmit={(name, nick) => setPlayers((list) => addPlayerToList(list, name, nick))}
          />
        ) : (
          <p className="muted">{room.reason}</p>
        )}
      </section>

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
