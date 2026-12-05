// "Pay with Venmo" on the payment form (SPEC 5.6): a big QR code the payer
// scans with their own phone's camera, which opens their own Venmo ready to
// pay, and a button that opens Venmo on this phone. The app can't know if the
// Venmo payment went through, so nothing is recorded until someone taps
// "Record payment".
import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ProfileForm } from './ProfileForm'
import { CENTS_PER_POINT, formatMoney, venmoNote, venmoPayLink, type Profile } from '../engine'

interface Props {
  /** The person being paid (their roster profile). */
  payee: Profile
  payerName: string
  amountCents: number
  /** The game's date, for the note ("Sheepshead Dec 4"). */
  gameDate: string
  /** The whole group's profiles (for the profile form). */
  roster: Profile[]
  /** Saves the payee's profile once their Venmo username is added. Missing = can't edit here. */
  onSaveProfile?: (profile: Profile) => void
}

export function VenmoPay({ payee, payerName, amountCents, gameDate, roster, onSaveProfile }: Props) {
  const [editing, setEditing] = useState(false)
  const link = venmoPayLink(payee.venmo, amountCents, venmoNote(gameDate))
  const amount = formatMoney(amountCents / CENTS_PER_POINT)

  if (editing && onSaveProfile) {
    return (
      <section className="card venmo-card" aria-label={`${payee.name}’s profile`}>
        <h2>{payee.name}’s profile</h2>
        <p className="muted small-print">Type their Venmo username without the @. This changes it in the roster.</p>
        <ProfileForm
          profile={payee}
          roster={roster}
          focusVenmo
          onSave={(edited) => {
            onSaveProfile(edited)
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      </section>
    )
  }

  if (!link) {
    return (
      <section className="card venmo-card" aria-label="Pay with Venmo">
        <p className="venmo-missing">
          {onSaveProfile ? (
            <>
              Add{' '}
              <button type="button" className="button link inline-link" onClick={() => setEditing(true)}>
                {payee.name}’s Venmo username
              </button>{' '}
              in the roster to use Venmo.
            </>
          ) : (
            <>Add {payee.name}’s Venmo username in the roster to use Venmo.</>
          )}
        </p>
      </section>
    )
  }

  return (
    <section className="card venmo-card" aria-labelledby="venmo-title">
      <h2 id="venmo-title">Pay with Venmo</h2>
      <p className="venmo-explain">
        {payerName}: scan this with your phone’s camera to open your Venmo, ready to pay {payee.name} {amount}.
      </p>
      <div className="venmo-qr">
        <QRCodeSVG value={link} size={256} level="M" marginSize={4} bgColor="#ffffff" fgColor="#000000" title={`Venmo: pay @${payee.venmo} ${amount}`} />
      </div>
      <p className="muted small-print center">
        @{payee.venmo} · {amount} · “{venmoNote(gameDate)}”
      </p>
      <a className="button venmo-open" href={link} target="_blank" rel="noopener noreferrer">
        Open Venmo on this phone
      </a>
      <p className="muted small-print">
        The app can’t tell if the Venmo payment went through. Once it has, tap <b>Record payment</b>.
      </p>
    </section>
  )
}
