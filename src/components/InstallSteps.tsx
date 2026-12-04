// How to put the app on the home screen, and join the group from there (SPEC 5.13).
//
// The iPhone catch: an app added to an iPhone's home screen keeps its own
// storage, separate from Safari. So joining in Safari doesn't put the
// home-screen app in the group. Copy the invite first, then paste it into the
// home-screen app the first time it opens. (Android's installed app shares
// Chrome's storage, so it's already in the group.)
import { formatCode } from '../group/code'

interface Props {
  /** The group's invite code. */
  code: string
  apple: boolean
}

export function InstallSteps({ code, apple }: Props) {
  if (!apple) {
    return (
      <ol className="install-steps">
        <li>
          Tap the <b>⋮</b> menu at the top right of Chrome.
        </li>
        <li>
          Tap <b>Install app</b> (or <b>Add to Home screen</b>).
        </li>
        <li>Open Sheepshead from your home screen. It’s already in this group.</li>
      </ol>
    )
  }
  return (
    <ol className="install-steps">
      <li>
        Copy the invite link with the button above. The home-screen app has to join the group too, and this lets you
        paste it in.
      </li>
      <li>
        In Safari, tap the <b>Share</b> button (the square with an arrow), then <b>Add to Home Screen</b>, then{' '}
        <b>Add</b>.
      </li>
      <li>
        Open <b>Sheepshead</b> from your home screen. Tap <b>Paste</b>, then <b>Join</b>. (Or type the code{' '}
        <b className="nowrap">{formatCode(code)}</b>.)
      </li>
    </ol>
  )
}
