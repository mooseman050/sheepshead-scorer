// Past Games (SPEC 5.7): finished games, newest first. Tap one to see its
// score grid, read-only.
import { useEffect, useState } from 'react'
import { gameSummary, withProfiles, type Game, type Player, type Profile } from '../engine'
import { formatDate, formatPoints } from '../format'
import type { PastGame } from '../group/types'
import { formatMoney } from '../engine'

interface Props {
  /** Loads the group's past games. */
  load: () => Promise<PastGame[]>
  roster: Profile[]
  onOpen: (past: PastGame) => void
  onDone: () => void
  /** Changes when a game was deleted, to load the list again. */
  version?: number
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
      {summary.winners.length > 0 && <span className="past-result up">Biggest winner: {result(summary.winners, summary.winnerPoints)}</span>}
      {summary.losers.length > 0 && <span className="past-result down">Biggest loser: {result(summary.losers, summary.loserPoints)}</span>}
    </>
  )
}

export function PastGamesScreen({ load, roster, onOpen, onDone, version = 0 }: Props) {
  const [past, setPast] = useState<PastGame[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  /** Still waiting after a moment: say "No games yet" rather than hang on "Loading…". */
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), SLOW_MS)
    return () => window.clearTimeout(t)
  }, [])

  useEffect(() => {
    let live = true
    load().then(
      (list) => live && setPast(newestFirst(list)),
      () => live && setProblem('Couldn’t load past games. Check the connection and try again.'),
    )
    return () => {
      live = false
    }
  }, [load, version])

  return (
    <main className="screen">
      <h1>Past Games</h1>
      {problem && <p className="problem">{problem}</p>}
      {!past && !problem && !slow && <p className="muted center">Loading…</p>}
      {((past && past.length === 0) || (!past && !problem && slow)) && (
        <p className="muted center">
          No games yet. Games show here after End game.
          {!past && <small className="block">Still checking with the group…</small>}
        </p>
      )}
      {past && past.length > 0 && (
        <ul className="past-list">
          {past.map((p) => (
            <li key={p.id}>
              <button type="button" className="past-item" onClick={() => onOpen(p)}>
                <PastGameLine past={p} roster={roster} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <footer className="bottom-bar">
        <button type="button" className="button primary grow" onClick={onDone}>
          Done
        </button>
      </footer>
    </main>
  )
}
