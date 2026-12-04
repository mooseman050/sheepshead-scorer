// The top of the app: is this phone in a group? (SPEC 5.13)
// - Opened from an invite link (…/#join=CODE): the join screen.
// - Not in a group: the welcome screen (join with a link or code, or create a group).
// - In a group: the app, with the group's games kept live.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import App, { type GroupActions } from './App'
import { joinIdFromHash } from './group/code'
import { GroupSession } from './group/session'
import type { GroupBackend } from './group/types'
import { InGroupScreen } from './screens/InGroupScreen'
import { JoinScreen } from './screens/JoinScreen'
import { LockedScreen } from './screens/LockedScreen'
import { WelcomeScreen } from './screens/WelcomeScreen'
import {
  clearMembership,
  loadLegacyData,
  loadMembership,
  type Membership,
  saveMemberFlag,
  saveMembership,
} from './storage'

interface Props {
  backend: GroupBackend
}

const currentHash = () => (typeof location === 'undefined' ? '' : location.hash)

/**
 * Making new groups is turned off (SPEC 5.13, the database refuses it too).
 * "Create a group" only shows with ?create in the address, for whoever turns
 * it back on (see FIREBASE.md).
 */
const createAllowed = () => typeof location !== 'undefined' && new URLSearchParams(location.search).has('create')

export function Root({ backend }: Props) {
  const [membership, setMembership] = useState<Membership | null>(() => loadMembership())
  /** An invite code to join with (from a link, or typed in). */
  const [joinId, setJoinId] = useState<string | null>(() => joinIdFromHash(currentHash()))
  /** Just created or joined a group: show the invite, saving the link, and home-screen steps. */
  const [justIn, setJustIn] = useState<{ how: 'created' | 'joined'; code: string } | null>(null)
  /** Counts joins, so the group's data starts fresh after joining (again). */
  const [joins, setJoins] = useState(0)

  // Opening an invite link: take the code out of the address (so reloading
  // doesn't join again), and notice links opened while the app is already open.
  useEffect(() => {
    const takeJoinLink = () => {
      const id = joinIdFromHash(location.hash)
      if (location.hash.startsWith('#join=')) history.replaceState(history.state, '', location.pathname + location.search)
      if (id) setJoinId(id)
    }
    takeJoinLink()
    window.addEventListener('hashchange', takeJoinLink)
    return () => window.removeEventListener('hashchange', takeJoinLink)
  }, [])

  function enter(group: Membership, how: 'created' | 'joined', code: string) {
    saveMembership(group)
    saveMemberFlag(group.id, true)
    setMembership(group)
    setJoinId(null)
    setJoins((n) => n + 1)
    setJustIn({ how, code })
  }

  function leave(group: Membership) {
    saveMemberFlag(group.id, false)
    clearMembership()
    setMembership(null)
  }

  if (joinId && joinId !== membership?.id) {
    return (
      <JoinScreen
        backend={backend}
        code={joinId}
        current={membership}
        onJoined={(group) => enter(group, 'joined', joinId)}
        onCancel={() => setJoinId(null)}
      />
    )
  }
  if (!membership) {
    return (
      <WelcomeScreen
        backend={backend}
        hasOldGames={loadLegacyData() !== null}
        allowCreate={createAllowed()}
        onJoin={setJoinId}
        onCreated={(group) => enter(group, 'created', group.id)}
      />
    )
  }
  if (justIn) return <InGroupScreen group={membership} code={justIn.code} how={justIn.how} onDone={() => setJustIn(null)} />
  return (
    <GroupApp
      key={`${membership.id}-${joins}`}
      backend={backend}
      membership={membership}
      onJoin={setJoinId}
      onLeave={() => leave(membership)}
    />
  )
}

interface GroupAppProps {
  backend: GroupBackend
  membership: Membership
  /** A new invite was entered (on the "New invite link needed" screen). */
  onJoin?: (code: string) => void
  onLeave: () => void
}

/**
 * Keeps the group's data live on this phone and passes it to the app. The
 * work is done by GroupSession (src/group/session.ts); this only connects it
 * to the screens.
 */
export function GroupApp({ backend, membership, onJoin = () => {}, onLeave }: GroupAppProps) {
  const id = membership.id
  const session = useMemo(
    () =>
      new GroupSession(backend, id, { name: membership.name, practice: membership.practice }, {
        onInfo: (info) => saveMembership({ id, ...info }),
      }),
    // A new session only for a different group or database (the name is just a starting copy).
    [backend, id],
  )
  useEffect(() => session.start(), [session])
  const snap = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const { info } = snap

  // Practice groups get a colored frame around every screen, so they're never confused with the real one.
  useEffect(() => {
    document.body.classList.toggle('practice-mode', info.practice)
    return () => document.body.classList.remove('practice-mode')
  }, [info.practice])

  const actions = useMemo<GroupActions>(
    () => ({
      saveGame: session.saveGame,
      startGame: session.startGame,
      takeOver: session.takeOver,
      setScorerName: session.setScorerName,
      setScorerProfile: session.setScorerProfile,
      endGame: session.endGame,
      saveProfile: session.saveProfile,
      deleteProfile: session.deleteProfile,
      listPastGames: session.listPastGames,
      deletePastGame: session.deletePastGame,
      restorePastGame: session.restorePastGame,
      changePastGame: session.changePastGame,
      dismissNote: session.dismissNote,
      dismissLost: session.dismissLost,
      discardGame: session.discardGame,
      rename: session.rename,
      saveCelebration: session.saveCelebration,
      deleteCelebration: session.deleteCelebration,
      loadData: session.loadData,
      planImport: session.planImport,
      applyImport: session.applyImport,
    }),
    [session],
  )

  if (snap.locked) return <LockedScreen group={{ id, ...info }} onJoin={onJoin} onLeave={onLeave} />
  return (
    <>
      {snap.problem && (
        <button type="button" className="problem-banner" onClick={session.clearProblem}>
          {snap.problem} <u>OK</u>
        </button>
      )}
      <App
        group={{ id, ...info }}
        state={snap.state}
        sync={snap.sync}
        actions={actions}
        onLeaveGroup={() => {
          session.leave()
          onLeave()
        }}
        myId={snap.myId}
        scorerName={snap.scorerName}
        lost={snap.lost}
        presence={snap.presence}
        roster={snap.roster ?? []}
        scorerProfileId={snap.scorerProfileId}
        notes={snap.notes}
        celebrations={snap.celebrations}
        bump={snap.bump}
        celebrationOn={info.bumpCelebration !== false}
        onCelebrationOn={session.setBumpCelebration}
        past={snap.past}
        inviteCode={snap.inviteCode}
        onNewInvite={session.newInvite}
      />
    </>
  )
}
