// One phone's connection to its group (SPEC 5.13, 5.14, 5.1, 5.7, 5.11):
// keeps the group's data live, sends changes, looks after the scorer role,
// ends games (by hand and automatically after 24 hours), keeps a game started
// with no connection until it reaches the group, and looks after the roster.
// Plain TypeScript with no screens, so whole stories ("phone A scores
// offline while phone B takes over…") can be tested with the pretend database.
//
// The screens read a snapshot of it (`getSnapshot`) and are told when it
// changes (`subscribe`).
import { sortItems, STARTER_PHRASES, type CelebrationItem } from '../celebration/items'
import { bumpToCelebrate } from '../celebration/trigger'
import { sameName, type Game, type HandEntry, type Profile } from '../engine'
import { formatDate } from '../format'
import type { KeyValueStore } from '../storage'
import {
  defaultStore,
  loadLastSeenGame,
  loadLostChanges,
  loadOfflineGame,
  loadOutbox,
  loadMemberFlag,
  loadScorerName,
  loadScorerProfile,
  type OfflineGame,
  saveLastSeenGame,
  saveLostChanges,
  saveMemberFlag,
  saveOfflineGame,
  saveOutbox,
  saveScorerName,
  saveScorerProfile,
} from '../storage'
import { gameToKeep, groupBackupData, pastGameId, planImport } from './actions'
import { AUTO_END_AFTER_MS, autoEndNote, staleForAnyone, staleForScorer } from './autoEnd'
import { describeConversion, needsConversion, planConversion, type ConversionItem } from './conversion'
import { explainError } from './errors'
import { activeScorer, isMe, newScorer, PRESENCE_EVERY_MS, type Scorer } from './scorer'
import type { GroupBackend, GroupInfo, GroupState, ImportPlan, PastGame, PastSource, Presence, SyncStatus } from './types'
import { addToOutbox, type LostChanges, reconcile } from './unsaved'
import type { AllData } from '../storage'

/** A newly scored bumped hand arrived: every phone with the game open celebrates (SPEC 5.8). */
export interface BumpEvent {
  /** Different for every celebration, so the screens can tell a new one from the last. */
  key: number
  hand: HandEntry
  /** The game the hand is in (for the picker's and partner's names). */
  game: Game
}

/** A short message to show once, e.g. that a game was ended automatically. */
export interface Note {
  title: string
  message: string
}

export interface SessionSnapshot {
  info: GroupInfo
  /**
   * The group's game and last players, or null while they're still loading.
   * A game started on this phone with no connection shows here too, before
   * it reaches the group.
   */
  state: GroupState | null
  sync: SyncStatus
  /** When the scorer's phone was last seen online. */
  presence: Presence | null
  /** This phone's ID (null until signed in). */
  myId: string | null
  /** The name of whoever scores on this phone, or null if never asked. */
  scorerName: string | null
  /** Their roster profile, or null if not chosen yet. */
  scorerProfileId: string | null
  /** The group's player profiles, or null while they're still loading. */
  roster: Profile[] | null
  /** The bump celebration list, oldest first, or null while it's still loading (SPEC 5.8). */
  celebrations: CelebrationItem[] | null
  /** Changes the database refused, kept until read. */
  lost: LostChanges | null
  /** Short messages to show, oldest first. */
  notes: Note[]
  /** A problem in plain English, or null. */
  problem: string | null
  /** The last bump celebration to play, or null (SPEC 5.8). */
  bump: BumpEvent | null
  /** The group's past games, Trash included (SPEC 5.7), or null while they're still loading. */
  past: PastGame[] | null
  /** The group's current invite code (SPEC 5.13): its ID until someone made a new link. */
  inviteCode: string
  /**
   * This phone isn't on the group's member list and can't add itself: the
   * invite it joined with was replaced by a new link. It needs the new link.
   */
  locked: boolean
}

/** How a "Make a new invite link" went. */
export type NewInviteResult = { ok: true; code: string } | { ok: false; reason: 'offline' | 'error' }

