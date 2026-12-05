// The app's screens for a phone that's in a group: which screen is showing.
// The game itself is the group's (it comes in as `state` and changes go out
// through `actions`), so every phone in the group sees the same game.
// Only the scorer's phone can change it; every other phone is view-only (SPEC 5.14).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import {
  addGuestToRoster,
  addLatePayment,
  currentTotals,
  editLatePayment,
  isLatePayment,
  removeLatePayment,
  settledLabel,
  shortDate,
  startLatePayment,
  type GameBalance,
  type PaymentStart,
  isGuest,
  draftNextHand,
  editHand,
  editPayment,
  handForEdit,
  recordHand,
  recordPayment,
  removePayment,
  startNewGame,
  withProfiles,
  type Game,
  type HandEntry,
  type PaymentEntry,
  type Player,
  type Profile,
} from './engine'
import { BumpCelebration } from './components/BumpCelebration'
import { pickCelebration, type CelebrationItem } from './celebration/items'
import { playItem, soundUnlocked, unlockSound } from './celebration/player'
import { audible, loadSoundSettings, saveSoundSettings, type SoundSettings } from './celebration/soundSettings'
import { handNames } from './celebration/trigger'
import { SettingsScreen } from './screens/SettingsScreen'
import { LostChangesDialog, NoticeDialog, ScorerPickerDialog } from './components/ScorerDialogs'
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
import type { BumpEvent, NewInviteResult, Note, TakeOverResult } from './group/session'
import type { GroupState, ImportPlan, PastGame, Presence, SyncStatus } from './group/types'
import type { LostChanges } from './group/unsaved'
import { FinalScreen } from './screens/FinalScreen'
import { GameScreen } from './screens/GameScreen'
import { GroupSettingsScreen } from './screens/GroupSettingsScreen'
import { HandScreen } from './screens/HandScreen'
import { pastLabels, PastGamesScreen, type PastTab } from './screens/PastGamesScreen'
import { TrashScreen } from './screens/TrashScreen'
import { PaymentScreen } from './screens/PaymentScreen'
import { PlayersScreen } from './screens/PlayersScreen'
import { RosterScreen } from './screens/RosterScreen'
import { SetupScreen } from './screens/SetupScreen'
import { StartScreen } from './screens/StartScreen'
import { PlayerStatsScreen, useLifetimeStats, type StatsFilter } from './screens/StatsScreen'
import type { AllData, Membership } from './storage'
import { formatDate as formatDay } from './format'

type Screen =
  | 'start'
  | 'setup'
  | 'game'
  | 'players'
  | 'hand'
  | 'payment'
  | 'group'
  | 'roster'
  | 'past'
  | 'pastGame'
  | 'pastPayment'
  | 'trash'
  | 'statsPlayer'
  | 'final'
  | 'settings'

/** Screens that only open from a button or a row, never from Back/Forward. */
const FORMS: Screen[] = ['hand', 'payment', 'pastPayment', 'final']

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
  /** "Who's scoring on this phone?": a roster profile. */
  setScorerProfile: (profileId: string) => void
  /** End game (scorer only): it moves to Past Games. Gives the final game, or null. */
  endGame: () => Game | null
  /** Adds or changes a roster profile. */
  saveProfile: (profile: Profile) => void
  /** Deletes a profile that never played. */
  deleteProfile: (profileId: string) => void
  listPastGames: () => Promise<PastGame[]>
  /** Moves a past game to the Trash, for everyone (SPEC 5.7). */
  deletePastGame: (pastId: string) => void
  /** Takes a past game out of the Trash. */
  restorePastGame?: (pastId: string) => void
  /**
   * Records, changes or removes a payment on a past game (needs a
   * connection). Gives a problem in plain English, or null when saved.
   */
  changePastGame?: (pastId: string, change: (game: Game) => Game) => Promise<string | null>
  /** The first note was read. */
  dismissNote: () => void
  /** The list of changes that couldn't be saved was read. */
  dismissLost: () => void
  /** Throws the game in progress away without saving it. */
  discardGame: () => void
  rename: (name: string) => void
  /** Adds or changes a bump celebration phrase or clip (any phone). */
  saveCelebration: (item: CelebrationItem) => void
  deleteCelebration: (itemId: string) => void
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
  /** The group's player profiles (empty while loading). */
  roster?: Profile[]
  /** The roster profile of whoever scores on this phone, or null. */
  scorerProfileId?: string | null
  /** Short messages to show, oldest first (e.g. a game was ended automatically). */
  notes?: Note[]
  /** The group's bump celebration list, or null while loading (SPEC 5.8). */
  celebrations?: CelebrationItem[] | null
  /** The last newly scored bumped hand to celebrate (every phone, SPEC 5.8), or null. */
  bump?: BumpEvent | null
  /** The group's "Bump celebration" switch (Group settings). */
  celebrationOn?: boolean
  /** Turns the bump celebration on or off for the whole group. */
  onCelebrationOn?: (on: boolean) => void
  /** The group's past games, Trash included (live), or null while loading. */
  past?: PastGame[] | null
  /** The group's current invite code (SPEC 5.13). */
  inviteCode?: string
  /** "Make a new invite link". */
  onNewInvite?: () => Promise<NewInviteResult>
}

