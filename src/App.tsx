// TEMPORARY (Phase 1): shows the SPEC 6.1 example game, calculated by the engine,
// so the math can be checked by eye. This page is replaced in Phase 2.
import './App.css'
import {
  draftNextHand,
  entryCode,
  formatMoney,
  runningTotals,
  type HandEntry,
  type PlayerId,
} from './engine'
import { buildSampleGame } from './engine/sampleGame'

function marker(entry: HandEntry, id: PlayerId): string {
  const role = entry.roles[id]
  const marks = [entry.dealerId === id ? 'd' : '', role === 'picker' ? 'P' : '', role === 'partner' ? '*' : '']
  return marks.join('')
}

/** A number with a real minus sign: -3 → "−3". */
function num(n: number): string {
  return n < 0 ? `−${-n}` : `${n}`
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : num(n)
}

function App() {
  const game = buildSampleGame()
  const rows = runningTotals(game).filter((r) => r.entry.kind === 'hand' || r.entry.kind === 'payment')
  const final = rows[rows.length - 1].totals
  const next = draftNextHand(game)
  const name = (id: PlayerId) => game.players.find((p) => p.id === id)?.name ?? id
  const sitting = game.players.filter((p) => next.roles[p.id] === 'sitting').map((p) => p.name)

  return (
    <main className="check">
      <h1>Phase 1 math check</h1>
      <p className="note">
        Temporary page: the SPEC 6.1 example game, calculated by the scoring engine. Big number = total
        after the row; small number = change on that row.
      </p>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Code</th>
              {game.players.map((p) => (
                <th key={p.id} title={p.name}>
                  {p.nickname}
                </th>
              ))}
              <th title="Every row should add up to 0">Σ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const e = row.entry
              const isHand = e.kind === 'hand'
              const sum = Object.values(row.totals).reduce((a, b) => a + b, 0)
              return (
                <tr key={row.index}>
                  <td>{isHand ? e.handNumber : '$'}</td>
                  <td className="code">{entryCode(e)}</td>
                  {game.players.map((p) => {
                    const change = row.changes[p.id]
                    const sits = isHand && e.roles[p.id] === 'sitting'
                    const cls = sits ? 'sit' : change > 0 ? 'up' : change < 0 ? 'down' : ''
                    return (
                      <td key={p.id} className={cls}>
                        {num(row.totals[p.id])}
                        {isHand && <sup>{marker(e, p.id)}</sup>}
                        <div className="chg">{sits ? 'sits' : signed(change)}</div>
                      </td>
                    )
                  })}
                  <td className="code">{num(sum)}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={2}>$</th>
              {game.players.map((p) => (
                <td key={p.id} className="money">
                  {formatMoney(final[p.id])}
                </td>
              ))}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="note">
        Next: hand {next.handNumber} · Dealer: {name(next.dealerId)} · x{next.multiplier} · Sitting:{' '}
        {sitting.join(', ')}
      </p>
      <p className="note small">
        <sup>d</sup> dealer · <sup>P</sup> picker · <sup>*</sup> partner · gray = sitting · green = gained ·
        red = lost · Σ = row total (always 0) · bottom row = money at $0.25 per point
      </p>
    </main>
  )
}

export default App
