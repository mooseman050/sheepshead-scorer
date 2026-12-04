// TEMPORARY game screen (Phase 2): seat order, scores, dealer and who sits.
// The real score grid comes in Phase 4; scoring hands in Phase 3.
import { currentTotals, draftNextHand, gameStatus, type Game } from '../engine'
import { formatPoints } from '../format'

interface Props {
  game: Game
  onPlayers: () => void
  onHome: () => void
}

export function GameScreen({ game, onPlayers, onHome }: Props) {
  const status = gameStatus(game)
  const next = draftNextHand(game)
  const totals = currentTotals(game)
  const dealer = game.players.find((p) => p.id === status.dealerId)

  return (
    <main className="screen">
      <div className="status-bar">
        Hand {status.handNumber} · Dealer: {dealer?.name}
        {status.multiplier > 1 && <span className="badge">x{status.multiplier}</span>}
      </div>

      <ol className="seat-list">
        {game.players.map((p, i) => {
          const sits = next.roles[p.id] === 'sitting'
          return (
            <li key={p.id} className={`seat-row${sits ? ' sitting' : ''}`}>
              <div className="seat-main">
                <span className="seat-number">{i + 1}</span>
                <span className="nick">{p.nickname}</span>
                <span className="seat-name">
                  {p.name}
                  {p.id === status.dealerId && <span className="dealer-badge">D</span>}
                  <small className="plays">{sits ? 'Sits out' : 'Plays'}</small>
                </span>
                <span className="score">{formatPoints(totals[p.id])}</span>
              </div>
            </li>
          )
        })}
      </ol>

      <p className="muted center">Scoring hands comes in Phase 3.</p>

      <footer className="bottom-bar">
        <button type="button" className="button" onClick={onHome}>
          Home
        </button>
        <button type="button" className="button primary grow" onClick={onPlayers}>
          Players
        </button>
      </footer>
    </main>
  )
}