/** A past game in the Trash is deleted for good this long after it was deleted (SPEC 5.7). */
export const TRASH_DAYS = 30
const TRASH_MS = TRASH_DAYS * 24 * 60 * 60 * 1000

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
  /** True while the app isn't on the screen (tests can pretend). */
  hidden?: () => boolean
}

const EMPTY: GroupState = { game: null, lastPlayers: null, scorer: null, rev: 0 }
const isCode = (e: unknown, code: string) => (e as { code?: string })?.code === code
/** How often to check whether it's time to check in (and whether a game should auto-end). */
const TICK_MS = 10_000

export class GroupSession {
  private snap: SessionSnapshot
  private listeners = new Set<() => void>()
  /** The group's state as this phone has it (the database's, plus this phone's changes not sent yet). */
  private server: GroupState | null = null
  /** The state the database last confirmed (nothing waiting to be sent). */
  private confirmed: GroupState | null = null
  /** A game started here with no connection, not in the group yet (SPEC 5.7). */
  private offlineGame: OfflineGame | null
  /** This phone can reach the database right now. */
  private connected = false
  private rosterSynced = false
  /** The starting phrases were added to an empty list (once per session). */
  private seeded = false
  /** Past games were checked for players without profiles (once per session, and after an import). */
  private pastConverted = false
  private converting = false
  /** Versions of a stale game this phone already tried to end (so it tries once). */
  private autoEndTried = new Set<number>()
  /** …and those the database refused to end (it wasn't stale by the database's clock). */
  private autoEndRefused = new Set<number>()
  private lastSeenDate: string | null = null
  /** The app was closed (stop() was called): finish nothing more. */
  private stopped = false
  private lastBeat = 0
  /** Past games in the Trash this phone already tried to delete for good. */
  private purged = new Set<string>()
  /** When the app last came back to the screen (this phone's clock), for the bump celebration. */
  private visibleAt = -Infinity
  private bumps = 0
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
    this.offlineGame = loadOfflineGame(id, this.store)
    this.lastSeenDate = loadLastSeenGame(id, this.store)?.date ?? null
    this.snap = {
      info,
      state: null,
      sync: 'offline',
      presence: null,
      myId: null,
      scorerName: loadScorerName(this.store),
      scorerProfileId: loadScorerProfile(id, this.store),
      roster: null,
      celebrations: null,
      lost: loadLostChanges(id, this.store),
      notes: [],
      problem: null,
      bump: null,
      past: null,
      inviteCode: id,
      locked: false,
    }
    if (this.offlineGame) this.snap.state = this.display()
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

  private note(title: string, message: string) {
    this.set({ notes: [...this.snap.notes, { title, message }] })
  }

  dismissNote = () => this.set({ notes: this.snap.notes.slice(1) })

  /** What the screens show: the group's state, or the game started here offline. */
  private display(): GroupState | null {
    const off = this.offlineGame
    if (!off) return this.server
    return { ...(this.server ?? EMPTY), game: off.game, lastPlayers: off.game.players, scorer: off.scorer }
  }

  private setServer(state: GroupState | null, patch: Partial<SessionSnapshot> = {}) {
    this.server = state
    this.set({ ...patch, state: this.display() })
  }

  private setOffline(game: OfflineGame | null) {
    this.offlineGame = game
    saveOfflineGame(this.id, game, this.store)
    this.set({ state: this.display() })
  }

  /** True if this phone is scoring the game in progress (or a game it started offline). */
  get scoring(): boolean {
    return !!this.snap.state?.game && isMe(this.snap.state.scorer, this.snap.myId)
  }

  /** True if this phone is the scorer of the group's game in progress (not counting an offline game). */
  private get scoringGroupGame(): boolean {
    return !!this.server?.game && isMe(this.server.scorer, this.snap.myId)
  }

  private current(): GroupState {
    return this.server ?? EMPTY
  }

