// The top of the app: is this phone in a group? (SPEC 5.13)
// - Opened from an invite link (…/#join=CODE): the join screen.
// - Not in a group: the welcome screen (join with a link or code, or create a group).
// - In a group: the app, with the group's games kept live.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import App, { type GroupActions } from './App'
import { gameToKeep, groupBackupData, planImport } from './group/actions'
import { joinIdFromHash } from './group/code'
import { isInstalledApp } from './group/device'
import { explainError } from './group/errors'
import type { GroupBackend, GroupInfo, GroupState, SyncStatus } from './group/types'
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

/** Keeps the group's data live on this phone and passes it to the app. */
export function GroupApp({ backend, membership, onLeave }: GroupAppProps) {
  const id = membership.id
  const [info, setInfo] = useState<GroupInfo>({ name: membership.name, practice: membership.practice })
  const [state, setState] = useState<GroupState | null>(null)
  const [sync, setSync] = useState<SyncStatus>('offline')
  const [problem, setProblem] = useState<string | null>(null)

  const report = useCallback((e: unknown) => setProblem(explainError(e)), [])
  /** The latest state, for actions that need it (without making new actions on every change). */
  const latest = useRef(state)
  latest.current = state
  const now = () => latest.current ?? { game: null, lastPlayers: null }

  useEffect(
    () =>
      backend.watchGroup(id, {
        info: (next) => {
          if (!next) return // not loaded yet, or not found: keep the copy on this phone
          setInfo(next)
          saveMembership({ id, ...next })
        },
        state: (next, nextSync) => {
          setState(next)
          setSync(nextSync)
        },
        error: report,
      }),
    [backend, id, report],
  )

  // Practice groups get a colored frame around every screen, so they're never confused with the real one.
  useEffect(() => {
    document.body.classList.toggle('practice-mode', info.practice)
    return () => document.body.classList.remove('practice-mode')
  }, [info.practice])

  const actions = useMemo<GroupActions>(
    () => ({
      saveGame(game) {
        // Show the change at once; the database's copy catches up (even with no signal).
        setState({ game, lastPlayers: game.players })
        backend.saveGame(id, game).catch(report)
      },
      startGame(fresh) {
        const keep = gameToKeep(now().game)
        setState({ game: fresh, lastPlayers: fresh.players })
        backend.startGame(id, fresh, keep).catch(report)
      },
      discardGame() {
        setState((s) => (s ? { ...s, game: null } : s))
        backend.discardGame(id).catch(report)
      },
      rename(name) {
        setInfo((i) => ({ ...i, name }))
        backend.renameGroup(id, name).catch(report)
      },
      async loadData() {
        return groupBackupData(now(), await backend.listPastGames(id))
      },
      async planImport(data) {
        return planImport(data, now(), await backend.listPastGames(id))
      },
      applyImport(plan) {
        if (plan.setGame) setState({ game: plan.setGame, lastPlayers: plan.setGame.players })
        backend.applyImport(id, plan).catch(report)
      },
    }),
    [backend, id, report],
  )

  return (
    <>
      {problem && (
        <button type="button" className="problem-banner" onClick={() => setProblem(null)}>
          {problem} <u>OK</u>
        </button>
      )}
      <App group={{ id, ...info }} state={state} sync={sync} actions={actions} onLeaveGroup={onLeave} />
    </>
  )
}
