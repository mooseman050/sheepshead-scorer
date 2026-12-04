// Joining a group from an invite link or code (SPEC 5.13).
import { useEffect, useState } from 'react'
import { GroupBadge } from '../components/GroupBadge'
import { explainError } from '../group/errors'
import type { GroupBackend, GroupInfo } from '../group/types'
import type { Membership } from '../storage'

interface Props {
  backend: GroupBackend
  groupId: string
  /** The group this phone is in now, if any (joining switches away from it). */
  current: Membership | null
  onJoined: (group: Membership) => void
  onCancel: () => void
}

type Lookup = { kind: 'loading' } | { kind: 'found'; info: GroupInfo } | { kind: 'problem'; message: string }

export function JoinScreen({ backend, groupId, current, onJoined, onCancel }: Props) {
  const [lookup, setLookup] = useState<Lookup>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    backend.getGroupInfo(groupId).then(
      (info) => {
        if (!live) return
        setLookup(
          info
            ? { kind: 'found', info }
            : { kind: 'problem', message: 'There’s no group with that code. Check the link or code and try again.' },
        )
      },
      (e: unknown) => live && setLookup({ kind: 'problem', message: explainError(e) }),
    )
    return () => {
      live = false
    }
  }, [backend, groupId, attempt])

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
          {current && (
            <p className="join-switch">
              This phone is in <GroupBadge name={current.name} practice={current.practice} /> now. Joining switches it.
              Nothing is deleted, and you can switch back with that group’s invite.
            </p>
          )}
          <div className="form-buttons">
            <button type="button" className="button" onClick={onCancel}>
              Cancel
            </button>
            <button
              type="button"
              className="button primary"
              onClick={() => onJoined({ id: groupId, name: lookup.info.name, practice: lookup.info.practice })}
            >
              Join
            </button>
          </div>
        </>
      )}
    </main>
  )
}
