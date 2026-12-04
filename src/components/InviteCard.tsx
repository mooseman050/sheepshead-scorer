// The group's invite: code, link, and Share / Copy buttons (SPEC 5.13).
import { useState } from 'react'
import { formatCode, inviteLink } from '../group/code'
import { appAddress, copyText } from '../group/device'

interface Props {
  groupId: string
  groupName: string
}

export function InviteCard({ groupId, groupName }: Props) {
  const link = inviteLink(groupId, appAddress())
  const [note, setNote] = useState('')
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function share() {
    try {
      await navigator.share({ title: 'Sheepshead Scorer', text: `Join “${groupName}” on Sheepshead Scorer:`, url: link })
    } catch {
      // Cancelled: nothing to do.
    }
  }

  async function copy() {
    setNote((await copyText(link)) ? 'Link copied.' : 'Couldn’t copy. Press and hold the link to copy it.')
  }

  return (
    <section className="card invite-card" aria-labelledby="invite-title">
      <h2 id="invite-title">Invite link</h2>
      <p className="muted">
        Text this link to the group. Anyone with the link or code can view and score this group’s games, so only send
        it to the group.
      </p>
      <p className="invite-code-label">Code</p>
      <p className="invite-code">{formatCode(groupId)}</p>
      <p className="invite-link">{link}</p>
      <div className="form-buttons invite-buttons">
        {canShare && (
          <button type="button" className="button primary grow" onClick={() => void share()}>
            Share link
          </button>
        )}
        <button type="button" className="button grow" onClick={() => void copy()}>
          Copy link
        </button>
      </div>
      {note && (
        <p className="invite-note" role="status">
          {note}
        </p>
      )}
    </section>
  )
}
