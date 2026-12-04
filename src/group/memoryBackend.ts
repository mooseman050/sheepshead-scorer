// A pretend database that lives in memory, for tests (and for trying the app
// on a computer without Firebase). Several "phones" can watch the same one,
// like the real database. Data is copied in and out as JSON, the way it would
// travel to a real database, so a screen can never change saved data by accident.
import type { Game } from '../engine'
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
}

export function createMemoryBackend(): MemoryBackend {
  const groups = new Map<string, StoredGroup>()
  const watchers = new Map<string, Set<GroupWatcher>>()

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

  const backend: MemoryBackend = {
    offline: false,

    async signIn() {
      if (backend.offline) throw new Error('offline')
    },

    async createGroup(id, info) {
      if (backend.offline) throw new Error('offline')
      if (groups.has(id)) throw new Error('That group already exists')
      groups.set(id, { info: copy(info), state: { game: null, lastPlayers: null }, past: new Map() })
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

    saveGame(id, game) {
      return change(id, (g) => {
        g.state = { game: copy(game), lastPlayers: copy(game.players) }
      })
    },

    startGame(id, fresh, keep: PastGame | null) {
      return change(id, (g) => {
        if (keep) g.past.set(keep.id, copy(keep.game))
        g.state = { game: copy(fresh), lastPlayers: copy(fresh.players) }
      })
    },

    discardGame(id) {
      return change(id, (g) => {
        g.state = { ...g.state, game: null }
      })
    },

    renameGroup(id, name) {
      return change(id, (g) => {
        g.info = { ...g.info, name }
      })
    },

    async listPastGames(id) {
      return [...group(id).past].map(([pastId, game]) => ({ id: pastId, game: copy(game) }))
    },

    applyImport(id, plan: ImportPlan) {
      return change(id, (g) => {
        for (const p of plan.addPast) g.past.set(p.id, copy(p.game))
        if (plan.setGame) g.state = { game: copy(plan.setGame), lastPlayers: copy(plan.setGame.players) }
        else if (plan.setLastPlayers) g.state = { ...g.state, lastPlayers: copy(plan.setLastPlayers) }
      })
    },
  }
  return backend
}
