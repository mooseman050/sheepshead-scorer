// This phone is in a group but isn't on its member list, and its old invite
// was replaced by "Make a new invite link" (SPEC 5.13). It needs the new link.
import { useState } from 'react'
import { GroupBadge } from '../components/GroupBadge'
import { BAD_CODE_MESSAGE, formatCodeInput, parseInvite } from '../group/code'
import type { Membership } from '../storage'

interface Props {
  group: Membership
  /** A new invite link or code was entered. */
  onJoin: (code: string) => void
  onLeave: () => void
}

export function LockedScreen({ group, onJoin, onLeave }: Props) {
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')

  function join() {
    const code = parseInvite(text)
    if (code) onJoin(code)
    else setProblem(BAD_CODE_MESSAGE)
  }

  return (
    <main className="screen locked-screen">
      <h1>New invite link needed</h1>
      <p className="join-name">
        <GroupBadge name={group.name} practice={group.practice} />
      </p>
      <p>
        This group made a new invite link, and this phone needs it to get back in. Ask someone in the group to send it to
        you (it’s in their Group settings), then open it or paste it here.
      </p>
      <label className="field">
        New invite link or code
        <input
          value={text}
          onChange={(e) => {
            const next = e.target.value
            setText((box) => formatCodeInput(next, box))
            setProblem('')
          }}
          placeholder="K7QM-3XWP-9TRB"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          onKeyDown={(e) => e.key === 'Enter' && join()}
        />
      </label>
      {problem && <p className="problem">{problem}</p>}
      <button type="button" className="button primary big" onClick={join}>
        Join
      </button>
      <button type="button" className="button link" onClick={onLeave}>
        Use a different group
      </button>
    </main>
  )
}
