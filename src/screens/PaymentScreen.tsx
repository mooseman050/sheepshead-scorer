// Payment form (SPEC 3.9, 5.6): who pays whom, and how much. Also edits or removes a payment.
import { useState } from 'react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import {
  centsToDollarsText,
  checkPaymentForm,
  formatMoney,
  CENTS_PER_POINT,
  previewPayment,
  QUICK_PAYMENT_CENTS,
  type PaymentEntry,
  type Player,
  type PlayerId,
} from '../engine'
import { formatChange } from '../format'

interface Props {
  /** Everyone in the game, in seat order (including players who left: they may settle up). */
  players: Player[]
  /** The payment being edited, or null for a new one. */
  initial: PaymentEntry | null
  onSave: (payment: PaymentEntry) => void
  /** Only when editing: removes the payment. */
  onRemove?: () => void
  onCancel: () => void
}

export function PaymentScreen({ players, initial, onSave, onRemove, onCancel }: Props) {
  const [fromId, setFromId] = useState<PlayerId | null>(initial?.fromId ?? null)
  const [toId, setToId] = useState<PlayerId | null>(initial?.toId ?? null)
  const [amount, setAmount] = useState(initial ? centsToDollarsText(initial.amountCents) : '')
  const [confirmRemove, setConfirmRemove] = useState(false)

  const form = checkPaymentForm(fromId, toId, amount, players)
  const name = (id: PlayerId) => players.find((p) => p.id === id)?.name ?? '?'

  // Picking the same person on both sides clears the other side.
  function pickFrom(id: PlayerId) {
    setFromId(id)
    if (toId === id) setToId(null)
  }
  function pickTo(id: PlayerId) {
    setToId(id)
    if (fromId === id) setFromId(null)
  }

  return (
    <main className="screen payment-screen">
      <h1>{initial ? 'Edit payment' : 'Payment'}</h1>

      <section aria-labelledby="from-title">
        <h2 id="from-title">Who pays?</h2>
        <PlayerPicker players={players} selected={fromId} onPick={pickFrom} />
      </section>

      <section aria-labelledby="to-title">
        <h2 id="to-title">Who gets paid?</h2>
        <PlayerPicker players={players} selected={toId} onPick={pickTo} />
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
          {QUICK_PAYMENT_CENTS.map((cents) => (
            <button
              key={cents}
              type="button"
              className="button quick-amount"
              onClick={() => setAmount(centsToDollarsText(cents))}
            >
              {formatMoney(cents / CENTS_PER_POINT).replace('.00', '')}
            </button>
          ))}
        </div>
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

      {onRemove && (
        <button type="button" className="button danger remove-payment" onClick={() => setConfirmRemove(true)}>
          Remove this payment
        </button>
      )}

      <footer className="bottom-bar hand-bottom">
        <p className={`bottom-reason ${form.ok ? 'ready' : 'problem'}`} role="status">
          {form.ok
            ? `${name(form.payment.fromId)} pays ${name(form.payment.toId)} ${formatMoney(form.payment.amountCents / CENTS_PER_POINT)}`
            : form.reason}
        </p>
        <div className="bottom-buttons">
          <button type="button" className="button" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="button primary grow"
            disabled={!form.ok}
            onClick={() => form.ok && onSave(form.payment)}
          >
            Save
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

function PlayerPicker({
  players,
  selected,
  onPick,
}: {
  players: Player[]
  selected: PlayerId | null
  onPick: (id: PlayerId) => void
}) {
  return (
    <div className="player-picker">
      {players.map((p) => (
        <button
          key={p.id}
          type="button"
          className={`pick-chip${p.active ? '' : ' left-game'}`}
          aria-pressed={selected === p.id}
          onClick={() => onPick(p.id)}
        >
          <span className="pick-name">{p.name}</span>
          <span className="nick small">{p.nickname}</span>
          {!p.active && <span className="pick-left">left</span>}
        </button>
      ))}
    </div>
  )
}
