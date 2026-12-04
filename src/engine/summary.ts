// Summaries of a finished game: final totals (End game, SPEC 5.1) and the
// line shown for each game in Past Games (SPEC 5.7).
import { entryChanges, currentTotals } from './totals'
import type { Game, Player, PlayerId } from './types'

export interface FinalLine {
  player: Player
  /** Final total in points (payments included: what's still owed or due). */
  points: number
}

/** Every player's final total, highest first (seat order for ties). */
export function finalTotals(game: Game): FinalLine[] {
  const totals = currentTotals(game)
  return game.players
    .map((player, seat) => ({ player, points: totals[player.id] ?? 0, seat }))
    .sort((a, b) => b.points - a.points || a.seat - b.seat)
    .map(({ player, points }) => ({ player, points }))
}

/** Points won or lost at the table: hands only, payments left out. */
export function handWinnings(game: Game): Record<PlayerId, number> {
  const totals: Record<PlayerId, number> = Object.fromEntries(game.players.map((p) => [p.id, 0]))
  for (const entry of game.entries) {
    if (entry.kind !== 'hand') continue
    for (const [id, change] of Object.entries(entryChanges(entry))) totals[id] = (totals[id] ?? 0) + change
  }
  return totals
}

export interface GameSummary {
  /** Number of hands scored. */
  hands: number
  /** The biggest winner(s), by hands only (payments don't count), or empty if nobody won anything. */
  winners: Player[]
  winnerPoints: number
  /** The biggest loser(s), by hands only, or empty if nobody lost anything. */
  losers: Player[]
  loserPoints: number
}

/**
 * One past game in a line (SPEC 5.7): how many hands, and the biggest winner
 * and loser. Winning and losing count hands only, so settling up with
 * payments during the night doesn't hide who won. Ties list everyone tied.
 */
export function gameSummary(game: Game): GameSummary {
  const winnings = handWinnings(game)
  const hands = game.entries.filter((e) => e.kind === 'hand').length
  const points = game.players.map((p) => winnings[p.id] ?? 0)
  const best = Math.max(0, ...points)
  const worst = Math.min(0, ...points)
  return {
    hands,
    winners: best > 0 ? game.players.filter((p) => winnings[p.id] === best) : [],
    winnerPoints: best,
    losers: worst < 0 ? game.players.filter((p) => winnings[p.id] === worst) : [],
    loserPoints: worst,
  }
}
