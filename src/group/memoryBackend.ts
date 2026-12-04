// A pretend database that lives in memory, for tests (and for trying the app
// on a computer without Firebase). Several "phones" can use the same one,
// like the real database. Data is copied in and out as JSON, the way it would
// travel to a real database, so a screen can never change saved data by accident.
//
// It behaves like Firestore where it matters for the scorer role (SPEC 5.14):
// - It follows the same rules as firestore.rules (stateWriteAllowed in
//   scorer.ts): a refused change fails with "permission-denied" and changes nothing.
// - A phone can go offline (`phone.offline = true`). Its changes then show on
//   that phone only and wait in a queue; it doesn't see other phones' changes.
//   Back online, the queue is sent in order, each change checked by the rules
//   against what the database has by then, and the phone gets the database's copy.
// - Taking over is a transaction: it fails when offline.
import { checkItem, type CelebrationItem } from '../celebration/items'
import type { Game, Profile } from '../engine'
import { makeGroupId } from './code'
import { refused, scorerChanged, stateWriteAllowed, unavailable, type Scorer } from './scorer'
import type {
  GroupBackend,
  GroupInfo,
  GroupState,
  GroupWatcher,
  ImportPlan,
  PastGame,
  PastSource,
  Presence,
  SyncStatus,
} from './types'

interface StoredPast {
  game: Game
  source?: PastSource
  savedAt: number
  deletedAt?: number | null
}

/** A past game can only be deleted for good this long after it went to the Trash (SPEC 5.7). */
const TRASH_MS = 30 * 24 * 60 * 60 * 1000

interface StoredGroup {
  info: GroupInfo
  state: GroupState
  presence: Presence | null
  past: Map<string, StoredPast>
  roster: Map<string, Profile>
  celebrations: Map<string, CelebrationItem>
  /** Phones on the member list (SPEC 5.13). */
  members: Set<string>
  /** The current invite code, once someone made a new link (before that, the group's ID). */
  inviteCode: string | null
}

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const copyGroup = (g: StoredGroup): StoredGroup => ({
  info: copy(g.info),
  state: copy(g.state),
  presence: copy(g.presence),
  past: new Map([...g.past].map(([k, v]) => [k, copy(v)])),
  roster: new Map([...g.roster].map(([k, v]) => [k, copy(v)])),
  celebrations: new Map([...g.celebrations].map(([k, v]) => [k, copy(v)])),
  members: new Set(g.members),
  inviteCode: g.inviteCode,
})

/** One change to a group. `check` = apply the rules (the database does; a phone's own offline copy doesn't). */
type Change = (g: StoredGroup, check: boolean) => void

export interface MemoryBackend extends GroupBackend {
  /**
   * Pretend this phone has no internet: joining and creating fail, changes
   * wait in a queue, and other phones' changes aren't seen. Setting it back
   * to false sends the queue.
   */
  offline: boolean
  /** This phone's ID. */
  readonly uid: string
  /** Another phone using the same pretend database. */
  otherPhone(uid: string): MemoryBackend
  /** The database's clock (tests can move it forward). */
  clock: { now: number | null }
}

interface Shared {
  groups: Map<string, StoredGroup>
  /** Invite codes made with "Make a new invite link": code → group ID. */
  invites: Map<string, string>
  watchers: Map<string, Set<{ phone: Phone; watcher: GroupWatcher }>>
  clock: { now: number | null }
}

interface Phone {
  uid: string
  isOffline: boolean
  /** The database's data as this phone last saw it (while offline). */
  cache: Map<string, StoredGroup>
  queue: { id: string; change: Change; resolve: () => void; reject: (e: unknown) => void }[]
}

export function createMemoryBackend(uid = 'phone-1'): MemoryBackend {
  return phoneOn({ groups: new Map(), invites: new Map(), watchers: new Map(), clock: { now: null } }, uid)
}

