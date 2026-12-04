// Final totals after End game (SPEC 5.1): every player's total in points and dollars.
import { finalTotals, formatMoney, type Game } from '../engine'
import { formatDate, formatPoints } from '../format'

interface Props {
  game: Game
  onDone: () => void
}

export function FinalScreen({ game, onDone }: Props) {
  const lines = finalTotals(game)
  const hands = game.entries.filter((e) => e.kind === 'hand').length
  return (
    <main className="screen">
      <h1>Final totals</h1>
      <p className="muted">
        {formatDate(game.date)} · {hands} hand{hands === 1 ? '' : 's'}. The game is in Past Games.
      </p>
      <table className="final-table">
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Points</th>
            <th scope="col">$</th>
          </tr>
        </thead>
        <tbody>
          {lines.map(({ player, points }) => (
            <tr key={player.id} className={points > 0 ? 'up' : points < 0 ? 'down' : ''}>
              <th scope="row">
                <span className="nick small">{player.nickname}</span> {player.name}
              </th>
              <td>{formatPoints(points)}</td>
              <td>{formatMoney(points)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small-print">Positive = collects, negative = pays. Payments already made are included.</p>
      <footer className="bottom-bar">
        <button type="button" className="button primary grow" onClick={onDone}>
          Done
        </button>
      </footer>
    </main>
  )
}
