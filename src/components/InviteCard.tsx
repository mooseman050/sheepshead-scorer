// The group's invite: code, link, and Share / Copy / Text me buttons, and
// "Make a new invite link" (SPEC 5.13).
import { useState } from 'react'
import { formatCode, inviteLink } from '../group/code'
import { appAddress, copyText } from '../group/device'
import type { NewInviteResult } from '../group/session'
import { ConfirmDialog } from './ConfirmDialog'

interface Props {
  /** The group's current invite code. */
  code: string
  groupName: string
  /** "Make a new invite link" (Group settings only). */
  onNewInvite?: () => Promise<NewInviteResult>
}

/** A text message to yourself with the invite link: `sms:` opens the phone's Messages app. */
export function textMeLink(groupName: string, link: string): string {
  return `sms:?&body=${encodeURIComponent(`My Sheepshead Scorer invite for “${groupName}”: ${link}`)}`
}

export const NEW_INVITE_MESSAGE =
  'The old link and code stop working for joining. Phones already in the group stay in. Anyone who still needs to join (or a phone that was reset) will need the new link, so send it to the group.'

export function InviteCard({ code, groupName, onNewInvite }: Props) {
  const link = inviteLink(code, appAddress())
  const [note, setNote] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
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

  async function makeNew() {
    if (!onNewInvite) return
    setConfirming(false)
    setBusy(true)
    const result = await onNewInvite()
    setBusy(false)
    setNote(
      result.ok
        ? 'New invite link made. The old one no longer works. Send this one to the group.'
        : result.reason === 'offline'
          ? 'Making a new invite link needs a connection. Try again when you’re back online.'
          : 'Couldn’t make a new invite link. Try again.',
    )
  }

  return (
    <section className="card invite-card" aria-labelledby="invite-title">
      <h2 id="invite-title">Invite link</h2>
      <p className="muted">
        Text this link to the group. Anyone with the link or code can view and score this group’s games, so only send
        it to the group.
      </p>
      <p className="invite-code-label">Code</p>
      <p className="invite-code">{formatCode(code)}</p>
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
      <a className="button text-me" href={textMeLink(groupName, link)}>
        Text me my invite link
      </a>
      <p className="muted small-print">Keep it somewhere safe: you’ll need it if this phone is reset or you get a new one.</p>
      {onNewInvite && (
        <button type="button" className="button danger new-invite" disabled={busy} onClick={() => setConfirming(true)}>
          {busy ? 'Making a new link…' : 'Make a new invite link'}
        </button>
      )}
      {note && (
        <p className="invite-note" role="status">
          {note}
        </p>
      )}
      {confirming && (
        <ConfirmDialog
          title="Make a new invite link?"
          message={NEW_INVITE_MESSAGE}
          confirmLabel="Make new link"
          onCancel={() => setConfirming(false)}
          onConfirm={() => void makeNew()}
        />
      )}
    </section>
  )
}
