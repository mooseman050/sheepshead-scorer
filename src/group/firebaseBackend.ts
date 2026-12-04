// The real shared database: Firebase Firestore (SPEC 2, 4).
//
// Where things are kept in the database:
//   groups/{groupId}                     name, practice (yes/no), createdAt,
//                                        bumpCelebration (the group's on/off switch),
//                                        inviteChanged (yes once a new invite link was made)
//   groups/{groupId}/members/{phoneId}   code (the invite it joined with), joinedAt:
//                                        the member list; the security rules only
//                                        let in phones on it (SPEC 5.13)
//   groups/{groupId}/invite/current      code: the current invite code, after
//                                        "Make a new invite link" (members only)
//   invites/{code}                       groupId, createdAt: what a new invite code
//                                        leads to (anyone with the exact code)
//   groups/{groupId}/state/current       game (the game in progress, or null),
//                                        scorer (who's scoring it: phone ID,
//                                        name, since, lastActive),
//                                        rev (version number: each change is +1),
//                                        lastPlayers, updatedAt
//   groups/{groupId}/presence/scorer     uid, lastSeen: the scorer's phone checks
//                                        in about every 30 seconds while online
//   groups/{groupId}/pastGames/{id}      game, savedAt, source (ended, auto-ended,
//                                        replaced, imported, started-offline),
//                                        deletedAt (in the Trash since, or missing)
//   groups/{groupId}/roster/{profileId}  name, nickname, venmo, archived, guest, updatedAt
//   groups/{groupId}/celebrations/{id}   the bump celebration list (SPEC 5.8):
//                                        kind 'phrase' (text) or 'clip' (name,
//                                        audio as base64 text, durationMs),
//                                        createdAt, updatedAt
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
  deleteDoc,
  doc,
  type DocumentSnapshot,
  type Firestore,
  getDoc,
  getDocFromServer,
  getDocsFromCache,
  getDocsFromServer,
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
import { cleanItem, isCelebrationItem, type CelebrationItem } from '../celebration/items'
import type { Profile } from '../engine'
import { isGame, isPlayerList, isProfile } from '../storage'
import { makeGroupId } from './code'
import { isScorerRecord, scorerChanged } from './scorer'
import type { GroupBackend, GroupInfo, GroupState, MemberStatus, PastGame, PastSource, Presence, SyncStatus } from './types'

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
/** How long to wait for the past games list from the database before showing the copy on the phone. */
const LIST_TIMEOUT_MS = 5_000
/** How long to wait for the database to confirm a take-over, before saying there's no connection. */
const TAKE_OVER_TIMEOUT_MS = 10_000

function toInfo(snap: DocumentSnapshot): GroupInfo | null {
  if (!snap.exists()) return null
  const data = snap.data()
  return {
    name: typeof data.name === 'string' ? data.name : 'Group',
    practice: data.practice === true,
    bumpCelebration: data.bumpCelebration !== false,
    inviteChanged: data.inviteChanged === true,
  }
}

const errorCode = (e: unknown) => (e as { code?: string })?.code ?? ''

/** A database time as milliseconds (a change still on its way: an estimate), or null. */
function millis(value: unknown): number | null {
  const time = value as { toMillis?: () => number } | undefined
  return typeof time?.toMillis === 'function' ? time.toMillis() : null
}

function toState(snap: DocumentSnapshot): GroupState {
  const data = snap.exists() ? snap.data({ serverTimestamps: 'estimate' }) : {}
  return {
    game: isGame(data.game) ? data.game : null,
    lastPlayers: isPlayerList(data.lastPlayers) ? data.lastPlayers : null,
    scorer: isScorerRecord(data.scorer) ? data.scorer : null,
    rev: typeof data.rev === 'number' ? data.rev : 0,
    updatedAt: millis(data.updatedAt),
  }
}

const PAST_SOURCES: PastSource[] = ['ended', 'auto-ended', 'replaced', 'imported', 'started-offline']

