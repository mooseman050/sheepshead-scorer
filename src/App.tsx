// The app's screens for a phone that's in a group: which screen is showing.
// The game itself is the group's (it comes in as `state` and changes go out
// through `actions`), so every phone in the group sees the same game.
import { useEffect, useState } from 'react'
import './App.css'
import {
  currentTotals,
  draftNextHand,
  editHand,
  editPayment,
  handForEdit,
  recordHand,
  recordPayment,
  removePayment,
  startNewGame,
  type Game,
  type HandEntry,
  type PaymentEntry,
  type Player,
} from './engine'
import { todayISO, type ScoreUnit } from './format'
import type { GroupState, ImportPlan, SyncStatus } from './group/types'
import { GameScreen } from './screens/GameScreen'
import { GroupSettingsScreen } from './screens/GroupSettingsScreen'
import { HandScreen } from './screens/HandScreen'
import { PaymentScreen } from './screens/PaymentScreen'
import { PlayersScreen } from './screens/PlayersScreen'
import { SetupScreen } from './screens/SetupScreen'
import { StartScreen } from './screens/StartScreen'
import type { AllData, Membership } from './storage'

type Screen = 'start' | 'setup' | 'game' | 'players' | 'hand' | 'payment' | 'group'

/** Screens that only open from a button or a row, never from Back/Forward. */
const FORMS: Screen[] = ['hand', 'payment']

/** Changes to the group's data. They show on this phone at once and reach other phones within a second or two. */
export interface GroupActions {
  saveGame: (game: Game) => void
  /** Starts a new game; the one in progress is kept for Past Games if anything was recorded. */
  startGame: (fresh: Game) => void
  /** Throws the game in progress away without saving it. */
  discardGame: () => void
  rename: (name: string) => void
  loadData: () => Promise<AllData>
  planImport: (data: AllData) => Promise<ImportPlan>
  applyImport: (plan: ImportPlan) => void
}

interface Props {
  group: Membership
  /** The group's game and last players, or null while they're still loading. */
  state: GroupState | null
  sync: SyncStatus
  actions: GroupActions
  onLeaveGroup: () => void
}

