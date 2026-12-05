// Past Games (SPEC 5.7): finished games, newest first. Tap one to see its
// score grid (locked, except that payments can be recorded). Two tabs:
// the games, and "Who owes what" across them (SPEC 5.15). Deleted games
// sit in the Trash for 30 days. A third tab shows lifetime stats (SPEC 5.16).
import { useEffect, useState } from 'react'
import {
  balanceLine,
  gameBalanceText,
  gameSummary,
  settledLabel,
  whoOwesWhat,
  withProfiles,
  type Game,
  type GameBalance,
  type Player,
  type PlayerBalance,
  type Profile,
} from '../engine'
import { formatDate, formatPoints } from '../format'
import type { PastGame } from '../group/types'
import { formatMoney, type LifetimeStats } from '../engine'
import { StatsView, type StatsFilter } from './StatsScreen'

export type PastTab = 'games' | 'owes' | 'stats'

interface Props {
  /** The group's past games, Trash included, or null while loading. */
  past: PastGame[] | null
  roster: Profile[]
  tab: PastTab
  onTab: (tab: PastTab) => void
  onOpen: (past: PastGame) => void
  /** "Who owes what": a player's game was tapped: open its payment form, filled in. */
  onSettle: (past: PastGame, balance: GameBalance) => void
  onTrash: () => void
  onDone: () => void
  /** Lifetime stats (SPEC 5.16), or null while loading. */
  stats?: LifetimeStats | null
  statsFilter?: StatsFilter
  onStatsFilter?: (filter: StatsFilter) => void
  /** A player was tapped on the Stats tab: open their page. */
  onPlayer?: (profileId: string) => void
}

/** Past games that aren't in the Trash. */
export function livePast(past: PastGame[]): PastGame[] {
  return past.filter((p) => p.deletedAt == null)
}

/** How long "Loading…" shows before it says "No games yet" (and keeps checking). */
const SLOW_MS = 2_000

/** Newest first: by date, then when it was saved. */
export function newestFirst(past: PastGame[]): PastGame[] {
  return [...past].sort((a, b) => b.game.date.localeCompare(a.game.date) || (b.savedAt ?? 0) - (a.savedAt ?? 0))
}

/** Labels shown with a past game (SPEC 5.7). */
export function pastLabels(past: PastGame): string[] {
  const labels: string[] = []
  if (past.game.startedOffline) labels.push('Started offline')
  if (past.source === 'auto-ended') labels.push('Ended automatically')
  if (past.source === 'imported') labels.push('Imported')
  return labels
}

const names = (players: Player[]) => players.map((p) => p.name).join(' & ')

/** "Nacho +13 ($3.25)". */
function result(players: Player[], points: number) {
  return `${names(players)} ${points > 0 ? '+' : ''}${formatPoints(points)} (${points > 0 ? '+' : ''}${formatMoney(points)})`
}

export function PastGameLine({ past, roster }: { past: PastGame; roster: Profile[] }) {
  const game: Game = withProfiles(past.game, roster)
  const summary = gameSummary(game)
  const labels = pastLabels(past)
  return (
    <>
      <span className="past-title">
        {formatDate(game.date)} · {summary.hands} hand{summary.hands === 1 ? '' : 's'}
        {labels.map((label) => (
          <span key={label} className="past-label">
            {label}
          </span>
        ))}
      </span>
      <span className="past-players">{game.players.map((p) => p.nickname).join(' · ')}</span>
      <span className={`past-settled ${settledLabel(game) === 'Settled' ? 'settled' : 'owed'}`}>{settledLabel(game)}</span>
      {summary.winners.length > 0 && <span className="past-result up">Biggest winner: {result(summary.winners, summary.winnerPoints)}</span>}
      {summary.losers.length > 0 && <span className="past-result down">Biggest loser: {result(summary.losers, summary.loserPoints)}</span>}
    </>
  )
}

