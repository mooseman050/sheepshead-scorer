// The app's screens for a phone that's in a group: which screen is showing.
// The game itself is the group's (it comes in as `state` and changes go out
// through `actions`), so every phone in the group sees the same game.
// Only the scorer's phone can change it; every other phone is view-only (SPEC 5.14).
import { useEffect, useRef, useState } from 'react'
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
import { LostChangesDialog, NoticeDialog, ScorerNameDialog } from './components/ScorerDialogs'
import { ConfirmDialog } from './components/ConfirmDialog'
import { todayISO, type ScoreUnit } from './format'
import {
  isMe,
  NEED_CONNECTION,
  offlineConfirmMessage,
  offlineWarning,
  scorerLastSeen,
  scorerLooksOffline,
  takenOverMessage,
  takeOverMessage,
  type Interrupted,
} from './group/scorer'
import type { TakeOverResult } from './group/session'
import type { GroupState, ImportPlan, Presence, SyncStatus } from './group/types'
import type { LostChanges } from './group/unsaved'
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
  /** Saves a change to the game in progress (only on the scorer's phone). */
  saveGame: (game: Game) => void
  /** Starts a new game, with this phone as its scorer; the one in progress is kept for Past Games if anything was recorded. */
  startGame: (fresh: Game) => void
  /**
   * This phone becomes the scorer, once the database confirms it (needs a
   * connection); the old scorer's phone switches to view-only.
   */
  takeOver: () => Promise<TakeOverResult>
  /** Saves the name of whoever scores on this phone. */
  setScorerName: (name: string) => void
  /** The list of changes that couldn't be saved was read. */
  dismissLost: () => void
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
  /** This phone's ID (null until signed in). */
  myId?: string | null
  /** The name of whoever scores on this phone, or null if never asked. */
  scorerName?: string | null
  /** Changes refused because someone else took over scoring, or null. */
  lost?: LostChanges | null
  /** When the scorer's phone was last seen online. */
  presence?: Presence | null
}

/** How often the "is the scorer online?" check is refreshed on screen. */
const CLOCK_MS = 15_000

/** Screens that change the game: only the scorer's phone can open them. */
const SCORER_ONLY: Screen[] = ['hand', 'payment', 'players']

