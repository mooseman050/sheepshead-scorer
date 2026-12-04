// The real shared database: Firebase Firestore (SPEC 2, 4).
//
// Where things are kept in the database:
//   groups/{groupId}                     name, practice (yes/no), createdAt
//   groups/{groupId}/state/current       game (the game in progress, or null),
//                                        scorer (who's scoring it: phone ID,
//                                        name, since, lastActive),
//                                        rev (version number: each change is +1),
//                                        lastPlayers, updatedAt
//   groups/{groupId}/presence/scorer     uid, lastSeen: the scorer's phone checks
//                                        in about every 30 seconds while online
//   groups/{groupId}/pastGames/{id}      game, savedAt, source
// Who may read and write what is set by the security rules in firestore.rules.
//
// Offline: Firestore keeps a copy of everything on the phone (in IndexedDB,
// the browser's built-in database). Changes made with no signal show at once
// and are sent when the phone is back online.
import { initializeApp } from 'firebase/app'
import {
  browserLocalPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
  signInAnonymously,
  type Auth,
} from 'firebase/auth'
import {
  collection,
  connectFirestoreEmulator,
  doc,
  type DocumentSnapshot,
  type Firestore,
  getDoc,
  getDocs,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { isGame, isPlayerList } from '../storage'
import { isScorerRecord, scorerChanged } from './scorer'
import type { GroupBackend, GroupInfo, GroupState, PastGame, Presence, SyncStatus } from './types'

/**
 * The web settings from the Firebase console (Project settings → Your apps).
 * These aren't secret: every web app that uses Firebase ships them. What
 * protects the data is the security rules (firestore.rules).
 */
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyC5tskDzB-FseAHrhpD1Tm1H-kZAm_8Jys',
  authDomain: 'sheepshead-scorer.firebaseapp.com',
  projectId: 'sheepshead-scorer',
  storageBucket: 'sheepshead-scorer.firebasestorage.app',
  messagingSenderId: '309372708574',
  appId: '1:309372708574:web:8262e5aaa0369ec662844f',
}

/** How long to wait for the internet when creating a group, before giving up. */
const CREATE_TIMEOUT_MS = 15_000
/** How long to wait for the database to confirm a take-over, before saying there's no connection. */
const TAKE_OVER_TIMEOUT_MS = 10_000

function toInfo(snap: DocumentSnapshot): GroupInfo | null {
  if (!snap.exists()) return null
  const data = snap.data()
  return { name: typeof data.name === 'string' ? data.name : 'Group', practice: data.practice === true }
}

function toState(snap: DocumentSnapshot): GroupState {
  const data = snap.exists() ? snap.data() : {}
  return {
    game: isGame(data.game) ? data.game : null,
    lastPlayers: isPlayerList(data.lastPlayers) ? data.lastPlayers : null,
    scorer: isScorerRecord(data.scorer) ? data.scorer : null,
    rev: typeof data.rev === 'number' ? data.rev : 0,
  }
}

function toPresence(snap: DocumentSnapshot): Presence | null {
  if (!snap.exists()) return null
  // A check-in that's still on its way has no database time yet: estimate it.
  const data = snap.data({ serverTimestamps: 'estimate' })
  const lastSeen = data.lastSeen as { toMillis?: () => number } | undefined
  if (typeof data.uid !== 'string' || typeof lastSeen?.toMillis !== 'function') return null
  return { uid: data.uid, lastSeen: lastSeen.toMillis() }
}

function syncOf(snap: DocumentSnapshot): SyncStatus {
  if (snap.metadata.hasPendingWrites) return 'pending'
  return snap.metadata.fromCache ? 'offline' : 'synced'
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms)
    promise.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
}

