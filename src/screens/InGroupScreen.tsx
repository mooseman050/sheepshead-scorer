// Shown right after creating or joining a group: the invite, and how to put
// the app on the home screen in the same group (SPEC 5.13).
import { useState } from 'react'
import { GroupBadge } from '../components/GroupBadge'
import { InstallSteps } from '../components/InstallSteps'
import { InviteCard, textMeLink } from '../components/InviteCard'
import { inviteLink } from '../group/code'
import { appAddress, copyText, isApple, isInstalledApp } from '../group/device'
import type { Membership } from '../storage'

interface Props {
  group: Membership
  /** The invite code this phone created or joined with. */
  code: string
  how: 'created' | 'joined'
  onDone: () => void
}

export function InGroupScreen({ group, code, how, onDone }: Props) {
  const installed = isInstalledApp()
  const apple = isApple()
  const [copied, setCopied] = useState('')

  async function copyInvite() {
    setCopied(
      (await copyText(inviteLink(code, appAddress())))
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

      {how === 'created' && <InviteCard code={code} groupName={group.name} />}

      {how === 'joined' && (
        <section className="card save-invite" aria-labelledby="save-title">
          <h2 id="save-title">Save your invite link</h2>
          <p>
            Keep the link somewhere safe, like a text to yourself. You’ll need it to get back in if this phone is reset or
            you get a new one.
          </p>
          <a className="button primary big" href={textMeLink(group.name, inviteLink(code, appAddress()))}>
            Text me my invite link
          </a>
          <p className="muted small-print">It’s also in Group settings any time.</p>
        </section>
      )}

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
          <InstallSteps code={code} apple={apple} />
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