/** A past game record from the database, or null if it isn't one. */
function toPast(snap: DocumentSnapshot): PastGame | null {
  const data = snap.data({ serverTimestamps: 'estimate' })
  if (!data || !isGame(data.game)) return null
  const source = PAST_SOURCES.find((s) => s === data.source)
  return { id: snap.id, game: data.game, source, savedAt: millis(data.savedAt), deletedAt: millis(data.deletedAt) }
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
  const pastGamesRef = (id: string) => collection(firebase().db, 'groups', id, 'pastGames')
  const memberRef = (id: string, uid: string) => doc(firebase().db, 'groups', id, 'members', uid)
  const currentInviteRef = (id: string) => doc(firebase().db, 'groups', id, 'invite', 'current')
  const inviteRef = (code: string) => doc(firebase().db, 'invites', code)
  const rosterRef = (id: string) => collection(firebase().db, 'groups', id, 'roster')
  const profileRef = (id: string, profileId: string) => doc(firebase().db, 'groups', id, 'roster', profileId)
  const celebrationsRef = (id: string) => collection(firebase().db, 'groups', id, 'celebrations')
  const celebrationRef = (id: string, itemId: string) => doc(firebase().db, 'groups', id, 'celebrations', itemId)
  const celebrationDoc = (item: CelebrationItem) => {
    const { id: _id, ...fields } = cleanItem(item)
    return { ...fields, updatedAt: serverTimestamp() }
  }
  const profileDoc = (profile: Profile) => {
    const { name, nickname, venmo, archived } = profile
    return { name, nickname, venmo, archived, guest: profile.guest === true, updatedAt: serverTimestamp() }
  }
  const pastDoc = (past: PastGame, source?: PastSource) => ({
    game: past.game,
    savedAt: serverTimestamp(),
    source: source ?? past.source ?? 'ended',
  })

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
      // The phone that made the group is its first member.
      await backend.joinGroup(id, id)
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
            onSnapshot(stateRef(id), options, (snap) => watcher.state(toState(snap), syncOf(snap), !snap.metadata.fromCache), watcher.error),
          )
          if (watcher.presence) {
            const presence = watcher.presence
            stops.push(onSnapshot(presenceRef(id), (snap) => presence(toPresence(snap)), watcher.error))
          }
          if (watcher.roster) {
            const roster = watcher.roster
            stops.push(
              onSnapshot(
                rosterRef(id),
                options,
                (snap) => {
                  const profiles: Profile[] = []
                  snap.forEach((d) => {
                    const p = { id: d.id, ...d.data() }
                    if (!isProfile(p)) return
                    const profile: Profile = { id: p.id, name: p.name, nickname: p.nickname, venmo: p.venmo, archived: p.archived }
                    if (p.guest) profile.guest = true
                    profiles.push(profile)
                  })
                  roster(profiles, !snap.metadata.fromCache)
                },
                watcher.error,
              ),
            )
          }
          if (watcher.past) {
            const past = watcher.past
            stops.push(
              onSnapshot(
                pastGamesRef(id),
                options,
                (snap) => {
                  const list: PastGame[] = []
                  snap.forEach((d) => {
                    const p = toPast(d)
                    if (p) list.push(p)
                  })
                  past(list, !snap.metadata.fromCache)
                },
                watcher.error,
              ),
            )
          }
          if (watcher.invite) {
            const invite = watcher.invite
            stops.push(
              onSnapshot(
                currentInviteRef(id),
                (snap) => {
                  const code: unknown = snap.data()?.code
                  invite(typeof code === 'string' ? code : null)
                },
                // Before the new security rules (or before any new link), there's nothing to read.
                () => invite(null),
              ),
            )
          }
          if (watcher.celebrations) {
            const celebrations = watcher.celebrations
            stops.push(
              onSnapshot(
                celebrationsRef(id),
                options,
                (snap) => {
                  const items: CelebrationItem[] = []
                  snap.forEach((d) => {
                    const item = { id: d.id, ...d.data() }
                    if (isCelebrationItem(item)) items.push(cleanItem(item))
                  })
                  celebrations(items, !snap.metadata.fromCache)
                },
                watcher.error,
              ),
            )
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
      if (keep) batch.set(pastRef(id, keep.id), pastDoc(keep, 'replaced'))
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

    endGame(id, past, rev) {
      // Both changes happen together, or neither does: if the database
      // refuses to end it (someone else took over, or it isn't 24 hours old
      // yet), it isn't added to Past Games either.
      const batch = writeBatch(firebase().db)
      batch.set(pastRef(id, past.id), pastDoc(past))
      batch.set(stateRef(id), { game: null, rev, updatedAt: serverTimestamp() }, { mergeFields: ['game', 'rev', 'updatedAt'] })
      return batch.commit()
    },

    addPastGame(id, past) {
      return setDoc(pastRef(id, past.id), pastDoc(past))
    },

    updatePastGame(id, pastId, game) {
      return setDoc(pastRef(id, pastId), { game }, { mergeFields: ['game'] })
    },

    async changePastGame(id, pastId, change) {
      await backend.signIn()
      // A transaction reads the game as the database has it right now, so two
      // phones recording payments at once never lose one. Needs a connection.
      await withTimeout(
        runTransaction(firebase().db, async (tx) => {
          const snap = await tx.get(pastRef(id, pastId))
          const past = snap.exists() ? toPast(snap) : null
          if (!past) throw Object.assign(new Error('That past game is gone'), { code: 'not-found' })
          tx.update(pastRef(id, pastId), { game: change(past.game) })
        }),
        TAKE_OVER_TIMEOUT_MS,
        'offline',
      )
    },

    trashPastGame(id, pastId, trashed) {
      return updateDoc(pastRef(id, pastId), { deletedAt: trashed ? serverTimestamp() : null })
    },

    deletePastGame(id, pastId) {
      return deleteDoc(pastRef(id, pastId))
    },

    async lookupInvite(code) {
      await backend.signIn()
      // A code from "Make a new invite link"?
      const invite = await getDoc(inviteRef(code)).catch((e: unknown) => {
        // The old security rules have no invites: treat it as "not one of those".
        if (errorCode(e) === 'permission-denied') return null
        throw e
      })
      const target: unknown = invite?.exists() ? invite.data().groupId : null
      if (typeof target === 'string') {
        const info = toInfo(await getDoc(groupRef(target)))
        return info ? { kind: 'found', groupId: target, info } : { kind: 'none' }
      }
      // Otherwise the group's own ID, which works until someone makes a new link.
      const info = toInfo(await getDoc(groupRef(code)))
      if (!info) return { kind: 'none' }
      return info.inviteChanged ? { kind: 'replaced' } : { kind: 'found', groupId: code, info }
    },

    async joinGroup(id, code) {
      const uid = await backend.signIn()
      const mine = await getDocFromServer(memberRef(id, uid)).catch(() => null)
      if (mine?.exists()) return
      await withTimeout(setDoc(memberRef(id, uid), { code, joinedAt: serverTimestamp() }), CREATE_TIMEOUT_MS, 'offline')
    },

    async ensureMember(id): Promise<MemberStatus> {
      const uid = await backend.signIn()
      try {
        const mine = await withTimeout(getDocFromServer(memberRef(id, uid)), LIST_TIMEOUT_MS, 'offline')
        if (mine.exists()) return 'member'
      } catch (e) {
        // Offline, or the old security rules (no member list yet): try again next time.
        if (errorCode(e) !== 'permission-denied') return 'unknown'
      }
      try {
        // A phone that joined before the member list: add itself with the group's ID.
        await withTimeout(setDoc(memberRef(id, uid), { code: id, joinedAt: serverTimestamp() }), LIST_TIMEOUT_MS, 'offline')
        return 'member'
      } catch (e) {
        if (errorCode(e) !== 'permission-denied') return 'unknown'
        const group = await getDocFromServer(groupRef(id)).catch(() => null)
        return group && toInfo(group)?.inviteChanged ? 'locked' : 'unknown'
      }
    },

    async newInvite(id) {
      await backend.signIn()
      const code = makeGroupId()
      // A transaction, so two phones doing it at once never leave two working links.
      await withTimeout(
        runTransaction(firebase().db, async (tx) => {
          const group = toInfo(await tx.get(groupRef(id)))
          const current: unknown = (await tx.get(currentInviteRef(id))).data()?.code
          const old = typeof current === 'string' ? current : null
          tx.set(inviteRef(code), { groupId: id, createdAt: serverTimestamp() })
          if (old && old !== id) tx.delete(inviteRef(old))
          tx.set(currentInviteRef(id), { code, changedAt: serverTimestamp() })
          if (!group?.inviteChanged) tx.update(groupRef(id), { inviteChanged: true })
        }),
        TAKE_OVER_TIMEOUT_MS,
        'offline',
      )
      return code
    },

    async leaveGroup(id) {
      const uid = await backend.signIn()
      await deleteDoc(memberRef(id, uid))
    },

    saveProfile(id, profile) {
      return setDoc(profileRef(id, profile.id), profileDoc(profile))
    },

    deleteProfile(id, profileId) {
      return deleteDoc(profileRef(id, profileId))
    },

    saveCelebration(id, item) {
      return setDoc(celebrationRef(id, item.id), celebrationDoc(item))
    },

    deleteCelebration(id, itemId) {
      return deleteDoc(celebrationRef(id, itemId))
    },

    renameGroup(id, name) {
      return updateDoc(groupRef(id), { name })
    },

    setBumpCelebration(id, on) {
      return updateDoc(groupRef(id), { bumpCelebration: on })
    },

    async listPastGames(id) {
      await backend.signIn()
      // Straight from the database, or (no answer within a few seconds, or
      // offline) the copy on this phone, so the list never hangs on "Loading…".
      const ref = collection(firebase().db, 'groups', id, 'pastGames')
      const snaps = await withTimeout(getDocsFromServer(ref), LIST_TIMEOUT_MS, 'offline').catch(() => getDocsFromCache(ref))
      const past: PastGame[] = []
      snaps.forEach((snap) => {
        const p = toPast(snap)
        if (p) past.push(p)
      })
      return past
    },

    applyImport(id, plan, scorer, rev) {
      const batch = writeBatch(firebase().db)
      for (const p of plan.addPast) {
        batch.set(pastRef(id, p.id), pastDoc(p, 'imported'))
      }
      for (const profile of plan.addProfiles ?? []) {
        batch.set(profileRef(id, profile.id), profileDoc(profile))
      }
      for (const item of plan.addCelebrations ?? []) {
        batch.set(celebrationRef(id, item.id), celebrationDoc(item))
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