/** How long the start screen says "Loading…" before showing its buttons anyway. */
const LOAD_WAIT_MS = 2_000

/** How often the "is the scorer online?" check is refreshed on screen. */
const CLOCK_MS = 15_000

/** Screens that change the game: only the scorer's phone can open them. */
const SCORER_ONLY: Screen[] = ['hand', 'payment', 'players']

function App(props: Props) {
  const { group, state, sync, actions, onLeaveGroup } = props
  const { myId = null, scorerName = null, lost = null, presence = null } = props
  const { roster = [], scorerProfileId = null, notes = [] } = props
  const celebrations = props.celebrations ?? null
  const { bump = null, celebrationOn = true, onCelebrationOn = () => {} } = props
  // Every name and nickname comes from the player's profile, so renames show everywhere (SPEC 5.11).
  const game = state?.game ? withProfiles(state.game, roster) : null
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
  /**
   * The group's data hasn't arrived after a moment (e.g. a brand-new group,
   * or a slow connection): show the start screen anyway instead of hanging
   * on "Loading…" (SPEC 5.1).
   */
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    const t = window.setTimeout(() => setWaited(true), LOAD_WAIT_MS)
    return () => window.clearTimeout(t)
  }, [])
  /** The entry being edited on the hand screen, or null when scoring a new hand. */
  const [editIndex, setEditIndex] = useState<number | null>(null)
  /** The row the score view should scroll to (the hand just edited), or null for the bottom. */
  const [focusIndex, setFocusIndex] = useState<number | null>(null)
  /** The payment being edited on the payment form, or null for a new payment. */
  const [paymentIndex, setPaymentIndex] = useState<number | null>(null)
  /** The score view shows points or dollars (SPEC 3.8). */
  const [unit, setUnit] = useState<ScoreUnit>('points')
  /** Waiting for "Who's scoring on this phone?": what to do once it's chosen. */
  const [nameFor, setNameFor] = useState<{ then: () => void; first: (string | undefined)[] } | null>(null)
  /** The game just ended, for the final totals. */
  const [finalGame, setFinalGame] = useState<Game | null>(null)
  const past = props.past ?? null
  /** The past game being looked at (kept up to date as payments arrive from other phones). */
  const [openPastId, setOpenPastId] = useState<string | null>(null)
  const openPast = past?.find((p) => p.id === openPastId) ?? null
  /** A past game waiting for "Delete?" to be confirmed. */
  const [deletingPast, setDeletingPast] = useState<PastGame | null>(null)
  /** Past Games: the games, "Who owes what", or Stats. */
  const [pastTab, setPastTab] = useState<PastTab>('games')
  /** Stats (SPEC 5.16): "All time" or "This year", and the player whose page is open. */
  const [statsFilter, setStatsFilter] = useState<StatsFilter>('all')
  const [statsPlayerId, setStatsPlayerId] = useState<string | null>(null)
  const stats = useLifetimeStats(past, roster, statsFilter)
  /** The payment form for a past game: a payment to change (index), or a new one (maybe filled in). */
  const [latePay, setLatePay] = useState<{ index: number | null; start: PaymentStart | null } | null>(null)
  const [latePayBusy, setLatePayBusy] = useState(false)
  const [latePayProblem, setLatePayProblem] = useState<string | null>(null)
  /**
   * Taking over: 'confirm' (scorer online, or nobody scoring), or for a scorer
   * whose phone looks offline, 'warn' then 'confirm-offline' (SPEC 5.14).
   */
  const [takeOverStep, setTakeOverStep] = useState<'confirm' | 'warn' | 'confirm-offline' | null>(null)
  const [takingOver, setTakingOver] = useState(false)
  /** This phone's celebration volume settings (SPEC 5.8). */
  const [sound, setSound] = useState<SoundSettings>(() => loadSoundSettings())
  /** The flash on screen right now, or null. */
  const [celebration, setCelebration] = useState<{ key: number; caption: string } | null>(null)
  const lastItemId = useRef<string | null>(null)
  const endCelebration = useCallback(() => setCelebration(null), [])
  /** This page has had a tap, so it may play sound (phones block it until then). */
  const [soundReady, setSoundReady] = useState(soundUnlocked)

  function changeSound(next: SoundSettings) {
    setSound(next)
    saveSoundSettings(next)
  }

  // The first tap anywhere lets this page play sound (SPEC 5.8).
  useEffect(() => {
    if (soundReady) return
    const onTap = () => {
      unlockSound()
      setSoundReady(true)
    }
    window.addEventListener('pointerdown', onTap, { capture: true })
    window.addEventListener('keydown', onTap, { capture: true })
    return () => {
      window.removeEventListener('pointerdown', onTap, { capture: true })
      window.removeEventListener('keydown', onTap, { capture: true })
    }
  }, [soundReady])

  /**
   * A newly scored bumped hand arrived (on every phone with the game open,
   * the scorer's and the viewers'): flash, shake, and a random phrase or
   * clip, picked on this phone, at this phone's volume (SPEC 5.8).
   */
  const latestSound = useRef(sound)
  latestSound.current = sound
  const latestItems = useRef(celebrations)
  latestItems.current = celebrations
  useEffect(() => {
    if (!bump) return
    const names = handNames(bump.hand, withProfiles(bump.game, roster))
    const item = pickCelebration(latestItems.current ?? [], { hasPartner: names.partner !== null, lastId: lastItemId.current })
    lastItemId.current = item?.id ?? null
    const caption = item ? playItem(item, names, latestSound.current) : `Damn ${names.picker}!`
    setCelebration({ key: bump.key, caption })
    // Only when a new celebration arrives (its key changes).
  }, [bump?.key])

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

  /**
   * Runs `then` once this phone's scorer is a roster profile (asks the first
   * time). `players` = the game's players, offered first.
   */
  function withScorerName(then: () => void, players: Player[] = game?.players ?? []) {
    if (scorerName && scorerProfileId && roster.some((p) => p.id === scorerProfileId)) then()
    else setNameFor({ then, first: players.map((p) => p.profileId) })
  }

  /**
   * Profiles that played in a game (for the Roster: those can't be deleted),
   * or null while loading. Games in the Trash count: they can be restored.
   */
  const played = useMemo(() => {
    if (!past) return null
    const ids = new Set<string>()
    for (const g of [...past.map((p) => p.game), ...(state?.game ? [state.game] : [])]) {
      for (const p of g.players) if (p.profileId) ids.add(p.profileId)
    }
    return ids
  }, [past, state?.game])

  /** Opens the payment form for the past game being looked at. */
  function openLatePayment(index: number | null, start: PaymentStart | null = null) {
    setLatePay({ index, start })
    setLatePayProblem(null)
    go('pastPayment')
  }

  /** "Who owes what": a player's game was tapped: its payment form, filled in (SPEC 5.15). */
  function settle(game: PastGame, balance: GameBalance) {
    setOpenPastId(game.id)
    setLatePay({ index: null, start: startLatePayment(game.game, balance.playerId) })
    setLatePayProblem(null)
    go('pastPayment')
  }

  /** Saves a payment on a past game (null = remove it); waits for the database, since it needs a connection. */
  function saveLatePayment(payment: PaymentEntry | null) {
    const target = openPast
    const form = latePay
    const change = actions.changePastGame
    if (!target || !form || !change) return
    const edit = (g: Game): Game =>
      form.index === null
        ? addLatePayment(g, payment!, todayISO())
        : payment
          ? editLatePayment(g, form.index, payment)
          : removeLatePayment(g, form.index)
    setLatePayBusy(true)
    setLatePayProblem(null)
    void change(target.id, edit).then((problem) => {
      setLatePayBusy(false)
      if (problem) setLatePayProblem(problem)
      else history.back()
    })
  }

  function endGame() {
    const final = actions.endGame()
    if (!final) return
    setFinalGame(withProfiles(final, roster))
    go('final', true)
  }

  // The phone's Back button/gesture goes to the previous screen instead of leaving the app.
  useEffect(() => {
    history.replaceState({ screen: 'start' }, '')
    const onBack = (e: PopStateEvent) => {
      let next = (e.state?.screen as Screen | undefined) ?? 'start'
      // The phone's "forward" swipe must never reopen a form that was closed
      // (the payment form or a hand): go to the score view instead.
      if (FORMS.includes(next)) {
        next = next === 'final' ? 'start' : next === 'pastPayment' ? 'pastGame' : 'game'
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
    }, players)
  }

  /** Saves a newly scored (or edited) hand and goes back to the score view. */
  function scoreHand(hand: HandEntry) {
    if (!game) return
    unlockSound() // during the tap, so a bumped hand's celebration can play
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
        <ScorerPickerDialog
          roster={roster}
          current={scorerProfileId}
          first={nameFor.first}
          onCancel={() => setNameFor(null)}
          onCreate={actions.saveProfile}
          onPick={(id) => {
            actions.setScorerProfile(id)
            const { then } = nameFor
            setNameFor(null)
            then()
          }}
        />
      )}
      {deletingPast && (
        <ConfirmDialog
          title="Delete this past game?"
          message="It moves to the Trash for everyone: out of history, stats and “Who owes what”. Anyone in the group can restore it from the Trash for 30 days, then it’s deleted for good."
          confirmLabel="Move to Trash"
          onCancel={() => setDeletingPast(null)}
          onConfirm={() => {
            const gone = deletingPast
            setDeletingPast(null)
            actions.deletePastGame(gone.id)
            setOpenPastId(null)
            history.back()
          }}
        />
      )}
      {celebration && <BumpCelebration key={celebration.key} caption={celebration.caption} onDone={endCelebration} />}
      {notice && <NoticeDialog title={notice.title} message={notice.message} onOk={() => setNotice(null)} />}
      {lost && !notice && <LostChangesDialog lost={lost} onOk={actions.dismissLost} />}
      {!notice && !lost && notes.length > 0 && (
        <NoticeDialog title={notes[0].title} message={notes[0].message} onOk={actions.dismissNote} />
      )}
    </>
  )

  // Viewers' phones: sound is blocked until the page is tapped, so ask for a tap (SPEC 5.8).
  const askForTap =
    !soundReady && !!game && !scoring && celebrationOn && audible(sound) && (screen === 'game' || screen === 'start')

  return (
    <>
      {askForTap && (
        <button type="button" className="sound-banner" onClick={() => setSoundReady(true)}>
          Tap to turn on sounds 🔊
        </button>
      )}
      {page()}
      {dialogs}
    </>
  )

  function page() {
    // A phone that isn't scoring can't open the screens that change the game.
    const shown: Screen = !scoring && SCORER_ONLY.includes(screen) ? 'game' : screen
    if (shown === 'setup') {
      return (
        <SetupScreen
          roster={roster}
          lastPlayers={state?.lastPlayers ?? null}
          onCreateProfile={actions.saveProfile}
          onStart={startGame}
          onCancel={() => history.back()}
        />
      )
    }
    if (shown === 'settings') {
      const names = roster.filter((p) => !p.archived).map((p) => p.name)
      return (
        <SettingsScreen
          items={celebrations}
          onSave={actions.saveCelebration}
          onDelete={actions.deleteCelebration}
          sound={sound}
          onSound={changeSound}
          sampleNames={{ picker: scorerName ?? names[0] ?? 'Picker', partner: names.find((n) => n !== scorerName) ?? 'Partner' }}
          groupOn={celebrationOn}
          onDone={() => history.back()}
        />
      )
    }
    if (shown === 'roster') {
      return (
        <RosterScreen
          roster={roster}
          played={played}
          onSave={actions.saveProfile}
          onDelete={actions.deleteProfile}
          onDone={() => history.back()}
        />
      )
    }
    if (shown === 'final' && finalGame) {
      return <FinalScreen game={finalGame} onDone={() => go('start', true)} />
    }
    if (shown === 'past') {
      return (
        <PastGamesScreen
          past={past}
          roster={roster}
          tab={pastTab}
          onTab={setPastTab}
          onOpen={(p) => {
            setOpenPastId(p.id)
            go('pastGame')
          }}
          onSettle={settle}
          onTrash={() => go('trash')}
          onDone={() => history.back()}
          stats={stats}
          statsFilter={statsFilter}
          onStatsFilter={setStatsFilter}
          onPlayer={(profileId) => {
            setStatsPlayerId(profileId)
            go('statsPlayer')
          }}
        />
      )
    }
    if (shown === 'statsPlayer') {
      return (
        <PlayerStatsScreen
          profile={roster.find((p) => p.id === statsPlayerId) ?? null}
          stats={stats}
          filter={statsFilter}
          onFilter={setStatsFilter}
          onDone={() => history.back()}
        />
      )
    }
    if (shown === 'trash') {
      return (
        <TrashScreen
          past={past}
          roster={roster}
          onRestore={(pastId) => actions.restorePastGame?.(pastId)}
          onDone={() => history.back()}
        />
      )
    }
    if (shown === 'pastPayment' && openPast && latePay) {
      const pastGame = withProfiles(openPast.game, roster)
      const editing = latePay.index !== null && isLatePayment(pastGame.entries[latePay.index])
      return (
        <PaymentScreen
          key={`past-${openPast.id}-${latePay.index ?? 'new'}`}
          game={pastGame}
          editIndex={editing ? latePay.index : null}
          start={latePay.start}
          pastTitle={shortDate(pastGame.date)}
          busy={latePayBusy}
          problem={latePayProblem}
          onSave={saveLatePayment}
          onRemove={editing ? () => saveLatePayment(null) : undefined}
          onCancel={() => history.back()}
          roster={roster}
          onSaveProfile={actions.saveProfile}
        />
      )
    }
    if (shown === 'pastGame' && openPast) {
      const pastGame = withProfiles(openPast.game, roster)
      const hands = pastGame.entries.filter((e) => e.kind === 'hand').length
      return (
        <GameScreen
          game={pastGame}
          archived={{
            title: `${formatDay(pastGame.date)} · ${hands} hand${hands === 1 ? '' : 's'}`,
            labels: pastLabels(openPast),
            onBack: () => history.back(),
            onDelete: () => setDeletingPast(openPast),
            settled: settledLabel(pastGame),
            onPayment: actions.changePastGame ? () => openLatePayment(null) : undefined,
            onEditPayment: actions.changePastGame ? (index) => openLatePayment(index) : undefined,
            guests: roster.filter((p) => isGuest(p) && pastGame.players.some((pl) => pl.profileId === p.id)),
            onAddToRoster: (guest) => actions.saveProfile(addGuestToRoster(guest)),
          }}
          onChange={() => {}}
          unit={unit}
          onToggleUnit={() => setUnit((u) => (u === 'points' ? 'money' : 'points'))}
          onScoreHand={() => {}}
          onEditHand={() => {}}
          onPayment={() => {}}
          onPlayers={() => {}}
          onHome={() => go('start')}
        />
      )
    }
    if (shown === 'group') {
      return (
        <GroupSettingsScreen
          group={group}
          sync={sync}
          inviteCode={props.inviteCode ?? group.id}
          onNewInvite={props.onNewInvite}
          scorerName={scorerName}
          scorerProfileId={scorerProfileId}
          roster={roster}
          gamePlayers={game?.players.map((p) => p.profileId) ?? []}
          onScorerProfile={actions.setScorerProfile}
          onCreateProfile={actions.saveProfile}
          onRename={actions.rename}
          celebrationOn={celebrationOn}
          onCelebrationOn={onCelebrationOn}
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
          roster={roster}
          onSaveProfile={actions.saveProfile}
        />
      )
    }
    if (game && shown === 'players') {
      return (
        <PlayersScreen
          game={game}
          roster={roster}
          onSaveProfile={actions.saveProfile}
          onChange={changeGame}
          onDone={() => history.back()}
        />
      )
    }
    return (
      <StartScreen
        group={group}
        loaded={state !== null || waited}
        checking={state === null}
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
        onEndGame={endGame}
        onPastGames={() => {
          setPastTab('games')
          go('past')
        }}
        onWhoOwes={() => {
          setPastTab('owes')
          go('past')
        }}
        onStats={() => {
          setPastTab('stats')
          go('past')
        }}
        onRoster={() => go('roster')}
        onSettings={() => go('settings')}
        onGroupSettings={() => go('group')}
        loadData={actions.loadData}
        planImport={actions.planImport}
        applyImport={(plan) =>
          plan.setGame ? withScorerName(() => actions.applyImport(plan), plan.setGame.players) : actions.applyImport(plan)
        }
      />
    )
  }
}

export default App