  // ---- Connecting ----

  /** Signs in and starts keeping the group live. Returns a function that stops it. */
  start(): () => void {
    let stopped = false
    let stopWatching = () => {}
    this.backend.signIn().then(
      (uid) => {
        if (stopped) return
        this.set({ myId: uid })
        this.checkOutbox()
        this.afterChange()
      },
      (e: unknown) => {
        if (!stopped) this.report(e)
      },
    )
    // The database only lets in phones on the group's member list (SPEC 5.13).
    // A phone that joined before the list existed adds itself first.
    const watch = () => {
      if (!stopped) stopWatching = this.watch()
    }
    if (loadMemberFlag(this.id, this.store)) watch()
    else {
      this.backend.ensureMember(this.id).then(
        (status) => {
          if (stopped) return
          if (status === 'member') saveMemberFlag(this.id, true, this.store)
          if (status === 'locked') this.set({ locked: true })
          else watch()
        },
        () => watch(),
      )
    }
    const timers: (() => void)[] = []
    if (this.options.timers !== false && typeof window !== 'undefined') {
      const t = window.setInterval(() => this.tick(), TICK_MS)
      const onVisible = () => {
        if (document.visibilityState !== 'visible') return
        this.markVisible()
        this.tick(true)
      }
      document.addEventListener('visibilitychange', onVisible)
      timers.push(() => window.clearInterval(t))
      timers.push(() => document.removeEventListener('visibilitychange', onVisible))
    }
    return () => {
      stopped = true
      this.stopped = true
      stopWatching()
      timers.forEach((stop) => stop())
    }
  }

  /** Keeps the group's data live on this phone. Returns a function that stops it. */
  private watch(): () => void {
    return this.backend.watchGroup(this.id, {
      info: (info) => {
        if (!info) return // not loaded yet, or not found: keep the copy on this phone
        this.set({ info })
        this.options.onInfo?.(info)
      },
      state: (state, sync, connected) => {
        this.connected = connected ?? sync === 'synced'
        const before = this.snap.state?.game ?? null
        this.setServer(state, { sync })
        this.checkBump(before, false)
        if (sync === 'synced') {
          this.confirmed = state
          this.checkOutbox()
          this.checkLastSeen(state)
        }
        this.afterChange()
      },
      presence: (presence) => this.set({ presence }),
      roster: (roster, synced) => {
        this.rosterSynced ||= synced
        this.set({ roster })
        this.linkScorerProfile()
        this.afterChange()
      },
      celebrations: (items, synced) => {
        this.set({ celebrations: sortItems(items) })
        if (synced) this.seedCelebrations(items)
      },
      past: (past, synced) => {
        this.set({ past })
        if (synced) this.purgeTrash(past)
      },
      invite: (code) => this.set({ inviteCode: code ?? this.id }),
      error: this.report,
    })
  }

  /** After the group's data changed: auto-end, a game started offline, converting to profiles. */
  private afterChange() {
    this.checkAutoEnd()
    this.claimOfflineGame()
    void this.convert()
  }

  /**
   * Every few seconds: presence (SPEC 5.14): while this phone is the scorer
   * and online, it checks in about every 30 seconds, so other phones can tell
   * it's online. And auto-end (SPEC 5.1).
   */
  tick(force = false) {
    this.checkAutoEnd()
    const { myId, sync } = this.snap
    if (!myId || !this.scoringGroupGame || sync !== 'synced') return
    if (!force && this.now() - this.lastBeat < PRESENCE_EVERY_MS - TICK_MS / 2) return
    this.lastBeat = this.now()
    this.backend.beat(this.id, myId).catch(() => {
      this.lastBeat = 0 // try again next time
    })
  }

  // ---- The bump celebration (SPEC 5.8) ----

  /** The app just came back to the screen: hands that arrive in the next moment are old news. */
  markVisible = () => {
    this.visibleAt = this.now()
  }

