// TEMPORARY game screen (Phases 2–3): seat order, scores, who sits next, and a
// simple list of hands played. The real score grid comes in Phase 4.
import {
  canScoreNewHand,
  currentTotals,
  describeHand,
  draftNextHand,
  entryCode,
  gameStatus,
  type Game,
} from '../engine'
import { formatPoints } from '../format'

interface Props {
  game: Game
  onScoreHand: () => void
  onPlayers: () => void
  onHome: () => void
}

export function GameScreen({ game, onScoreHand, onPlayers, onHome }: Props) {
  const status = gameStatus(game)
  const next = draftNextHand(game)
  const totals = currentTotals(game)
  const dealer = game.players.find((p) => p.id === status.dealerId)
  const canScore = canScoreNewHand(game)
  const hands = game.entries.filter((e) => e.kind === 'hand')

  return (
    <main className="screen game-screen">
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

      <h2 className="section-title">Hands played</h2>
      {hands.length === 0 ? (
        <p className="muted">No hands yet.</p>
      ) : (
        <ol className="hands-played">
          {hands.map((h) => (
            <li key={h.handNumber} className="hand-item">
              <span className="hand-number">{h.handNumber}</span>
              <span className="grow">{describeHand(h, game.players)}</span>
              {entryCode(h) && <span className="code">{entryCode(h)}</span>}
            </li>
          ))}
        </ol>
      )}

      <footer className="bottom-bar game-bottom">
        {!canScore.ok && <p className="bottom-reason problem">{canScore.reason}</p>}
        <button
          type="button"
          className="button primary big"
          disabled={!canScore.ok}
          onClick={onScoreHand}
        >
          Score next hand
        </button>
        <div className="bottom-buttons">
          <button type="button" className="button grow" onClick={onHome}>
            Home
          </button>
          <button type="button" className="button grow" onClick={onPlayers}>
            Players
          </button>
        </div>
      </footer>
    </main>
  )
}
