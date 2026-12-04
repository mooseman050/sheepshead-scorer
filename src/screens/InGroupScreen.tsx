// Shown right after creating or joining a group: the invite, and how to put
// the app on the home screen in the same group (SPEC 5.13).
import { useState } from 'react'
import { GroupBadge } from '../components/GroupBadge'
import { InstallSteps } from '../components/InstallSteps'
import { InviteCard } from '../components/InviteCard'
import { inviteLink } from '../group/code'
import { appAddress, copyText, isApple, isInstalledApp } from '../group/device'
import type { Membership } from '../storage'

interface Props {
  group: Membership
  how: 'created' | 'joined'
  onDone: () => void
}

export function InGroupScreen({ group, how, onDone }: Props) {
  const installed = isInstalledApp()
  const apple = isApple()
  const [copied, setCopied] = useState('')

  async function copyInvite() {
    setCopied(
      (await copyText(inviteLink(group.id, appAddress())))
        ? 'Invite copied.'
        : 'Couldn’t copy. Write down the code instead.',
    )
  }

  return (
    <main className="screen in-group-screen">
      <h1>{how === 'created' ? 'Group created' : 'You’re in!'}</h1>
      <p className="join-name">
        <GroupBadge name={group.name} practice={group.practice} />
      </p>

      {how === 'created' && <InviteCard groupId={group.id} groupName={group.name} />}

      {!installed && (
        <section className="card" aria-labelledby="install-title">
          <h2 id="install-title">Put it on your home screen</h2>
          {apple && (
            <>
              <button type="button" className="button primary big" onClick={() => void copyInvite()}>
                Copy invite link
              </button>
              {copied && (
                <p className="invite-note" role="status">
                  {copied}
                </p>
              )}
            </>
          )}
          <InstallSteps groupId={group.id} apple={apple} />
          {group.practice && (
            <p className="muted small-print">
              Practice groups are handy to keep in Safari, with your real group in the home-screen app.
            </p>
          )}
        </section>
      )}

      <button type="button" className="button big" onClick={onDone}>
        {installed ? 'Continue' : 'Continue here for now'}
      </button>
    </main>
  )
}