function App({ group, state, sync, actions, onLeaveGroup }: Props) {
  const game = state?.game ?? null
  const [screen, setScreen] = useState<Screen>('start')
  /** The entry being edited on the hand screen, or null when scoring a new hand. */
  const [editIndex, setEditIndex] = useState<number | null>(null)
  /** The row the score view should scroll to (the hand just edited), or null for the bottom. */
  const [focusIndex, setFocusIndex] = useState<number | null>(null)
  /** The payment being edited on the payment form, or null for a new payment. */
  const [paymentIndex, setPaymentIndex] = useState<number | null>(null)
  /** The score view shows points or dollars (SPEC 3.8). */
  const [unit, setUnit] = useState<ScoreUnit>('points')

  // The phone's Back button/gesture goes to the previous screen instead of leaving the app.
  useEffect(() => {
    history.replaceState({ screen: 'start' }, '')
    const onBack = (e: PopStateEvent) => {
      let next = (e.state?.screen as Screen | undefined) ?? 'start'
      // The phone's "forward" swipe must never reopen a form that was closed
      // (the payment form or a hand): go to the score view instead.
      if (FORMS.includes(next)) {
        next = 'game'
        history.replaceState({ screen: next }, '')
      }
      setScreen(next)
      window.scrollTo(0, 0)
    }
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])

  /** Opens a screen. `replace` = don't let Back return to the current screen. */
  function go(next: Screen, replace = false) {
    if (replace) history.replaceState({ screen: next }, '')
    else history.pushState({ screen: next }, '')
    setScreen(next)
    window.scrollTo(0, 0)
  }

  function changeGame(next: Game) {
    actions.saveGame(next)
  }

  function startGame(players: Player[]) {
    actions.startGame(startNewGame(players, todayISO()))
    go('game', true)
  }

  /** Saves a newly scored (or edited) hand and goes back to the score view. */
  function scoreHand(hand: HandEntry) {
    if (!game) return
    if (editIndex === null) {
      changeGame(recordHand(game, hand))
      setFocusIndex(null)
    } else {
      changeGame(editHand(game, editIndex, hand))
      setFocusIndex(editIndex)
    }
    setScreen('game')
    history.back() // so the phone's Back button doesn't reopen the hand
  }

  function openPayment(index: number | null) {
    setPaymentIndex(index)
    setFocusIndex(index)
    go('payment')
  }

  /** Saves a new or edited payment, or removes one (`null`), and goes back to the score view. */
  function savePayment(payment: PaymentEntry | null) {
    if (!game) return
    if (paymentIndex === null) {
      if (payment) changeGame(recordPayment(game, payment.fromId, payment.toId, payment.amountCents))
      setFocusIndex(null)
    } else if (payment) {
      changeGame(editPayment(game, paymentIndex, payment))
      setFocusIndex(paymentIndex)
    } else {
      changeGame(removePayment(game, paymentIndex))
      setFocusIndex(null)
    }
    setScreen('game')
    history.back()
  }

  function openNewHand() {
    setEditIndex(null)
    setFocusIndex(null)
    go('hand')
  }

  function openEditHand(index: number) {
    setEditIndex(index)
    setFocusIndex(index)
    go('hand')
  }

  if (screen === 'setup') {
    return <SetupScreen lastPlayers={state?.lastPlayers ?? null} onStart={startGame} onCancel={() => history.back()} />
  }
  if (screen === 'group') {
    return (
      <GroupSettingsScreen
        group={group}
        sync={sync}
        onRename={actions.rename}
        onLeaveGroup={onLeaveGroup}
        onDone={() => history.back()}
      />
    )
  }
  if (game && screen === 'game') {
    return (
      <GameScreen
        game={game}
        focusIndex={focusIndex}
        onChange={changeGame}
        unit={unit}
        onToggleUnit={() => setUnit((u) => (u === 'points' ? 'money' : 'points'))}
        onScoreHand={openNewHand}
        onEditHand={openEditHand}
        onPayment={openPayment}
        onPlayers={() => go('players')}
        onHome={() => go('start')}
      />
    )
  }
  if (game && screen === 'hand' && editIndex !== null && game.entries[editIndex]?.kind === 'hand') {
    const { hand, players, scoresBefore } = handForEdit(game, editIndex)
    return (
      <HandScreen
        key={`edit-${editIndex}`}
        players={players}
        initialHand={hand}
        editing
        scoresBefore={scoresBefore}
        onScore={scoreHand}
        onCancel={() => history.back()}
      />
    )
  }
  if (game && screen === 'hand') {
    return (
      <HandScreen
        key="new"
        players={game.players}
        initialHand={draftNextHand(game)}
        scoresBefore={currentTotals(game)}
        onScore={scoreHand}
        onCancel={() => history.back()}
      />
    )
  }
  if (game && screen === 'payment') {
    const editing = paymentIndex !== null && game.entries[paymentIndex]?.kind === 'payment'
    return (
      <PaymentScreen
        key={paymentIndex ?? 'new'}
        game={game}
        editIndex={editing ? paymentIndex : null}
        onSave={savePayment}
        onRemove={editing ? () => savePayment(null) : undefined}
        onCancel={() => history.back()}
      />
    )
  }
  if (game && screen === 'players') {
    return <PlayersScreen game={game} onChange={changeGame} onDone={() => history.back()} />
  }
  return (
    <StartScreen
      group={group}
      loaded={state !== null}
      sync={sync}
      game={game}
      onContinue={() => {
        setFocusIndex(null)
        go('game')
      }}
      onNewGame={() => go('setup')}
      onDiscard={actions.discardGame}
      onGroupSettings={() => go('group')}
      loadData={actions.loadData}
      planImport={actions.planImport}
      applyImport={actions.applyImport}
    />
  )
}

export default App
