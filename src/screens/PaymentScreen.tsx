// Payment form (SPEC 3.9, 5.6): who pays whom, and how much. Also edits or removes a payment.
// Once all three are chosen, offers "Pay with Venmo" (a QR code) when the
// person being paid has a Venmo username.
import { useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { VenmoPay } from '../components/VenmoPay'
import {
  addToAmount,
  amountOwedCents,
  centsToDollarsText,
  checkPaymentForm,
  formatMoney,
  CENTS_PER_POINT,
  paymentChoices,
  previewPayment,
  type PaymentChoice,
  type PaymentStart,
  PAYMENT_STEPS_CENTS,
  type Game,
  type PaymentEntry,
  type PlayerId,
  type Profile,
} from '../engine'
import { formatChange } from '../format'

interface Props {
  game: Game
  /** Position in `game.entries` of the payment being edited, or null for a new one. */
  editIndex: number | null
  onSave: (payment: PaymentEntry) => void
  /** Only when editing: removes the payment. */
  onRemove?: () => void
  onCancel: () => void
  /** A new payment starts filled in like this ("Who owes what", SPEC 5.15). */
  start?: PaymentStart | null
  /** Set for a payment on a past game: e.g. "Dec 4 game" (SPEC 5.7). */
  pastTitle?: string | null
  /** Saving: show "Saving…" and turn off Save. */
  busy?: boolean
  /** Why the last save didn't work, or null. */
  problem?: string | null
  /** The group's profiles: the person being paid's Venmo username comes from here. */
  roster?: Profile[]
  /** Saves a profile (adding a Venmo username from the form). */
  onSaveProfile?: (profile: Profile) => void
}

export function PaymentScreen({ game, editIndex, onSave, onRemove, onCancel, start = null, pastTitle = null, busy = false, problem = null, roster = [], onSaveProfile }: Props) {
  // Everyone is listed, including players who left: they may settle up.
  const players = game.players
  const existing = editIndex === null ? undefined : game.entries[editIndex]
  const initial = existing?.kind === 'payment' ? existing : null
  const first = initial ?? start
  const [fromId, setFromId] = useState<PlayerId | null>(first?.fromId ?? null)
  const [toId, setToId] = useState<PlayerId | null>(first?.toId ?? null)
  const [amount, setAmount] = useState(centsToDollarsText(first?.amountCents ?? 0))
  /** What the payer owes now (their negative total), leaving out the payment being edited. */
  const owed = (id: PlayerId | null) => (id ? amountOwedCents(game, id, editIndex) : 0)
  const [confirmRemove, setConfirmRemove] = useState(false)

  const form = checkPaymentForm(fromId, toId, amount, players)
  const name = (id: PlayerId) => players.find((p) => p.id === id)?.name ?? '?'
  /** The roster profile of whoever gets paid (for their Venmo username). */
  const payee = form.ok ? profileOf(form.payment.toId) : undefined
  function profileOf(id: PlayerId): Profile | undefined {
    const profileId = players.find((p) => p.id === id)?.profileId
    return profileId ? roster.find((p) => p.id === profileId) : undefined
  }

  // Picking the same person on both sides clears the other side.
  // The amount starts at what the payer owes, or $0 if they're not behind.
  function pickFrom(id: PlayerId) {
    setFromId(id)
    setAmount(centsToDollarsText(owed(id)))
    if (toId === id) setToId(null)
  }
  function pickTo(id: PlayerId) {
    setToId(id)
    if (fromId === id) setFromId(null)
  }

  return (
    <main className="screen payment-screen">
      <h1>{initial ? 'Edit payment' : 'Payment'}</h1>
      {pastTitle && <p className="muted center">On the {pastTitle} game. Only payments can be added to a past game.</p>}

      <section aria-labelledby="from-title">
        <h2 id="from-title">Who pays?</h2>
        <PlayerPicker choices={paymentChoices(game, 'from', editIndex)} selected={fromId} onPick={pickFrom} />
      </section>

      <section aria-labelledby="to-title">
        <h2 id="to-title">Who gets paid?</h2>
        <PlayerPicker choices={paymentChoices(game, 'to', editIndex)} selected={toId} onPick={pickTo} />
      </section>

      <section aria-labelledby="amount-title">
        <h2 id="amount-title">How much?</h2>
        <div className="amount-row">
          <label className="amount-field">
            <span aria-hidden="true">$</span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              aria-label="Amount in dollars"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
        </div>
        <div className="amount-buttons">
          {PAYMENT_STEPS_CENTS.map((cents) => (
            <button
              key={cents}
              type="button"
              className="button"
              onClick={() => setAmount((a) => addToAmount(a, cents))}
            >
              +{formatMoney(cents / CENTS_PER_POINT)}
            </button>
          ))}
          <button
            type="button"
            className="button"
            disabled={!fromId}
            onClick={() => setAmount(centsToDollarsText(owed(fromId)))}
          >
            Full balance
          </button>
          <button type="button" className="button" onClick={() => setAmount(centsToDollarsText(0))}>
            Clear
          </button>
        </div>
        {fromId && (
          <p className="muted small-print">
            {name(fromId)} owes {formatMoney(owed(fromId) / CENTS_PER_POINT)}
            {owed(fromId) === 0 && ' (not behind)'}.
          </p>
        )}
      </section>

      {form.ok && (
        <section className="card payment-preview" aria-label="Point change">
          <h2>Point change</h2>
          {previewPayment(form.payment).map(({ playerId, change }) => (
            <p key={playerId} className="preview-line">
              <span>{name(playerId)}</span>
              <b className={change > 0 ? 'up' : 'down'}>{formatChange(change)} points</b>
            </p>
          ))}
          <p className="muted small-print">
            Paying money makes your score go up; getting paid makes it go down.
          </p>
        </section>
      )}

      {!initial && form.ok && payee && (
        <VenmoPay
          key={payee.id}
          payee={payee}
          payerName={name(form.payment.fromId)}
          amountCents={form.payment.amountCents}
          gameDate={game.date}
          roster={roster}
          onSaveProfile={onSaveProfile}
        />
      )}

      {onRemove && (
        <button type="button" className="button danger remove-payment" onClick={() => setConfirmRemove(true)}>
          Remove this payment
        </button>
      )}

      <footer className="bottom-bar hand-bottom">
        <p className={`bottom-reason ${form.ok && !problem ? 'ready' : 'problem'}`} role="status">
          {problem ?? (form.ok
            ? `${name(form.payment.fromId)} pays ${name(form.payment.toId)} ${formatMoney(form.payment.amountCents / CENTS_PER_POINT)}`
            : form.reason)}
        </p>
        <div className="bottom-buttons">
          <button type="button" className="button" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="button primary grow"
            disabled={!form.ok || busy}
            onClick={() => form.ok && onSave(form.payment)}
          >
            {busy ? 'Saving…' : initial ? 'Save' : 'Record payment'}
          </button>
        </div>
      </footer>

      {confirmRemove && onRemove && (
        <ConfirmDialog
          title="Remove payment?"
          message="This payment row will be deleted and the scores after it recalculated."
          confirmLabel="Remove"
          onConfirm={onRemove}
          onCancel={() => setConfirmRemove(false)}
        />
      )}
    </main>
  )
}

/**
 * Player buttons: name and score now, always in dollars (whatever Points / $
 * shows), e.g. "Big P −$7.50". Grayed ones can still be picked (SPEC 5.6).
 */
function PlayerPicker({
  choices,
  selected,
  onPick,
}: {
  choices: PaymentChoice[]
  selected: PlayerId | null
  onPick: (id: PlayerId) => void
}) {
  return (
    <div className="player-picker">
      {choices.map(({ player: p, points, dim }) => (
        <button
          key={p.id}
          type="button"
          className={`pick-chip${p.active ? '' : ' left-game'}${dim ? ' dim' : ''}`}
          aria-pressed={selected === p.id}
          onClick={() => onPick(p.id)}
        >
          <span className="pick-name">
            {p.name} <span className={`pick-score${points < 0 ? ' down' : points > 0 ? ' up' : ''}`}>{formatMoney(points)}</span>
          </span>
          <span className="nick small">{p.nickname}</span>
          {!p.active && <span className="pick-left">left</span>}
        </button>
      ))}
    </div>
  )
}
