// Start screen (SPEC 5.1).
import { useState } from 'react'
import { BackupSection } from '../components/BackupSection'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { GroupBadge } from '../components/GroupBadge'
import { SyncLine } from '../components/SyncLine'
import { gameStatus, type Game } from '../engine'
import { formatDate } from '../format'
import type { Scorer } from '../group/scorer'
import type { ImportPlan, SyncStatus } from '../group/types'
import type { AllData, Membership } from '../storage'

interface Props {
  group: Membership
  /** False until the group's data has arrived (the first time on a phone). */
  loaded: boolean
  /** Shown anyway while the group's data is still on its way: say so. */
  checking?: boolean
  sync: SyncStatus
  game: Game | null
  /** Who is scoring the game in progress (null = nobody). */
  scorer?: Scorer | null
  /** True if this phone is the scorer. Only the scorer can start a new game or discard while one is in progress. */
  scoring?: boolean
  onContinue: () => void
  onNewGame: () => void
  onDiscard: () => void
  /** End game (scorer only, after a confirmation): final totals, then it moves to Past Games. */
  onEndGame?: () => void
  onPastGames?: () => void
  /** "Who owes what" across past games (SPEC 5.15). */
  onWhoOwes?: () => void
  /** Lifetime stats (SPEC 5.16). */
  onStats?: () => void
  onRoster?: () => void
  /** Settings (the bump celebration). */
  onSettings?: () => void
  onGroupSettings: () => void
  loadData: () => Promise<AllData>
  planImport: (data: AllData) => Promise<ImportPlan>
  applyImport: (plan: ImportPlan) => void
}

export function StartScreen(props: Props) {
  const { group, loaded, sync, game, onContinue, onNewGame, onDiscard, onGroupSettings } = props
  const { onEndGame = () => {}, onPastGames = () => {}, onWhoOwes = () => {}, onRoster = () => {}, onSettings = () => {}, onStats = () => {} } = props
  const scorer = props.scorer ?? null
  const scoring = props.scoring ?? false
  const viewing = !!game && !scoring
  const scorerLine = !game
    ? null
    : scoring
      ? `You’re scoring${scorer ? ` (as ${scorer.name})` : ''}`
      : `Viewing · ${scorer ? `${scorer.name} is scoring` : 'nobody is scoring'}`
  const [confirming, setConfirming] = useState<'new' | 'discard' | 'end' | null>(null)
  const about = game && `${formatDate(game.date)} · ${game.players.length} players · Hand ${gameStatus(game).handNumber}`

  return (
    <main className="screen start-screen">
      <header className="start-title">
        <h1>Sheepshead Scorer</h1>
        <button type="button" className="group-button" onClick={onGroupSettings}>
          <GroupBadge name={group.name} practice={group.practice} />
          <span className="group-button-hint">Group ⚙</span>
        </button>
        <SyncLine sync={sync} />
      </header>

      {!loaded ? (
        <p className="muted center">Loading the group’s games…</p>
      ) : (
        <div className="stack">
          {props.checking && <p className="muted center small-print">Still checking with the group for a game in progress…</p>}
          {game && (
            <button type="button" className="button primary big" onClick={onContinue}>
              Continue Game
              <small>{about}</small>
              <small className="scorer-line">{scorerLine}</small>
            </button>
          )}
          <button
            type="button"
            className={`button big${game ? '' : ' primary'}`}
            disabled={viewing}
            onClick={() => (game ? setConfirming('new') : onNewGame())}
          >
            New Game
            {viewing && <small>Only the scorer can start a new game. Open the game and tap Take over scoring.</small>}
          </button>
          {game && scoring && (
            <button type="button" className="button big" onClick={() => setConfirming('end')}>
              End game
              <small>Final totals, then it moves to Past Games</small>
            </button>
          )}
          <div className="start-row">
            <button type="button" className="button big" onClick={onPastGames}>
              Past Games
            </button>
            <button type="button" className="button big" onClick={onWhoOwes}>
              Who owes what
            </button>
          </div>
          <div className="start-row">
            <button type="button" className="button big" onClick={onStats}>
              Stats
            </button>
            <button type="button" className="button big" onClick={onRoster}>
              Roster
            </button>
          </div>
          <button type="button" className="button big" onClick={onSettings}>
            Settings
            <small>Bump celebration: phrases, clips, volume</small>
          </button>
          {game && scoring && (
            <button type="button" className="button link discard-button" onClick={() => setConfirming('discard')}>
              Discard game
            </button>
          )}
        </div>
      )}

      {loaded && (
        <BackupSection
          group={group}
          loadData={props.loadData}
          planImport={props.planImport}
          applyImport={props.applyImport}
        />
      )}

      {confirming === 'new' && (
        <ConfirmDialog
          title="Start a new game?"
          message="A game is in progress. Starting a new game ends it for every phone in the group (it’s kept for Past Games). To see final totals first, tap End game instead."
          confirmLabel="Start new game"
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            setConfirming(null)
            onNewGame()
          }}
        />
      )}
      {confirming === 'end' && (
        <ConfirmDialog
          title="End this game?"
          message={`The game (${about}) ends for every phone in the group and moves to Past Games. You’ll see the final totals next.`}
          confirmLabel="End game"
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            setConfirming(null)
            onEndGame()
          }}
        />
      )}
      {confirming === 'discard' && (
        <ConfirmDialog
          title="Discard this game?"
          message={`The game (${about}) is thrown away for every phone in the group. It is not saved to Past Games, and this can’t be undone.`}
          confirmLabel="Discard game"
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            setConfirming(null)
            onDiscard()
          }}
        />
      )}
    </main>
  )
}
