// A pretend database that lives in memory, for tests (and for trying the app
// on a computer without Firebase). Several "phones" can watch the same one,
// like the real database. Data is copied in and out as JSON, the way it would
// travel to a real database, so a screen can never change saved data by accident.
//
// It follows the same scorer rules as the real database's security rules
// (stateWriteAllowed in scorer.ts): a refused change fails with
// "permission-denied" and nothing is changed.
import type { Game } from '../engine'
import { refused, stateWriteAllowed, type Scorer } from './scorer'
import type { GroupBackend, GroupInfo, GroupState, GroupWatcher, ImportPlan, PastGame } from './types'

interface StoredGroup {
  info: GroupInfo
  state: GroupState
  past: Map<string, Game>
}

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

export interface MemoryBackend extends GroupBackend {
  /** Pretend the internet is down: signIn and getGroupInfo fail. */
  offline: boolean
  /** This phone's ID. */
  readonly uid: string
  /** Another phone using the same pretend database. */
  otherPhone(uid: string): MemoryBackend
}

interface Shared {
  groups: Map<string, StoredGroup>
  watchers: Map<string, Set<GroupWatcher>>
}

export function createMemoryBackend(uid = 'phone-1'): MemoryBackend {
  return phoneOn({ groups: new Map(), watchers: new Map() }, uid)
}

function phoneOn(shared: Shared, uid: string): MemoryBackend {
  const { groups, watchers } = shared

  function group(id: string): StoredGroup {
    const g = groups.get(id)
    if (!g) throw new Error(`No group ${id}`)
    return g
  }

  function notify(id: string) {
    const g = groups.get(id)
    for (const w of watchers.get(id) ?? []) {
      w.info(g ? copy(g.info) : null)
      if (g) w.state(copy(g.state), 'synced')
    }
  }

  function change(id: string, update: (g: StoredGroup) => void): Promise<void> {
    try {
      update(group(id))
    } catch (e) {
      return Promise.reject(e)
    }
    notify(id)
    return Promise.resolve()
  }

  /** Changes the game in progress, if the scorer rules allow it. */
  function changeState(g: StoredGroup, next: GroupState) {
    if (!stateWriteAllowed(g.state, next, uid)) throw refused()
    g.state = copy(next)
  }

  const backend: MemoryBackend = {
    offline: false,
    uid,

    otherPhone(other) {
      return phoneOn(shared, other)
    },

    async signIn() {
      if (backend.offline) throw new Error('offline')
      return uid
    },

    async createGroup(id, info) {
      if (backend.offline) throw new Error('offline')
      if (groups.has(id)) throw new Error('That group already exists')
      groups.set(id, {
        info: copy(info),
        state: { game: null, lastPlayers: null, scorer: null },
        past: new Map(),
      })
    },

    async getGroupInfo(id) {
      if (backend.offline) throw new Error('offline')
      const g = groups.get(id)
      return g ? copy(g.info) : null
    },

    watchGroup(id, watcher) {
      if (!watchers.has(id)) watchers.set(id, new Set())
      watchers.get(id)!.add(watcher)
      const g = groups.get(id)
      watcher.info(g ? copy(g.info) : null)
      if (g) watcher.state(copy(g.state), 'synced')
      return () => void watchers.get(id)?.delete(watcher)
    },

    saveGame(id, game, scorer: Scorer) {
      return change(id, (g) => changeState(g, { game, lastPlayers: game.players, scorer }))
    },

    startGame(id, fresh, keep: PastGame | null, scorer: Scorer) {
      return change(id, (g) => {
        changeState(g, { game: fresh, lastPlayers: fresh.players, scorer })
        if (keep) g.past.set(keep.id, copy(keep.game))
      })
    },

    setScorer(id, scorer) {
      return change(id, (g) => changeState(g, { ...g.state, scorer }))
    },

    discardGame(id) {
      return change(id, (g) => changeState(g, { ...g.state, game: null }))
    },

    renameGroup(id, name) {
      return change(id, (g) => {
        g.info = { ...g.info, name }
      })
    },

    async listPastGames(id) {
      return [...group(id).past].map(([pastId, game]) => ({ id: pastId, game: copy(game) }))
    },

    applyImport(id, plan: ImportPlan, scorer) {
      return change(id, (g) => {
        if (plan.setGame) {
          changeState(g, { game: plan.setGame, lastPlayers: plan.setGame.players, scorer })
        } else if (plan.setLastPlayers) {
          changeState(g, { ...g.state, lastPlayers: plan.setLastPlayers })
        }
        for (const p of plan.addPast) g.past.set(p.id, copy(p.game))
      })
    },
  }
  return backend
}
