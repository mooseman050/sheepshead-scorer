// One phone's connection to its group (SPEC 5.13, 5.14): keeps the group's
// data live, sends changes, and looks after the scorer role. Plain TypeScript
// with no screens, so whole stories ("phone A scores offline while phone B
// takes over…") can be tested with the pretend database.
//
// The screens read a snapshot of it (`getSnapshot`) and are told when it
// changes (`subscribe`).
import type { Game } from '../engine'
import type { KeyValueStore } from '../storage'
import {
  defaultStore,
  loadLostChanges,
  loadOutbox,
  loadScorerName,
  saveLostChanges,
  saveOutbox,
  saveScorerName,
} from '../storage'
import { gameToKeep, groupBackupData, planImport } from './actions'
import { explainError } from './errors'
import { activeScorer, isMe, newScorer, PRESENCE_EVERY_MS, type Scorer } from './scorer'
import type { GroupBackend, GroupInfo, GroupState, ImportPlan, Presence, SyncStatus } from './types'
import { addToOutbox, type LostChanges, reconcile } from './unsaved'
import type { AllData } from '../storage'

export interface SessionSnapshot {
  info: GroupInfo
  /** The group's game and last players, or null while they're still loading. */
  state: GroupState | null
  sync: SyncStatus
  /** When the scorer's phone was last seen online. */
  presence: Presence | null
  /** This phone's ID (null until signed in). */
  myId: string | null
  /** The name of whoever scores on this phone, or null if never asked. */
  scorerName: string | null
  /** Changes the database refused, kept until read. */
  lost: LostChanges | null
  /** A problem in plain English, or null. */
  problem: string | null
}

/** How a take-over went: done, no connection, or someone else took over first. */
export type TakeOverResult = 'ok' | 'offline' | 'changed' | 'error'

export interface SessionOptions {
  /** Where this phone keeps its own notes (tests pass a pretend one). */
  store?: KeyValueStore | null
  /** This phone's clock. */
  now?: () => number
  /** Check in automatically every few seconds (off in tests, which call `tick`). */
  timers?: boolean
  /** Told when the group's name or Practice flag arrives from the database. */
  onInfo?: (info: GroupInfo) => void
}

const EMPTY: GroupState = { game: null, lastPlayers: null, scorer: null, rev: 0 }
const isCode = (e: unknown, code: string) => (e as { code?: string })?.code === code
/** How often to check whether it's time to check in. */
const TICK_MS = 10_000

export class GroupSession {
  private snap: SessionSnapshot
  private listeners = new Set<() => void>()
  /** The state the database last confirmed (nothing waiting to be sent). */
  private confirmed: GroupState | null = null
  private lastBeat = 0
  private readonly store: KeyValueStore | null
  private readonly now: () => number
  private readonly backend: GroupBackend
  private readonly id: string
  private readonly options: SessionOptions

  constructor(backend: GroupBackend, id: string, info: GroupInfo, options: SessionOptions = {}) {
    this.backend = backend
    this.id = id
    this.options = options
    this.store = options.store === undefined ? defaultStore() : options.store
    this.now = options.now ?? Date.now
    this.snap = {
      info,
      state: null,
      sync: 'offline',
      presence: null,
      myId: null,
      scorerName: loadScorerName(this.store),
      lost: loadLostChanges(id, this.store),
      problem: null,
    }
  }

  // ---- For the screens ----

  getSnapshot = (): SessionSnapshot => this.snap

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private set(patch: Partial<SessionSnapshot>) {
    this.snap = { ...this.snap, ...patch }
    this.listeners.forEach((l) => l())
  }

  private report = (e: unknown) => this.set({ problem: explainError(e) })

  clearProblem = () => this.set({ problem: null })

  /** True if this phone is scoring the game in progress. */
  get scoring(): boolean {
    return !!this.snap.state?.game && isMe(this.snap.state.scorer, this.snap.myId)
  }

  private current(): GroupState {
    return this.snap.state ?? EMPTY
  }

  // ---- Connecting ----

  /** Signs in and starts keeping the group live. Returns a function that stops it. */
  start(): () => void {
    let stopped = false
    this.backend.signIn().then(
      (uid) => {
        if (stopped) return
        this.set({ myId: uid })
        this.checkOutbox()
      },
      (e: unknown) => {
        if (!stopped) this.report(e)
      },
    )
    const stopWatching = this.backend.watchGroup(this.id, {
      info: (info) => {
        if (!info) return // not loaded yet, or not found: keep the copy on this phone
        this.set({ info })
        this.options.onInfo?.(info)
      },
      state: (state, sync) => {
        this.set({ state, sync })
        if (sync === 'synced') {
          this.confirmed = state
          this.checkOutbox()
        }
      },
      presence: (presence) => this.set({ presence }),
      error: this.report,
    })
    const timers: (() => void)[] = []
    if (this.options.timers !== false && typeof window !== 'undefined') {
      const t = window.setInterval(() => this.tick(), TICK_MS)
      const onVisible = () => {
        if (document.visibilityState === 'visible') this.tick(true)
      }
      document.addEventListener('visibilitychange', onVisible)
      timers.push(() => window.clearInterval(t))
      timers.push(() => document.removeEventListener('visibilitychange', onVisible))
    }
    return () => {
      stopped = true
      stopWatching()
      timers.forEach((stop) => stop())
    }
  }

