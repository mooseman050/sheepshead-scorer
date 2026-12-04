// First screen on a phone that isn't in a group yet: join one, or create one (SPEC 5.13).
import { useState } from 'react'
import { BAD_CODE_MESSAGE, formatCodeInput, makeGroupId, parseInvite } from '../group/code'
import { canPaste } from '../group/device'
import { explainError } from '../group/errors'
import type { GroupBackend } from '../group/types'
import type { Membership } from '../storage'

interface Props {
  backend: GroupBackend
  /** True if this phone has games saved from before groups. */
  hasOldGames: boolean
  /** Show "Create a group" (turned off unless the address has ?create, SPEC 5.13). */
  allowCreate?: boolean
  /** A valid code was pasted or typed: go to the join screen. */
  onJoin: (groupId: string) => void
  onCreated: (group: Membership) => void
}

export const MAX_GROUP_NAME = 40

export function WelcomeScreen({ backend, hasOldGames, allowCreate = false, onJoin, onCreated }: Props) {
  const [invite, setInvite] = useState('')
  const [joinProblem, setJoinProblem] = useState('')
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [practice, setPractice] = useState(false)
  const [busy, setBusy] = useState(false)
  const [createProblem, setCreateProblem] = useState('')

  function join(text: string) {
    const id = parseInvite(text)
    if (id) onJoin(id)
    else setJoinProblem(BAD_CODE_MESSAGE)
  }

  async function paste() {
    try {
      const text = await navigator.clipboard.readText()
      setInvite(formatCodeInput(text))
      join(text)
    } catch {
      setJoinProblem('Couldn’t paste. Press and hold in the box, then tap Paste.')
    }
  }

  async function create() {
    const groupName = name.trim()
    if (!groupName) {
      setCreateProblem('Give the group a name.')
      return
    }
    setBusy(true)
    setCreateProblem('')
    try {
      const id = makeGroupId()
      await backend.createGroup(id, { name: groupName, practice })
      onCreated({ id, name: groupName, practice })
    } catch (e) {
      setCreateProblem(explainError(e))
      setBusy(false)
    }
  }

  return (
    <main className="screen welcome-screen">
      <h1 className="center">Sheepshead Scorer</h1>
      <p className="muted center">Your group’s games are shared: every phone in the group sees the same scores.</p>

      <section className="card" aria-labelledby="join-title">
        <h2 id="join-title">Join your group</h2>
        <label className="field">
          Paste the invite link, or type the code
          <input
            value={invite}
            onChange={(e) => {
              const next = e.target.value
              setInvite((box) => formatCodeInput(next, box))
              setJoinProblem('')
            }}
            placeholder="K7QM-3XWP-9TRB"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            onKeyDown={(e) => e.key === 'Enter' && join(invite)}
          />
        </label>
        {joinProblem && <p className="problem">{joinProblem}</p>}
        <div className="form-buttons join-buttons">
          {canPaste() && (
            <button type="button" className="button grow" onClick={() => void paste()}>
              Paste
            </button>
          )}
          <button type="button" className="button primary grow" onClick={() => join(invite)}>
            Join
          </button>
        </div>
      </section>

      {!allowCreate ? (
        <p className="muted small-print center">To get in, ask someone in your group for the invite link.</p>
      ) : !creating ? (
        <button type="button" className="button link welcome-create" onClick={() => setCreating(true)}>
          No group yet? Create one
        </button>
      ) : (
        <section className="card" aria-labelledby="create-title">
          <h2 id="create-title">Create a group</h2>
          <label className="field">
            Group name
            <input
              value={name}
              maxLength={MAX_GROUP_NAME}
              onChange={(e) => setName(e.target.value)}
              placeholder="Thursday Sheepshead"
            />
          </label>
          <label className="check-row">
            <input type="checkbox" checked={practice} onChange={(e) => setPractice(e.target.checked)} />
            <span>
              <b>Practice group</b>
              <small>For testing. Its games never show up in the real group’s history or stats.</small>
            </span>
          </label>
          {createProblem && <p className="problem">{createProblem}</p>}
          <div className="form-buttons">
            <button type="button" className="button" onClick={() => setCreating(false)} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="button primary" onClick={() => void create()} disabled={busy}>
              {busy ? 'Creating…' : 'Create group'}
            </button>
          </div>
        </section>
      )}

      {hasOldGames && (
        <p className="muted small-print">
          This phone has games saved from before groups. Once you’re in a group, you can copy them into it.
        </p>
      )}
    </main>
  )
}