function App(props: Props) {
  const { group, state, sync, actions, onLeaveGroup } = props
  const { myId = null, scorerName = null, lost = null, presence = null } = props
  const game = state?.game ?? null
  const scorer = state?.scorer ?? null
  /** True on the scorer's phone: only it can change the game (SPEC 5.14). */
  const scoring = !!game && isMe(scorer, myId)
  /** This phone's clock, refreshed every few seconds (to tell when the scorer's phone goes quiet). */
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), CLOCK_MS)
    return () => window.clearInterval(t)
  }, [])
  /** Live connection to the database (taking over needs one). */
  const online = sync === 'synced'
  const scorerOffline = !!scorer && scorerLooksOffline(scorer, presence, now)
  const [screen, setScreen] = useState<Screen>('start')
  /** The entry being edited on the hand screen, or null when scoring a new hand. */
  const [editIndex, setEditIndex] = useState<number | null>(null)
  /** The row the score view should scroll to (the hand just edited), or null for the bottom. */
  const [focusIndex, setFocusIndex] = useState<number | null>(null)
  /** The payment being edited on the payment form, or null for a new payment. */
  const [paymentIndex, setPaymentIndex] = useState<number | null>(null)
  /** The score view shows points or dollars (SPEC 3.8). */
  const [unit, setUnit] = useState<ScoreUnit>('points')
  /** Waiting for "Who's scoring on this phone?": what to do once the name is saved. */
  const [nameFor, setNameFor] = useState<{ then: () => void } | null>(null)
  /**
   * Taking over: 'confirm' (scorer online, or nobody scoring), or for a scorer
   * whose phone looks offline, 'warn' then 'confirm-offline' (SPEC 5.14).
   */
  const [takeOverStep, setTakeOverStep] = useState<'confirm' | 'warn' | 'confirm-offline' | null>(null)
  const [takingOver, setTakingOver] = useState(false)
  /** A short message, e.g. "Nacho took over scoring." */
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null)

  // Someone else took over scoring: this phone switches to view-only right
  // away, says so, and leaves any form that was half filled in (SPEC 5.14).
  const wasScoring = useRef(scoring)
  useEffect(() => {
    if (wasScoring.current && !scoring && game && scorer && !isMe(scorer, myId)) {
      const interrupted: Interrupted =
        screen === 'hand'
          ? editIndex === null
            ? 'hand'
            : 'edit'
          : screen === 'payment' || screen === 'players'
            ? screen
            : null
      setNotice({ title: 'View-only', message: takenOverMessage(scorer, interrupted) })
      setTakeOverStep(null)
      if (SCORER_ONLY.includes(screen)) {
        history.replaceState({ screen: 'game' }, '')
        setScreen('game')
      }
    }
    wasScoring.current = scoring
  }, [scoring, game, scorer, myId, screen, editIndex])

  /** "Take over scoring" was tapped: needs a connection; warns first if the scorer's phone looks offline. */
  function startTakeOver() {
    if (!online) setNotice({ title: 'No connection', message: NEED_CONNECTION })
    else setTakeOverStep(scorerOffline ? 'warn' : 'confirm')
  }

  /** Asks the database to make this phone the scorer; only then does it become the scorer. */
  function takeOver() {
    setTakeOverStep(null)
    withScorerName(() => {
      setTakingOver(true)
      void actions.takeOver().then((result) => {
        setTakingOver(false)
        if (result === 'offline') setNotice({ title: 'No connection', message: NEED_CONNECTION })
        if (result === 'changed') {
          setNotice({
            title: 'Not taken over',
            message: 'Someone else just took over scoring. Check who’s scoring now, and try again if you need to.',
          })
        }
      })
    })
  }

  /** Runs `then` once this phone has a scorer name (asks for it the first time). */
  function withScorerName(then: () => void) {
    if (scorerName) then()
    else setNameFor({ then })
  }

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
    if (scoring) actions.saveGame(next)
  }

  function startGame(players: Player[]) {
    withScorerName(() => {
      actions.startGame(startNewGame(players, todayISO()))
      go('game', true)
    })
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

  const dialogs = (
    <>
      {takeOverStep === 'confirm' && game && (
        <ConfirmDialog
          title="Take over scoring?"
          message={takeOverMessage(scorer, Date.now())}
          confirmLabel="Take over"
          onCancel={() => setTakeOverStep(null)}
          onConfirm={takeOver}
        />
      )}
      {takeOverStep === 'warn' && game && scorer && (
        <ConfirmDialog
          title={`${scorer.name}’s phone is offline`}
          message={offlineWarning(scorer, scorerLastSeen(scorer, presence), Date.now())}
          confirmLabel="Continue"
          onCancel={() => setTakeOverStep(null)}
          onConfirm={() => setTakeOverStep('confirm-offline')}
        />
      )}
      {takeOverStep === 'confirm-offline' && game && scorer && (
        <ConfirmDialog
          title="Take over scoring?"
          message={offlineConfirmMessage(scorer)}
          confirmLabel="Take over"
          onCancel={() => setTakeOverStep(null)}
          onConfirm={takeOver}
        />
      )}
      {nameFor && (
        <ScorerNameDialog
          onCancel={() => setNameFor(null)}
          onSave={(name) => {
            actions.setScorerName(name)
            const { then } = nameFor
            setNameFor(null)
            then()
          }}
        />
      )}
      {notice && <NoticeDialog title={notice.title} message={notice.message} onOk={() => setNotice(null)} />}
      {lost && !notice && <LostChangesDialog lost={lost} onOk={actions.dismissLost} />}
    </>
  )

  return (
    <>
      {page()}
      {dialogs}
    </>
  )

  function page() {
    // A phone that isn't scoring can't open the screens that change the game.
    const shown: Screen = !scoring && SCORER_ONLY.includes(screen) ? 'game' : screen
    if (shown === 'setup') {
      return <SetupScreen lastPlayers={state?.lastPlayers ?? null} onStart={startGame} onCancel={() => history.back()} />
    }
    if (shown === 'group') {
      return (
        <GroupSettingsScreen
          group={group}
          sync={sync}
          scorerName={scorerName}
          onScorerName={actions.setScorerName}
          onRename={actions.rename}
          onLeaveGroup={onLeaveGroup}
          onDone={() => history.back()}
        />
      )
    }
    if (game && shown === 'game') {
      return (
        <GameScreen
          game={game}
          viewing={
          scoring ? null : { scorer, scorerOffline, online, busy: takingOver, onTakeOver: startTakeOver }
        }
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
    if (game && shown === 'hand' && editIndex !== null && game.entries[editIndex]?.kind === 'hand') {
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
    if (game && shown === 'hand') {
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
    if (game && shown === 'payment') {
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
    if (game && shown === 'players') {
      return <PlayersScreen game={game} onChange={changeGame} onDone={() => history.back()} />
    }
    return (
      <StartScreen
        group={group}
        loaded={state !== null}
        sync={sync}
        game={game}
        scorer={scorer}
        scoring={scoring}
        onContinue={() => {
          setFocusIndex(null)
          go('game')
        }}
        onNewGame={() => go('setup')}
        onDiscard={actions.discardGame}
        onGroupSettings={() => go('group')}
        loadData={actions.loadData}
        planImport={actions.planImport}
        applyImport={(plan) => (plan.setGame ? withScorerName(() => actions.applyImport(plan)) : actions.applyImport(plan))}
      />
    )
  }
}

export default App
