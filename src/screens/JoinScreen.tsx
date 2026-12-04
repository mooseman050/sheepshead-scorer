// Joining a group from an invite link or code (SPEC 5.13). The code is
// looked up, then this phone is added to the group's member list with it.
import { useEffect, useState } from 'react'
import { GroupBadge } from '../components/GroupBadge'
import { explainError } from '../group/errors'
import type { GroupBackend, GroupInfo } from '../group/types'
import type { Membership } from '../storage'

interface Props {
  backend: GroupBackend
  /** The invite code from the link or typed in. */
  code: string
  /** The group this phone is in now, if any (joining switches away from it). */
  current: Membership | null
  onJoined: (group: Membership) => void
  onCancel: () => void
}

type Lookup =
  | { kind: 'loading' }
  | { kind: 'found'; groupId: string; info: GroupInfo }
  | { kind: 'problem'; message: string }

/** The code was replaced by "Make a new invite link" (SPEC 5.13). */
export const REPLACED_MESSAGE =
  'This invite link was replaced by a new one, so it doesn’t work any more. Ask someone in the group to send you the new link.'
export const NO_GROUP_MESSAGE =
  'There’s no group with that code. Check the link or code and try again. If the group made a new invite link, ask for the new one.'

export function JoinScreen({ backend, code, current, onJoined, onCancel }: Props) {
  const [lookup, setLookup] = useState<Lookup>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [joinProblem, setJoinProblem] = useState('')

  useEffect(() => {
    let live = true
    backend.lookupInvite(code).then(
      (found) => {
        if (!live) return
        setLookup(
          found.kind === 'found'
            ? { kind: 'found', groupId: found.groupId, info: found.info }
            : { kind: 'problem', message: found.kind === 'replaced' ? REPLACED_MESSAGE : NO_GROUP_MESSAGE },
        )
      },
      (e: unknown) => live && setLookup({ kind: 'problem', message: explainError(e) }),
    )
    return () => {
      live = false
    }
  }, [backend, code, attempt])

  async function join(groupId: string, info: GroupInfo) {
    setBusy(true)
    setJoinProblem('')
    try {
      await backend.joinGroup(groupId, code)
      onJoined({ id: groupId, name: info.name, practice: info.practice })
    } catch (e) {
      setBusy(false)
      setJoinProblem(explainError(e))
    }
  }

  const sameGroup = lookup.kind === 'found' && current?.id === lookup.groupId

  return (
    <main className="screen join-screen">
      <h1>Join a group</h1>
      {lookup.kind === 'loading' && <p className="muted">Finding the group…</p>}

      {lookup.kind === 'problem' && (
        <>
          <p className="problem">{lookup.message}</p>
          <div className="form-buttons">
            <button type="button" className="button" onClick={onCancel}>
              Back
            </button>
            <button
              type="button"
              className="button primary"
              onClick={() => {
                setLookup({ kind: 'loading' })
                setAttempt((n) => n + 1)
              }}
            >
              Try again
            </button>
          </div>
        </>
      )}

      {lookup.kind === 'found' && (
        <>
          <p className="join-name">
            <GroupBadge name={lookup.info.name} practice={lookup.info.practice} />
          </p>
          {lookup.info.practice && (
            <p className="muted">This is a practice group, for testing. Its games never count in real history or stats.</p>
          )}
          {sameGroup && <p className="join-switch">This phone is already in this group.</p>}
          {current && !sameGroup && (
            <p className="join-switch">
              This phone is in <GroupBadge name={current.name} practice={current.practice} /> now. Joining switches it.
              Nothing is deleted, and you can switch back with that group’s invite.
            </p>
          )}
          {joinProblem && <p className="problem">{joinProblem}</p>}
          <div className="form-buttons">
            <button type="button" className="button" onClick={onCancel} disabled={busy}>
              Cancel
            </button>
            <button
              type="button"
              className="button primary"
              disabled={busy}
              onClick={() => void join(lookup.groupId, lookup.info)}
            >
              {busy ? 'Joining…' : sameGroup ? 'Continue' : 'Join'}
            </button>
          </div>
        </>
      )}
    </main>
  )
}