export function createFirebaseBackend(): GroupBackend {
  let services: { auth: Auth; db: Firestore } | null = null
  let signingIn: Promise<string> | null = null

  /** Starts Firebase the first time it's needed. */
  function firebase() {
    if (!services) {
      const app = initializeApp(FIREBASE_CONFIG)
      services = {
        // Stay signed in on this phone (no account: "anonymous" sign-in).
        auth: initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] }),
        db: initializeFirestore(app, {
          // Keep a copy on the phone so the app works with no signal. Several
          // open tabs share it.
          localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
          // Leave out empty optional fields (like a game's next dealer) instead of failing.
          ignoreUndefinedProperties: true,
        }),
      }
      // While developing on a computer, ?emulator uses Firebase's local test
      // database instead of the real one. Left out of the published app.
      if (import.meta.env.DEV && new URLSearchParams(location.search).has('emulator')) {
        connectAuthEmulator(services.auth, 'http://127.0.0.1:9099', { disableWarnings: true })
        connectFirestoreEmulator(services.db, '127.0.0.1', 8085)
      }
    }
    return services
  }

  const groupRef = (id: string) => doc(firebase().db, 'groups', id)
  const stateRef = (id: string) => doc(firebase().db, 'groups', id, 'state', 'current')
  const pastRef = (id: string, pastId: string) => doc(firebase().db, 'groups', id, 'pastGames', pastId)
  const presenceRef = (id: string) => doc(firebase().db, 'groups', id, 'presence', 'scorer')

  const backend: GroupBackend = {
    signIn() {
      signingIn ??= (async () => {
        const { auth } = firebase()
        await auth.authStateReady() // signed in before? (works offline)
        if (!auth.currentUser) await signInAnonymously(auth) // first time: needs internet
        return auth.currentUser!.uid // this phone's ID
      })().catch((e: unknown) => {
        signingIn = null // try again next time
        throw e
      })
      return signingIn
    },

    async createGroup(id, info) {
      await backend.signIn()
      await withTimeout(
        setDoc(groupRef(id), { name: info.name, practice: info.practice, createdAt: serverTimestamp() }),
        CREATE_TIMEOUT_MS,
        'offline',
      )
    },

    async getGroupInfo(id) {
      await backend.signIn()
      return toInfo(await getDoc(groupRef(id)))
    },

    watchGroup(id, watcher) {
      let stopped = false
      const stops: (() => void)[] = []
      backend.signIn().then(
        () => {
          if (stopped) return
          const options = { includeMetadataChanges: true }
          stops.push(onSnapshot(groupRef(id), options, (snap) => watcher.info(toInfo(snap)), watcher.error))
          stops.push(
            onSnapshot(stateRef(id), options, (snap) => watcher.state(toState(snap), syncOf(snap)), watcher.error),
          )
          if (watcher.presence) {
            const presence = watcher.presence
            stops.push(onSnapshot(presenceRef(id), (snap) => presence(toPresence(snap)), watcher.error))
          }
        },
        (e: unknown) => {
          if (!stopped) watcher.error(e)
        },
      )
      return () => {
        stopped = true
        stops.forEach((stop) => stop())
      }
    },

    saveGame(id, game, scorer, rev) {
      // The security rules refuse this unless `rev` is one more than the
      // database's version and this phone is the scorer the database has, so
      // a change made on an out-of-date copy can never overwrite.
      return setDoc(stateRef(id), { game, lastPlayers: game.players, scorer, rev, updatedAt: serverTimestamp() })
    },

    startGame(id, fresh, keep: PastGame | null, scorer, rev) {
      // Both changes happen together, or neither does.
      const batch = writeBatch(firebase().db)
      if (keep) batch.set(pastRef(id, keep.id), { game: keep.game, savedAt: serverTimestamp(), source: 'replaced' })
      batch.set(stateRef(id), { game: fresh, lastPlayers: fresh.players, scorer, rev, updatedAt: serverTimestamp() })
      return batch.commit()
    },

    async takeOver(id, scorer, expectedUid) {
      await backend.signIn()
      // A transaction always reads from and writes to the database itself (never
      // the copy on the phone), so it fails with no connection. It only goes
      // through if the scorer is still the one this phone showed.
      await withTimeout(
        runTransaction(firebase().db, async (tx) => {
          const current = toState(await tx.get(stateRef(id)))
          if ((current.scorer?.uid ?? null) !== expectedUid) throw scorerChanged()
          tx.update(stateRef(id), { scorer, rev: current.rev + 1, updatedAt: serverTimestamp() })
          tx.set(presenceRef(id), { uid: scorer.uid, lastSeen: serverTimestamp() })
        }),
        TAKE_OVER_TIMEOUT_MS,
        'offline',
      )
    },

    beat(id, uid) {
      return setDoc(presenceRef(id), { uid, lastSeen: serverTimestamp() })
    },

    discardGame(id, rev) {
      return setDoc(
        stateRef(id),
        { game: null, rev, updatedAt: serverTimestamp() },
        { mergeFields: ['game', 'rev', 'updatedAt'] },
      )
    },

    renameGroup(id, name) {
      return updateDoc(groupRef(id), { name })
    },

    async listPastGames(id) {
      await backend.signIn()
      const snaps = await getDocs(collection(firebase().db, 'groups', id, 'pastGames'))
      const past: PastGame[] = []
      snaps.forEach((snap) => {
        const game: unknown = snap.data().game
        if (isGame(game)) past.push({ id: snap.id, game })
      })
      return past
    },

    applyImport(id, plan, scorer, rev) {
      const batch = writeBatch(firebase().db)
      for (const p of plan.addPast) {
        batch.set(pastRef(id, p.id), { game: p.game, savedAt: serverTimestamp(), source: 'imported' })
      }
      if (plan.setGame) {
        batch.set(stateRef(id), {
          game: plan.setGame,
          lastPlayers: plan.setGame.players,
          scorer,
          rev,
          updatedAt: serverTimestamp(),
        })
      } else if (plan.setLastPlayers) {
        batch.set(
          stateRef(id),
          { lastPlayers: plan.setLastPlayers, rev, updatedAt: serverTimestamp() },
          { mergeFields: ['lastPlayers', 'rev', 'updatedAt'] },
        )
      }
      return batch.commit()
    },
  }
  return backend
}