  /**
   * Presence (SPEC 5.14): while this phone is the scorer and online, it checks
   * in about every 30 seconds, so other phones can tell it's online.
   */
  tick(force = false) {
    const { myId, sync } = this.snap
    if (!myId || !this.scoring || sync !== 'synced') return
    if (!force && this.now() - this.lastBeat < PRESENCE_EVERY_MS - TICK_MS / 2) return
    this.lastBeat = this.now()
    this.backend.beat(this.id, myId).catch(() => {
      this.lastBeat = 0 // try again next time
    })
  }

  // ---- Changes that couldn't be saved ----

  /** Compares this phone's unconfirmed changes with what the database confirmed (SPEC 5.14). */
  private checkOutbox() {
    if (!this.confirmed) return
    const result = reconcile(loadOutbox(this.id, this.store), this.confirmed, this.snap.myId)
    if (result.clear) saveOutbox(this.id, null, this.store)
    if (result.lost) {
      const earlier = loadLostChanges(this.id, this.store)
      const all = earlier ? { ...result.lost, items: [...earlier.items, ...result.lost.items] } : result.lost
      saveLostChanges(this.id, all, this.store)
      this.set({ lost: all })
    }
  }

  /** Remembers a change until the database confirms it. */
  private remember(game: Game, fresh = false) {
    const outbox = fresh ? null : loadOutbox(this.id, this.store)
    saveOutbox(this.id, addToOutbox(outbox, this.confirmed?.game ?? null, game), this.store)
  }

  dismissLost = () => {
    saveLostChanges(this.id, null, this.store)
    this.set({ lost: null })
  }

  // ---- Actions ----

  /** This phone as a brand-new scorer, or null if it isn't signed in yet. */
  private meAsNewScorer(): Scorer | null {
    const { myId, scorerName } = this.snap
    if (!myId) {
      this.set({
        problem: 'This phone is still signing in to the group. Try again in a moment (it needs internet the first time).',
      })
      return null
    }
    return newScorer(myId, scorerName ?? 'Scorer', this.now())
  }

  setScorerName = (name: string) => {
    saveScorerName(name, this.store)
    this.set({ scorerName: name })
  }

  /**
   * Saves a change to the game in progress (scorer's phone only). Shows at
   * once; the database gets it when it can (also after being offline). Each
   * change is one version newer than the last, so the database refuses it if
   * anything changed elsewhere in the meantime: it never overwrites.
   */
  saveGame = (game: Game) => {
    const state = this.current()
    if (!state.scorer || !this.scoring) return // only the scorer's phone changes the game
    const me = activeScorer(state.scorer, this.snap.scorerName ?? state.scorer.name, this.now())
    const next: GroupState = { game, lastPlayers: game.players, scorer: me, rev: state.rev + 1 }
    this.set({ state: next })
    this.remember(game)
    this.backend.saveGame(this.id, game, me, next.rev).catch((e: unknown) => {
      // Refused: the outbox check lists what didn't save, once the database's copy arrives.
      if (!isCode(e, 'permission-denied')) this.report(e)
    })
  }

  /** Starts a new game with this phone as its scorer; the old one is kept for Past Games. */
  startGame = (fresh: Game) => {
    const me = this.meAsNewScorer()
    if (!me) return
    const state = this.current()
    const keep = gameToKeep(state.game)
    const rev = state.rev + 1
    this.set({ state: { game: fresh, lastPlayers: fresh.players, scorer: me, rev } })
    this.remember(fresh, true)
    this.lastBeat = 0
    this.backend.startGame(this.id, fresh, keep, me, rev).then(() => this.tick(true), this.report)
  }

  /**
   * Take over scoring (SPEC 5.14). Needs a live connection: the database
   * confirms it first (a transaction), and only then is this phone the scorer.
   */
  takeOver = async (): Promise<TakeOverResult> => {
    if (this.snap.sync !== 'synced') return 'offline'
    const me = this.meAsNewScorer()
    if (!me) return 'error'
    const expected = this.current().scorer?.uid ?? null
    try {
      await this.backend.takeOver(this.id, me, expected)
    } catch (e) {
      if (isCode(e, 'scorer-changed')) return 'changed'
      if (isCode(e, 'unavailable') || /offline/i.test(String((e as Error)?.message))) return 'offline'
      this.report(e)
      return 'error'
    }
    // Confirmed by the database. Its copy arrives in a moment; show it now.
    const state = this.current()
    if (!isMe(state.scorer, me.uid)) this.set({ state: { ...state, scorer: me, rev: state.rev + 1 } })
    this.lastBeat = this.now()
    return 'ok'
  }

  discardGame = () => {
    const state = this.current()
    const rev = state.rev + 1
    this.set({ state: { ...state, game: null, rev } })
    saveOutbox(this.id, null, this.store)
    this.backend.discardGame(this.id, rev).catch(this.report)
  }

  rename = (name: string) => {
    this.set({ info: { ...this.snap.info, name } })
    this.backend.renameGroup(this.id, name).catch(this.report)
  }

  loadData = async (): Promise<AllData> => groupBackupData(this.current(), await this.backend.listPastGames(this.id))

  planImport = async (data: AllData): Promise<ImportPlan> =>
    planImport(data, this.current(), await this.backend.listPastGames(this.id))

  applyImport = (plan: ImportPlan) => {
    const state = this.current()
    const rev = plan.setGame || plan.setLastPlayers ? state.rev + 1 : state.rev
    let me: Scorer | null = null
    if (plan.setGame) {
      me = this.meAsNewScorer()
      if (!me) return
      this.set({ state: { game: plan.setGame, lastPlayers: plan.setGame.players, scorer: me, rev } })
      this.remember(plan.setGame, true)
    }
    this.backend.applyImport(this.id, plan, me, rev).catch(this.report)
  }
}
