// The top of the app: is this phone in a group? (SPEC 5.13)
// - Opened from an invite link (…/#join=CODE): the join screen.
// - Not in a group: the welcome screen (join with a link or code, or create a group).
// - In a group: the app, with the group's games kept live.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import App, { type GroupActions } from './App'
import { joinIdFromHash } from './group/code'
import { isInstalledApp } from './group/device'
import { GroupSession } from './group/session'
import type { GroupBackend } from './group/types'
import { InGroupScreen } from './screens/InGroupScreen'
import { JoinScreen } from './screens/JoinScreen'
import { WelcomeScreen } from './screens/WelcomeScreen'
import { clearMembership, loadLegacyData, loadMembership, type Membership, saveMembership } from './storage'

interface Props {
  backend: GroupBackend
}

const currentHash = () => (typeof location === 'undefined' ? '' : location.hash)

export function Root({ backend }: Props) {
  const [membership, setMembership] = useState<Membership | null>(() => loadMembership())
  const [joinId, setJoinId] = useState<string | null>(() => joinIdFromHash(currentHash()))
  /** Just created or joined a group: show the invite and home-screen steps. */
  const [justIn, setJustIn] = useState<'created' | 'joined' | null>(null)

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

  function enter(group: Membership, how: 'created' | 'joined') {
    saveMembership(group)
    setMembership(group)
    setJoinId(null)
    // In the home-screen app there's nothing more to set up after joining.
    setJustIn(how === 'joined' && isInstalledApp() ? null : how)
  }

  if (joinId && joinId !== membership?.id) {
    return (
      <JoinScreen
        backend={backend}
        groupId={joinId}
        current={membership}
        onJoined={(group) => enter(group, 'joined')}
        onCancel={() => setJoinId(null)}
      />
    )
  }
  if (!membership) {
    return (
      <WelcomeScreen
        backend={backend}
        hasOldGames={loadLegacyData() !== null}
        onJoin={setJoinId}
        onCreated={(group) => enter(group, 'created')}
      />
    )
  }
  if (justIn) return <InGroupScreen group={membership} how={justIn} onDone={() => setJustIn(null)} />
  return (
    <GroupApp
      key={membership.id}
      backend={backend}
      membership={membership}
      onLeave={() => {
        clearMembership()
        setMembership(null)
      }}
    />
  )
}

interface GroupAppProps {
  backend: GroupBackend
  membership: Membership
  onLeave: () => void
}

/**
 * Keeps the group's data live on this phone and passes it to the app. The
 * work is done by GroupSession (src/group/session.ts); this only connects it
 * to the screens.
 */
export function GroupApp({ backend, membership, onLeave }: GroupAppProps) {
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
        onLeaveGroup={onLeave}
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
      />
    </>
  )
}