export function PastGamesScreen(props: Props) {
  const { past, roster, tab, onTab, onOpen, onSettle, onTrash, onDone } = props
  const { stats = null, statsFilter = 'all', onStatsFilter = () => {}, onPlayer = () => {} } = props
  /** Still waiting after a moment: say "No games yet" rather than hang on "Loading…". */
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), SLOW_MS)
    return () => window.clearTimeout(t)
  }, [])

  const games = past ? newestFirst(livePast(past)) : null
  const trashed = past ? past.length - livePast(past).length : 0

  return (
    <main className="screen">
      <h1>Past Games</h1>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'games'} className={`tab${tab === 'games' ? ' on' : ''}`} onClick={() => onTab('games')}>
          Games
        </button>
        <button type="button" role="tab" aria-selected={tab === 'owes'} className={`tab${tab === 'owes' ? ' on' : ''}`} onClick={() => onTab('owes')}>
          Who owes what
        </button>
        <button type="button" role="tab" aria-selected={tab === 'stats'} className={`tab${tab === 'stats' ? ' on' : ''}`} onClick={() => onTab('stats')}>
          Stats
        </button>
      </div>
      {tab === 'stats' && <StatsView stats={stats} filter={statsFilter} onFilter={onStatsFilter} onPlayer={onPlayer} />}
      {tab !== 'stats' && !games && !slow && <p className="muted center">Loading…</p>}
      {tab !== 'stats' && ((games && games.length === 0) || (!games && slow)) && (
        <p className="muted center">
          No games yet. Games show here after End game.
          {!games && <small className="block">Still checking with the group…</small>}
        </p>
      )}
      {games && games.length > 0 && tab === 'games' && (
        <ul className="past-list">
          {games.map((p) => (
            <li key={p.id}>
              <button type="button" className="past-item" onClick={() => onOpen(p)}>
                <PastGameLine past={p} roster={roster} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {games && games.length > 0 && tab === 'owes' && (
        <WhoOwesWhatList games={games} roster={roster} onSettle={onSettle} />
      )}
      {tab === 'games' && trashed > 0 && (
        <button type="button" className="button trash-link" onClick={onTrash}>
          Trash ({trashed})
        </button>
      )}
      <footer className="bottom-bar">
        <button type="button" className="button primary grow" onClick={onDone}>
          Done
        </button>
      </footer>
    </main>
  )
}

/**
 * "Who owes what" (SPEC 5.15): each player's unpaid balances across past
 * games, with the breakdown. Tap a game to record a payment on it.
 */
export function WhoOwesWhatList({
  games,
  roster,
  onSettle,
}: {
  games: PastGame[]
  roster: Profile[]
  onSettle: (past: PastGame, balance: GameBalance) => void
}) {
  const result = whoOwesWhat(games.map((p) => ({ pastId: p.id, game: withProfiles(p.game, roster) })))
  const byId = new Map(games.map((p) => [p.id, p]))
  if (result.owes.length === 0 && result.owed.length === 0) {
    return <p className="muted center">Everyone is settled up. 🎉</p>
  }
  const section = (title: string, list: PlayerBalance[]) =>
    list.length > 0 && (
      <section className="owes-section" aria-label={title}>
        <h2>{title}</h2>
        <ul className="owes-list">
          {list.map((p) => (
            <li key={p.key} className="card owes-player">
              <p className="owes-line">{balanceLine(p)}</p>
              <div className="owes-games">
                {p.games.map((g) => {
                  const past = byId.get(g.pastId)
                  return (
                    <button
                      key={g.pastId}
                      type="button"
                      className={`button owes-game ${g.cents < 0 ? 'down' : 'up'}`}
                      onClick={() => past && onSettle(past, g)}
                      aria-label={`${p.player.name}: ${gameBalanceText(g, 0)}. Tap to record a payment.`}
                    >
                      {gameBalanceText(g, p.cents)} →
                    </button>
                  )
                })}
              </div>
            </li>
          ))}
        </ul>
      </section>
    )
  return (
    <>
      <p className="muted small-print">Unpaid balances from past games. Tap a game to record a payment.</p>
      {section('Owes', result.owes)}
      {section('Is owed', result.owed)}
      {section('Even overall', result.even)}
    </>
  )
}
