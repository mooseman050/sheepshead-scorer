// The top of the app: is this phone in a group? (SPEC 5.13)
// - Opened from an invite link (…/#join=CODE): the join screen.
// - Not in a group: the welcome screen (join with a link or code, or create a group).
// - In a group: the app, with the group's games kept live.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import App, { type GroupActions } from './App'
import type { Game } from './engine'
import { gameToKeep, groupBackupData, planImport } from './group/actions'
import { joinIdFromHash } from './group/code'
import { isInstalledApp } from './group/device'
import { explainError } from './group/errors'
import { activeScorer, isMe, newScorer, type Scorer } from './group/scorer'
import type { GroupBackend, GroupInfo, GroupState, SyncStatus } from './group/types'
import { addToOutbox, type LostChanges, reconcile } from './group/unsaved'
import { InGroupScreen } from './screens/InGroupScreen'
import { JoinScreen } from './screens/JoinScreen'
import { WelcomeScreen } from './screens/WelcomeScreen'
import {
  clearMembership,
  loadLegacyData,
  loadLostChanges,
  loadMembership,
  loadOutbox,
  loadScorerName,
  type Membership,
  saveLostChanges,
  saveMembership,
  saveOutbox,
  saveScorerName,
} from './storage'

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

/** True if a database error means "not allowed" (here: someone else is scoring). */
const isRefusal = (e: unknown) => (e as { code?: string })?.code === 'permission-denied'

/**
 * Keeps the group's data live on this phone and passes it to the app. Also
 * looks after the scorer role (SPEC 5.14): this phone's ID and scorer name,
 * and a note of the scorer's changes until the database confirms them, so
 * changes refused after someone else took over are listed, never lost silently.
 */
export function GroupApp({ backend, membership, onLeave }: GroupAppProps) {
  const id = membership.id
  const [info, setInfo] = useState<GroupInfo>({ name: membership.name, practice: membership.practice })
  const [state, setState] = useState<GroupState | null>(null)
  const [sync, setSync] = useState<SyncStatus>('offline')
  const [problem, setProblem] = useState<string | null>(null)
  const [myId, setMyId] = useState<string | null>(null)
  const [scorerName, setScorerName] = useState<string | null>(() => loadScorerName())
  const [lost, setLost] = useState<LostChanges | null>(() => loadLostChanges(id))

  const report = useCallback((e: unknown) => setProblem(explainError(e)), [])
  /** The latest values, for actions that need them (without making new actions on every change). */
  const latest = useRef({ state, myId, name: scorerName })
  latest.current.state = state
  latest.current.myId = myId
  const now = () => latest.current.state ?? { game: null, lastPlayers: null, scorer: null }
  /** The game as the database last confirmed it, and that state (for checking the outbox). */
  const confirmed = useRef<GroupState | null>(null)

  /** Compares this phone's unconfirmed changes with what the database confirmed (SPEC 5.14). */
  const checkOutbox = useCallback(() => {
    if (!confirmed.current) return
    const result = reconcile(loadOutbox(id), confirmed.current, latest.current.myId)
    if (result.clear) saveOutbox(id, null)
    if (result.lost) {
      const earlier = loadLostChanges(id)
      const all = earlier ? { ...result.lost, items: [...earlier.items, ...result.lost.items] } : result.lost
      saveLostChanges(id, all)
      setLost(all)
    }
  }, [id])

  useEffect(() => {
    let stopped = false
    backend.signIn().then(
      (uid) => {
        if (stopped) return
        latest.current.myId = uid
        setMyId(uid)
        checkOutbox()
      },
      (e: unknown) => {
        if (!stopped) report(e)
      },
    )
    return () => {
      stopped = true
    }
  }, [backend, report, checkOutbox])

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
          if (nextSync === 'synced') {
            confirmed.current = next
            checkOutbox()
          }
        },
        error: report,
      }),
    [backend, id, report, checkOutbox],
  )

  // Practice groups get a colored frame around every screen, so they're never confused with the real one.
  useEffect(() => {
    document.body.classList.toggle('practice-mode', info.practice)
    return () => document.body.classList.remove('practice-mode')
  }, [info.practice])

  const actions = useMemo<GroupActions>(() => {
    /** This phone as a brand-new scorer, or null if it isn't signed in yet. */
    const meAsNewScorer = (): Scorer | null => {
      const { myId: uid, name } = latest.current
      if (!uid) {
        setProblem('This phone is still signing in to the group. Try again in a moment (it needs internet the first time).')
        return null
      }
      return newScorer(uid, name ?? 'Scorer', Date.now())
    }
    /** Remembers a change until the database confirms it. */
    const remember = (game: Game) => saveOutbox(id, addToOutbox(loadOutbox(id), confirmed.current?.game ?? null, game))

    return {
      saveGame(game) {
        const { scorer } = now()
        if (!scorer || !isMe(scorer, latest.current.myId)) return // only the scorer's phone changes the game
        const me = activeScorer(scorer, latest.current.name ?? scorer.name, Date.now())
        // Show the change at once; the database's copy catches up (even with no signal).
        setState({ game, lastPlayers: game.players, scorer: me })
        remember(game)
        backend.saveGame(id, game, me).catch((e: unknown) => {
          // Refused because someone else took over: the outbox check lists what didn't save.
          const current = latest.current.state?.scorer
          if (isRefusal(e) && current && !isMe(current, latest.current.myId)) return
          report(e)
        })
      },
      startGame(fresh) {
        const me = meAsNewScorer()
        if (!me) return
        const keep = gameToKeep(now().game)
        setState({ game: fresh, lastPlayers: fresh.players, scorer: me })
        saveOutbox(id, addToOutbox(null, confirmed.current?.game ?? null, fresh))
        backend.startGame(id, fresh, keep, me).catch(report)
      },
      takeOver() {
        const me = meAsNewScorer()
        if (!me) return
        setState({ ...now(), scorer: me })
        backend.setScorer(id, me).catch(report)
      },
      setScorerName(name) {
        latest.current.name = name
        saveScorerName(name)
        setScorerName(name)
      },
      dismissLost() {
        saveLostChanges(id, null)
        setLost(null)
      },
      discardGame() {
        setState((s) => (s ? { ...s, game: null } : s))
        saveOutbox(id, null)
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
        let me: Scorer | null = null
        if (plan.setGame) {
          me = meAsNewScorer()
          if (!me) return
          setState({ game: plan.setGame, lastPlayers: plan.setGame.players, scorer: me })
        }
        backend.applyImport(id, plan, me).catch(report)
      },
    }
  }, [backend, id, report])

  return (
    <>
      {problem && (
        <button type="button" className="problem-banner" onClick={() => setProblem(null)}>
          {problem} <u>OK</u>
        </button>
      )}
      <App
        group={{ id, ...info }}
        state={state}
        sync={sync}
        actions={actions}
        onLeaveGroup={onLeave}
        myId={myId}
        scorerName={scorerName}
        lost={lost}
      />
    </>
  )
}