  private hidden(): boolean {
    if (this.options.hidden) return this.options.hidden()
    return typeof document !== 'undefined' && document.visibilityState === 'hidden'
  }

  /**
   * The game on screen just changed from `before`: if a newly scored hand
   * that was bumped arrived, every phone celebrates. `local` = scored on
   * this phone just now (it's on the screen: someone tapped Score).
   */
  private checkBump(before: Game | null, local: boolean) {
    const after = this.snap.state?.game ?? null
    const hand = bumpToCelebrate(before, after, {
      enabled: this.snap.info.bumpCelebration !== false,
      hidden: !local && this.hidden(),
      msSinceVisible: local ? Infinity : this.now() - this.visibleAt,
    })
    if (hand && after) this.set({ bump: { key: ++this.bumps, hand, game: after } })
  }

  /** The group's "Bump celebration" switch: on or off for every phone (any phone can change it). */
  setBumpCelebration = (on: boolean) => {
    this.set({ info: { ...this.snap.info, bumpCelebration: on } })
    this.backend.setBumpCelebration(this.id, on).catch(this.report)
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

  // ---- Ending games (SPEC 5.1, 5.7) ----

  private past(game: Game, source: PastSource): PastGame {
    return { id: pastGameId(game), game, source }
  }

  /**
   * End game (scorer only): the game goes to Past Games and the group has no
   * game in progress. Gives the final game (for the final totals), or null.
   */
  endGame = (): Game | null => {
    if (this.offlineGame) return this.finishOfflineGame('ended')
    if (!this.scoringGroupGame) return null
    return this.endGroupGame('ended')
  }

  /** The scorer's phone ends the group's game. Works offline: sent when back online. */
  private endGroupGame(source: PastSource): Game | null {
    const state = this.current()
    const game = state.game
    if (!game) return null
    const rev = state.rev + 1
    this.setServer({ ...state, game: null, rev })
    // Keep the note of unconfirmed changes, marked as ended: if the database
    // refuses (someone took over meanwhile), anything unsaved is still listed.
    const outbox = loadOutbox(this.id, this.store)
    saveOutbox(this.id, { base: outbox ? outbox.base : (this.confirmed?.game ?? null), mine: game, ended: true }, this.store)
    this.forgetLastSeen()
    this.backend.endGame(this.id, this.past(game, source), rev).catch((e: unknown) => {
      if (!isCode(e, 'permission-denied')) this.report(e)
    })
    return game
  }

  /**
   * A game started offline that hasn't reached the group yet ends: it goes
   * straight to Past Games and never becomes the group's game in progress
   * (SPEC 5.7). With no connection, it's sent when the phone is back online.
   */
  private finishOfflineGame(source: PastSource): Game | null {
    const off = this.offlineGame
    if (!off) return null
    this.setOffline(null)
    if (off.game.entries.length > 0) this.backend.addPastGame(this.id, this.past(off.game, source)).catch(this.report)
    return off.game
  }

  /**
   * Auto-end (SPEC 5.1): a game with no activity for 24 hours ends by itself.
   * - A game started offline, or the group's game on the scorer's phone: by
   *   this phone's own records of the last change, so it works offline.
   * - Any other phone, online: when the database says the game hasn't
   *   changed for 24 hours (e.g. the scorer's phone died). The security
   *   rules check that with the database's own clock; if they refuse, nothing changes.
   */
  private checkAutoEnd() {
    const now = this.now()
    const off = this.offlineGame
    if (off && now - off.scorer.lastActive >= AUTO_END_AFTER_MS) {
      this.finishOfflineGame('auto-ended')
      this.note('Game ended automatically', autoEndNote(off.game))
    }
    const state = this.server
    if (!state?.game || !this.snap.myId) return
    if (this.scoringGroupGame) {
      if (!staleForScorer(state, now)) return
      const game = this.endGroupGame('auto-ended')
      if (game) this.note('Game ended automatically', autoEndNote(game))
      return
    }
    const confirmed = this.confirmed
    if (!this.connected || !confirmed?.game || !staleForAnyone(confirmed, now)) return
    if (this.autoEndTried.has(confirmed.rev)) return
    this.autoEndTried.add(confirmed.rev)
    const game = confirmed.game
    // Once it's ended, this phone says so (see checkLastSeen: it saw this game in progress).
    this.backend.endGame(this.id, this.past(game, 'auto-ended'), confirmed.rev + 1).catch(() => {
      // Refused: the game changed after all, or another phone ended it first. Nothing changes.
      this.autoEndRefused.add(confirmed.rev)
      this.claimOfflineGame()
    })
  }

  /**
   * Remembers which night's game this phone last saw in progress. If it's
   * gone the next time the app opens because it was ended automatically,
   * this phone says so too (SPEC 5.1).
   */
  private checkLastSeen(state: GroupState) {
    const seen = this.lastSeenDate
    const date = state.game?.date ?? null
    if (date && date === seen) return
    if (date) {
      this.lastSeenDate = date
      saveLastSeenGame(this.id, { pastId: '', date }, this.store)
    } else {
      this.forgetLastSeen()
    }
    if (!seen) return
    this.backend.listPastGames(this.id).then(
      (past) => {
        const ended = past.find((p) => p.source === 'auto-ended' && p.game.date === seen)
        if (ended) this.note('Game ended automatically', autoEndNote(ended.game))
      },
      () => {},
    )
  }

  private forgetLastSeen() {
    this.lastSeenDate = null
    saveLastSeenGame(this.id, null, this.store)
  }

  /**
   * Back online with a game started offline (SPEC 5.7): if the group has no
   * game in progress, it becomes the group's game. If another phone started
   * a game meanwhile, it goes to Past Games, labeled "Started offline", so
   * it's never lost and never replaces the other game.
   */
  private claimOfflineGame() {
    const off = this.offlineGame
    const confirmed = this.confirmed
    if (!off || !this.connected || this.snap.sync !== 'synced' || !confirmed || !this.snap.myId) return
    // A stale game in the way is ended first (auto-end); then this one takes its place.
    if (confirmed.game && staleForAnyone(confirmed, this.now()) && !this.autoEndRefused.has(confirmed.rev)) return
    const game = off.game
    if (confirmed.game) {
      this.setOffline(null)
      if (game.entries.length === 0) return
      this.backend.addPastGame(this.id, this.past(game, 'started-offline')).catch(this.report)
      const who = confirmed.scorer?.name ?? 'Someone'
      this.note(
        'Saved to Past Games',
        `While this phone was offline, ${who} started another game. The game you started offline (${formatDate(game.date)}) was saved to Past Games, labeled “Started offline”.`,
      )
      return
    }
    const me: Scorer = { ...off.scorer, uid: this.snap.myId }
    const rev = confirmed.rev + 1
    this.offlineGame = null
    saveOfflineGame(this.id, null, this.store)
    this.setServer({ game, lastPlayers: game.players, scorer: me, rev, updatedAt: confirmed.updatedAt })
    this.remember(game, true)
    this.lastBeat = 0
    this.backend.startGame(this.id, game, null, me, rev).then(
      () => this.tick(true),
      (e: unknown) => {
        if (!isCode(e, 'permission-denied')) return this.report(e)
        // Another phone started a game at the same moment: keep this one in Past Games.
        if (game.entries.length > 0) this.backend.addPastGame(this.id, this.past(game, 'started-offline')).catch(this.report)
      },
    )
  }

  // ---- Player profiles (SPEC 5.11) ----

  /** Adds or changes a roster profile (any phone in the group). */
  saveProfile = (profile: Profile) => {
    const roster = this.snap.roster ?? []
    const others = roster.filter((p) => p.id !== profile.id)
    this.set({ roster: [...others, profile] })
    if (profile.id === this.snap.scorerProfileId) this.set({ scorerName: profile.name })
    this.backend.saveProfile(this.id, profile).catch(this.report)
  }

  /** Deletes a profile (the screens only offer it for someone who never played). */
  deleteProfile = (profileId: string) => {
    this.set({ roster: (this.snap.roster ?? []).filter((p) => p.id !== profileId) })
    this.backend.deleteProfile(this.id, profileId).catch(this.report)
  }

  /** "Who's scoring on this phone?" — a profile from the roster (SPEC 5.14). */
  setScorerProfile = (profileId: string) => {
    saveScorerProfile(this.id, profileId, this.store)
    const profile = this.snap.roster?.find((p) => p.id === profileId)
    if (profile) saveScorerName(profile.name, this.store)
    this.set({ scorerProfileId: profileId, scorerName: profile?.name ?? this.snap.scorerName })
  }

  /**
   * The scorer's name follows their profile (renamed → new name). A phone
   * that had a typed name from before profiles is linked to the profile with
   * that name.
   */
  private linkScorerProfile() {
    const roster = this.snap.roster ?? []
    const { scorerProfileId, scorerName } = this.snap
    const mine = scorerProfileId ? roster.find((p) => p.id === scorerProfileId) : undefined
    if (mine) {
      if (mine.name !== scorerName) {
        saveScorerName(mine.name, this.store)
        this.set({ scorerName: mine.name })
      }
      return
    }
    if (scorerProfileId || !scorerName) return
    const match = roster.find((p) => !p.archived && sameName(p.name, scorerName))
    if (match) {
      saveScorerProfile(this.id, match.id, this.store)
      this.set({ scorerProfileId: match.id, scorerName: match.name })
    }
  }

  /**
   * Converts games from before profiles (SPEC 5.11): every player gets a
   * roster profile, matched by name. Past games are updated by any phone;
   * the game in progress by the scorer's phone (it's the only one that may
   * change it). Says what was converted.
   */
  private async convert() {
    if (this.converting || !this.rosterSynced || !this.connected || this.snap.sync !== 'synced') return
    if (!this.confirmed || !this.snap.myId) return
    const currentNeeds = !!this.server?.game && needsConversion(this.server.game)
    if (this.pastConverted && !currentNeeds) return
    this.converting = true
    try {
      const items: ConversionItem<string | null>[] = []
      if (!this.pastConverted) {
        const past = await this.backend.listPastGames(this.id)
        past.sort((a, b) => a.game.date.localeCompare(b.game.date) || (a.savedAt ?? 0) - (b.savedAt ?? 0))
        items.push(...past.map((p) => ({ key: p.id, game: p.game })))
      }
      if (this.stopped) return
      // The game in progress as it is now (it may have changed while past games were loading).
      const current = this.server?.game
      if (current) items.push({ key: null, game: current })
      const plan = planConversion(this.snap.roster ?? [], items)
      const scoring = this.scoringGroupGame
      const written = plan.games.filter((g) => g.key !== null || scoring)
      for (const profile of plan.profiles) this.saveProfile(profile)
      for (const { key, game } of written) {
        if (key === null) this.saveGame(game)
        else this.backend.updatePastGame(this.id, key, game).catch(this.report)
      }
      this.pastConverted = true
      const message = describeConversion({ ...plan, games: written })
      if (message && (plan.profiles.length > 0 || written.length > 0)) this.note('Player profiles', message)
    } catch (e) {
      this.report(e)
    } finally {
      this.converting = false
    }
  }

  // ---- The bump celebration list (SPEC 5.8) ----

  /**
   * A group with an empty list (straight from the database, not just the copy
   * on this phone) gets the starting phrases. They have fixed IDs, so two
   * phones doing it at once make the same items.
   */
  private seedCelebrations(items: CelebrationItem[]) {
    if (this.seeded || items.length > 0) return
    this.seeded = true
    for (const item of STARTER_PHRASES) this.saveCelebration(item)
  }

  /** Adds or changes a phrase or clip (any phone in the group). */
  saveCelebration = (item: CelebrationItem) => {
    const others = (this.snap.celebrations ?? []).filter((c) => c.id !== item.id)
    this.set({ celebrations: sortItems([...others, item]) })
    this.backend.saveCelebration(this.id, item).catch(this.report)
  }

  /** Deletes a phrase or clip. The screens never delete the last one. */
  deleteCelebration = (itemId: string) => {
    this.set({ celebrations: (this.snap.celebrations ?? []).filter((c) => c.id !== itemId) })
    this.backend.deleteCelebration(this.id, itemId).catch(this.report)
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
    const before = this.snap.state?.game ?? null
    const off = this.offlineGame
    if (off) {
      const scorer = activeScorer(off.scorer, this.snap.scorerName ?? off.scorer.name, this.now())
      this.setOffline({ game, scorer })
      this.checkBump(before, true)
      return
    }
    const state = this.current()
    if (!state.scorer || !this.scoringGroupGame) return // only the scorer's phone changes the game
    const me = activeScorer(state.scorer, this.snap.scorerName ?? state.scorer.name, this.now())
    const next: GroupState = { game, lastPlayers: game.players, scorer: me, rev: state.rev + 1, updatedAt: state.updatedAt }
    this.setServer(next)
    this.checkBump(before, true)
    this.remember(game)
    this.backend.saveGame(this.id, game, me, next.rev).catch((e: unknown) => {
      // Refused: the outbox check lists what didn't save, once the database's copy arrives.
      if (!isCode(e, 'permission-denied')) this.report(e)
    })
  }

  /**
   * Starts a new game with this phone as its scorer; the old one is kept for
   * Past Games. With no connection and no game in progress, the game stays
   * on this phone until it's back online (SPEC 5.7).
   */
  startGame = (fresh: Game) => {
    const me = this.meAsNewScorer()
    if (!me) return
    const online = this.connected
    const game: Game = online ? fresh : { ...fresh, startedOffline: true }
    // Replacing a game started offline: keep it for Past Games (if anything was recorded).
    if (this.offlineGame) this.finishOfflineGame('replaced')
    const state = this.current()
    if (!online && !state.game) {
      this.setOffline({ game, scorer: me })
      return
    }
    const keep = gameToKeep(state.game)
    const rev = state.rev + 1
    this.setServer({ game, lastPlayers: game.players, scorer: me, rev, updatedAt: state.updatedAt })
    this.remember(game, true)
    this.lastBeat = 0
    this.backend.startGame(this.id, game, keep, me, rev).then(() => this.tick(true), this.report)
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
    if (!isMe(state.scorer, me.uid)) this.setServer({ ...state, scorer: me, rev: state.rev + 1 })
    this.lastBeat = this.now()
    return 'ok'
  }

  discardGame = () => {
    if (this.offlineGame) {
      this.setOffline(null)
      return
    }
    const state = this.current()
    const rev = state.rev + 1
    this.setServer({ ...state, game: null, rev })
    saveOutbox(this.id, null, this.store)
    this.backend.discardGame(this.id, rev).catch(this.report)
  }

  rename = (name: string) => {
    this.set({ info: { ...this.snap.info, name } })
    this.backend.renameGroup(this.id, name).catch(this.report)
  }

  /** The group's past games, Trash included. */
  listPastGames = (): Promise<PastGame[]> => this.backend.listPastGames(this.id)

  /**
   * Deletes a past game: it moves to the Trash for everyone, out of history,
   * stats and "Who owes what", and can be restored for 30 days (SPEC 5.7).
   */
  deletePastGame = (pastId: string) => this.setTrashed(pastId, true)

  /** Takes a past game back out of the Trash. */
  restorePastGame = (pastId: string) => this.setTrashed(pastId, false)

  private setTrashed(pastId: string, trashed: boolean) {
    const deletedAt = trashed ? this.now() : null
    this.set({ past: (this.snap.past ?? []).map((p) => (p.id === pastId ? { ...p, deletedAt } : p)) })
    this.backend.trashPastGame(this.id, pastId, trashed).catch(this.report)
  }

  /** Games in the Trash for 30 days are deleted for good (by whichever phone sees it first). */
  private purgeTrash(past: PastGame[]) {
    const now = this.now()
    for (const p of past) {
      if (p.deletedAt == null || now - p.deletedAt < TRASH_MS || this.purged.has(p.id)) continue
      this.purged.add(p.id)
      this.backend.deletePastGame(this.id, p.id).catch(() => {})
    }
  }

  /**
   * Changes a past game: only payments can be recorded on past games (SPEC
   * 5.7); the screens call the engine's addLatePayment / editLatePayment /
   * removeLatePayment. Any phone in the group, with a connection. Gives a
   * problem in plain English, or null when it's saved.
   */
  changePastGame = async (pastId: string, change: (game: Game) => Game): Promise<string | null> => {
    try {
      await this.backend.changePastGame(this.id, pastId, change)
      return null
    } catch (e) {
      if (isCode(e, 'unavailable') || /offline/i.test(String((e as Error)?.message))) {
        return 'Recording a payment on a past game needs a connection. Try again when you’re back online.'
      }
      return explainError(e)
    }
  }

  // ---- Invites and the member list (SPEC 5.13) ----

  /**
   * "Make a new invite link": a new code that works from now on; the old
   * link and code stop working for joining. Phones already in the group
   * aren't affected. Needs a connection.
   */
  newInvite = async (): Promise<NewInviteResult> => {
    try {
      const code = await this.backend.newInvite(this.id)
      this.set({ inviteCode: code, info: { ...this.snap.info, inviteChanged: true } })
      return { ok: true, code }
    } catch (e) {
      if (isCode(e, 'unavailable') || /offline/i.test(String((e as Error)?.message))) return { ok: false, reason: 'offline' }
      this.report(e)
      return { ok: false, reason: 'error' }
    }
  }

  /** Leave this group on this phone: off the member list (when it can be reached) and forgotten here. */
  leave = () => {
    saveMemberFlag(this.id, false, this.store)
    this.backend.leaveGroup(this.id).catch(() => {})
  }

  // Backups leave out games in the Trash (they're deleted).
  loadData = async (): Promise<AllData> =>
    groupBackupData(
      this.current(),
      (await this.backend.listPastGames(this.id)).filter((p) => p.deletedAt == null),
      this.snap.roster ?? [],
      this.snap.celebrations ?? [],
    )

  planImport = async (data: AllData): Promise<ImportPlan> =>
    planImport(
      data,
      this.current(),
      await this.backend.listPastGames(this.id),
      this.snap.roster ?? [],
      this.snap.celebrations ?? [],
    )

  applyImport = (plan: ImportPlan) => {
    const state = this.current()
    const rev = plan.setGame || plan.setLastPlayers ? state.rev + 1 : state.rev
    let me: Scorer | null = null
    if (plan.setGame) {
      me = this.meAsNewScorer()
      if (!me) return
      this.setServer({ game: plan.setGame, lastPlayers: plan.setGame.players, scorer: me, rev, updatedAt: state.updatedAt })
      this.remember(plan.setGame, true)
    }
    if (plan.addProfiles?.length) {
      const known = new Set((this.snap.roster ?? []).map((p) => p.id))
      this.set({ roster: [...(this.snap.roster ?? []), ...plan.addProfiles.filter((p) => !known.has(p.id))] })
    }
    if (plan.addCelebrations?.length) {
      const known = new Set((this.snap.celebrations ?? []).map((c) => c.id))
      const added = plan.addCelebrations.filter((c) => !known.has(c.id))
      this.set({ celebrations: sortItems([...(this.snap.celebrations ?? []), ...added]) })
    }
    // Imported games from before profiles are converted next.
    this.pastConverted = false
    this.backend.applyImport(this.id, plan, me, rev).then(() => void this.convert(), this.report)
  }
}
