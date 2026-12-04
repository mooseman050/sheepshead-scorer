// Start screen (SPEC 5.1).
import { useState } from 'react'
import { BackupSection } from '../components/BackupSection'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { gameStatus, type Game } from '../engine'
import { formatDate } from '../format'

interface Props {
  game: Game | null
  onContinue: () => void
  onNewGame: () => void
  /** A backup was imported: reload the saved data. */
  onRestored: () => void
}

export function StartScreen({ game, onContinue, onNewGame, onRestored }: Props) {
  const [confirming, setConfirming] = useState(false)

  return (
    <main className="screen start-screen">
      <header className="start-title">
        <h1>Sheepshead Scorer</h1>
      </header>

      <div className="stack">
        {game && (
          <button type="button" className="button primary big" onClick={onContinue}>
            Continue Game
            <small>
              {formatDate(game.date)} · {game.players.length} players · Hand {gameStatus(game).handNumber}
            </small>
          </button>
        )}
        <button
          type="button"
          className={`button big${game ? '' : ' primary'}`}
          onClick={() => (game ? setConfirming(true) : onNewGame())}
        >
          New Game
        </button>
        <button type="button" className="button big" disabled>
          Past Games
          <small>Coming soon</small>
        </button>
      </div>

      <BackupSection onRestored={onRestored} />

      {confirming && (
        <ConfirmDialog
          title="Start a new game?"
          message="A game is in progress. Starting a new game ends it."
          confirmLabel="Start new game"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false)
            onNewGame()
          }}
        />
      )}
    </main>
  )
}