function phoneOn(shared: Shared, uid: string): MemoryBackend {
  const { groups, watchers, invites } = shared
  const me: Phone = { uid, isOffline: false, cache: new Map(), queue: [] }
  const now = () => shared.clock.now ?? Date.now()

  function group(id: string): StoredGroup {
    const g = groups.get(id)
    if (!g) throw new Error(`No group ${id}`)
    return g
  }

  /** What this phone sees: the database, or (offline) its old copy plus its own waiting changes. */
  function view(id: string): StoredGroup | undefined {
    if (!me.isOffline) return groups.get(id)
    const cached = me.cache.get(id)
    if (!cached) return undefined
    const local = copyGroup(cached)
    for (const q of me.queue) {
      if (q.id !== id) continue
      try {
        q.change(local, false)
      } catch {
        // a change that can't even apply locally is just skipped here
      }
    }
    return local
  }

  /**
   * The database only lets in phones on the member list. A phone that joined
   * before the list existed adds itself (ensureMember) with the group's ID,
   * which works until someone makes a new invite link; that's treated the
   * same here.
   */
  function allowed(g: StoredGroup, phone: Phone = me): boolean {
    return g.members.has(phone.uid) || !g.info.inviteChanged
  }

  function send(w: GroupWatcher, g: StoredGroup | undefined, sync: SyncStatus, phone: Phone = me) {
    if (g && !allowed(g, phone)) {
      w.error(refused())
      return
    }
    w.info(g ? copy(g.info) : null)
    if (g) {
      w.past?.(
        [...g.past].map(([id, p]) => ({ id, game: copy(p.game), source: p.source, savedAt: p.savedAt, deletedAt: p.deletedAt ?? null })),
        sync === 'synced',
      )
      w.invite?.(g.inviteCode)
      w.state(copy(g.state), sync, sync === 'synced')
      w.presence?.(copy(g.presence))
      w.roster?.([...g.roster.values()].map(copy), sync === 'synced')
      w.celebrations?.([...g.celebrations.values()].map(copy), sync === 'synced')
    }
  }

  /** Tells every online phone watching the group about the database's latest copy. */
  function notifyAll(id: string) {
    for (const { phone, watcher } of watchers.get(id) ?? []) {
      if (!phone.isOffline) send(watcher, groups.get(id), 'synced', phone)
    }
  }

  /** Tells this phone's own watchers what it sees now (offline: its own copy). */
  function notifyMe(id: string) {
    const waiting = me.queue.some((q) => q.id === id)
    for (const { phone, watcher } of watchers.get(id) ?? []) {
      if (phone === me) send(watcher, view(id), me.isOffline ? (waiting ? 'pending' : 'offline') : 'synced')
    }
  }

  /** Makes a change: at once when online; offline, it waits in the queue (and shows on this phone). */
  function write(id: string, change: Change): Promise<void> {
    if (me.isOffline) {
      return new Promise((resolve, reject) => {
        me.queue.push({ id, change, resolve, reject })
        notifyMe(id)
      })
    }
    try {
      change(group(id), true)
    } catch (e) {
      return Promise.reject(e)
    }
    notifyAll(id)
    return Promise.resolve()
  }

  /** Changes the game in progress, checked by the scorer rules. */
  function changeState(g: StoredGroup, next: GroupState, check: boolean) {
    if (check && !stateWriteAllowed(g.state, next, uid, now())) throw refused()
    g.state = { ...copy(next), updatedAt: now() }
  }

  function putPast(g: StoredGroup, past: PastGame, source?: PastSource) {
    g.past.set(past.id, { game: copy(past.game), source: source ?? past.source, savedAt: now() })
  }

  function setPresence(g: StoredGroup, check: boolean) {
    if (check && g.state.scorer?.uid !== uid) throw refused()
    g.presence = { uid, lastSeen: now() }
  }

  /** Back online: send the waiting changes in order, each checked against the database as it is by then. */
  function reconnect() {
    me.isOffline = false
    const queue = me.queue
    me.queue = []
    me.cache.clear()
    const touched = new Set<string>()
    for (const q of queue) {
      touched.add(q.id)
      try {
        q.change(group(q.id), true)
        q.resolve()
      } catch (e) {
        q.reject(e)
      }
    }
    for (const id of new Set([...touched, ...watchers.keys()])) notifyAll(id)
  }

  const backend: MemoryBackend = {
    get offline() {
      return me.isOffline
    },
    set offline(value: boolean) {
      if (value === me.isOffline) return
      if (value) {
        me.isOffline = true
        for (const [id, g] of groups) me.cache.set(id, copyGroup(g))
        for (const id of watchers.keys()) notifyMe(id)
      } else {
        reconnect()
      }
    },
    uid,
    clock: shared.clock,

    otherPhone(other) {
      return phoneOn(shared, other)
    },

    async signIn() {
      if (me.isOffline) throw unavailable()
      return uid
    },

    async createGroup(id, info) {
      if (me.isOffline) throw unavailable()
      if (groups.has(id)) throw new Error('That group already exists')
      groups.set(id, {
        info: copy(info),
        state: { game: null, lastPlayers: null, scorer: null, rev: 0, updatedAt: null },
        presence: null,
        past: new Map(),
        roster: new Map(),
        celebrations: new Map(),
        members: new Set([uid]),
        inviteCode: null,
      })
    },

    async getGroupInfo(id) {
      if (me.isOffline) throw unavailable()
      const g = groups.get(id)
      return g ? copy(g.info) : null
    },

    watchGroup(id, watcher) {
      if (!watchers.has(id)) watchers.set(id, new Set())
      const entry = { phone: me, watcher }
      watchers.get(id)!.add(entry)
      send(watcher, view(id), me.isOffline ? 'offline' : 'synced')
      return () => void watchers.get(id)?.delete(entry)
    },

    saveGame(id, game, scorer: Scorer, rev) {
      return write(id, (g, check) => changeState(g, { game, lastPlayers: game.players, scorer, rev }, check))
    },

    startGame(id, fresh, keep: PastGame | null, scorer: Scorer, rev) {
      // Both changes happen together, or neither does.
      return write(id, (g, check) => {
        changeState(g, { game: fresh, lastPlayers: fresh.players, scorer, rev }, check)
        if (keep) putPast(g, keep, 'replaced')
      })
    },

    async takeOver(id, scorer, expectedUid) {
      // A transaction: always checked by the database, so it needs a connection.
      if (me.isOffline) throw unavailable()
      const g = group(id)
      if ((g.state.scorer?.uid ?? null) !== expectedUid) throw scorerChanged()
      changeState(g, { ...g.state, scorer, rev: g.state.rev + 1 }, true)
      setPresence(g, true)
      notifyAll(id)
    },

    beat(id) {
      return write(id, (g, check) => setPresence(g, check))
    },

    discardGame(id, rev) {
      return write(id, (g, check) => changeState(g, { ...g.state, game: null, rev }, check))
    },

    endGame(id, past, rev) {
      // Both changes happen together, or neither does.
      return write(id, (g, check) => {
        changeState(g, { ...g.state, game: null, rev }, check)
        putPast(g, past)
      })
    },

    addPastGame(id, past) {
      return write(id, (g) => putPast(g, past))
    },

    updatePastGame(id, pastId, game) {
      return write(id, (g) => {
        const old = g.past.get(pastId)
        if (old) g.past.set(pastId, { ...old, game: copy(game) })
      })
    },

    async changePastGame(id, pastId, change) {
      // A transaction: always checked by the database, so it needs a connection.
      if (me.isOffline) throw unavailable()
      const g = group(id)
      const old = g.past.get(pastId)
      if (!old || !allowed(g)) throw refused()
      g.past.set(pastId, { ...old, game: copy(change(copy(old.game))) })
      notifyAll(id)
    },

    trashPastGame(id, pastId, trashed) {
      return write(id, (g) => {
        const old = g.past.get(pastId)
        if (old) g.past.set(pastId, { ...old, deletedAt: trashed ? now() : null })
      })
    },

    deletePastGame(id, pastId) {
      // The same rule as firestore.rules: only 30 days after it went to the Trash.
      return write(id, (g, check) => {
        const old = g.past.get(pastId)
        if (check && old && !(old.deletedAt != null && now() - old.deletedAt >= TRASH_MS)) throw refused()
        g.past.delete(pastId)
      })
    },

    async lookupInvite(code) {
      if (me.isOffline) throw unavailable()
      const byInvite = invites.get(code)
      if (byInvite && groups.has(byInvite)) return { kind: 'found', groupId: byInvite, info: copy(group(byInvite).info) }
      const g = groups.get(code)
      if (!g) return { kind: 'none' }
      return g.info.inviteChanged ? { kind: 'replaced' } : { kind: 'found', groupId: code, info: copy(g.info) }
    },

    async joinGroup(id, code) {
      if (me.isOffline) throw unavailable()
      const g = group(id)
      if (g.members.has(uid)) return
      const ok = invites.get(code) === id || (code === id && !g.info.inviteChanged)
      if (!ok) throw refused()
      g.members.add(uid)
    },

    async ensureMember(id) {
      if (me.isOffline) return 'unknown'
      const g = groups.get(id)
      if (!g) return 'unknown'
      if (g.members.has(uid)) return 'member'
      if (g.info.inviteChanged) return 'locked'
      g.members.add(uid)
      return 'member'
    },

    async newInvite(id) {
      // A transaction: needs a connection.
      if (me.isOffline) throw unavailable()
      const g = group(id)
      if (!allowed(g)) throw refused()
      g.members.add(uid)
      let code = makeGroupId()
      while (invites.has(code) || groups.has(code)) code = makeGroupId()
      if (g.inviteCode) invites.delete(g.inviteCode)
      invites.set(code, id)
      g.inviteCode = code
      g.info = { ...g.info, inviteChanged: true }
      notifyAll(id)
      return code
    },

    async leaveGroup(id) {
      groups.get(id)?.members.delete(uid)
    },

    saveProfile(id, profile) {
      return write(id, (g) => void g.roster.set(profile.id, copy(profile)))
    },

    deleteProfile(id, profileId) {
      return write(id, (g) => void g.roster.delete(profileId))
    },

    saveCelebration(id, item) {
      // The same limits as the security rules.
      if (checkItem(item)) return Promise.reject(refused())
      return write(id, (g) => void g.celebrations.set(item.id, copy(item)))
    },

    deleteCelebration(id, itemId) {
      return write(id, (g) => void g.celebrations.delete(itemId))
    },

    renameGroup(id, name) {
      return write(id, (g) => {
        g.info = { ...g.info, name }
      })
    },

    setBumpCelebration(id, on) {
      return write(id, (g) => {
        g.info = { ...g.info, bumpCelebration: on }
      })
    },

    async listPastGames(id) {
      return [...(view(id) ?? group(id)).past].map(([pastId, p]) => ({
        id: pastId,
        game: copy(p.game),
        source: p.source,
        savedAt: p.savedAt,
        deletedAt: p.deletedAt ?? null,
      }))
    },

    applyImport(id, plan: ImportPlan, scorer, rev) {
      return write(id, (g, check) => {
        if (plan.setGame) {
          changeState(g, { game: plan.setGame, lastPlayers: plan.setGame.players, scorer, rev }, check)
        } else if (plan.setLastPlayers) {
          changeState(g, { ...g.state, lastPlayers: plan.setLastPlayers, rev }, check)
        }
        for (const p of plan.addPast) putPast(g, p, 'imported')
        for (const profile of plan.addProfiles ?? []) g.roster.set(profile.id, copy(profile))
        for (const item of plan.addCelebrations ?? []) g.celebrations.set(item.id, copy(item))
      })
    },
  }
  return backend
}
