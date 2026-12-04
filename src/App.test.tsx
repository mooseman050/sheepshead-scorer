import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from './App'
import {
  addPlayerToGame,
  currentTotals,
  draftNextHand,
  handForEdit,
  addDoublers,
  leaveGame,
  nobodyPicked,
  recordHand,
  setBump,
  togglePartner,
  togglePicker,
  startNewGame,
  type Game,
  type HandEntry,
} from './engine'
import { buildSampleGame, SAMPLE_PLAYERS } from './engine/sampleGame'
import { type ScoreUnit } from './format'
import { GameScreen } from './screens/GameScreen'
import { HandScreen } from './screens/HandScreen'
import { PaymentScreen } from './screens/PaymentScreen'
import { PlayersScreen } from './screens/PlayersScreen'
import { SetupScreen } from './screens/SetupScreen'
import { StartScreen } from './screens/StartScreen'

const noop = () => {}
const text = (html: string) => html.replace(/<!-- -->/g, '')

describe('start screen', () => {
  it('with no game: New Game, and Past Games coming soon; no Continue', () => {
    const html = text(renderToString(<App />))
    expect(html).toContain('New Game')
    expect(html).toContain('Coming soon')
    expect(html).not.toContain('Continue Game')
    expect(html).not.toContain('Phase 1 math check')
  })

  it('with a game in progress: Continue Game', () => {
    const game = startNewGame(SAMPLE_PLAYERS, '2026-12-04')
    const html = text(renderToString(<StartScreen game={game} onContinue={noop} onNewGame={noop} />))
    expect(html).toContain('Continue Game')
    expect(html).toContain('7 players · Hand 1')
  })
})

describe('setup screen', () => {
  it('asks about the last game’s players when there are some', () => {
    const html = renderToString(<SetupScreen lastPlayers={SAMPLE_PLAYERS} onStart={noop} onCancel={noop} />)
    expect(html).toContain('Use players from the last game?')
  })

  it('goes straight to adding players when there was no last game', () => {
    const html = text(renderToString(<SetupScreen lastPlayers={null} onStart={noop} onCancel={noop} />))
    expect(html).toContain('Add a player')
    expect(html).toContain('Add 5 more players — you need at least 5')
  })
})

const renderGame = (game: Game, unit: ScoreUnit = 'points') =>
  text(
    renderToString(
      <GameScreen
        game={game}
        onChange={noop}
        unit={unit}
        onToggleUnit={noop}
        onScoreHand={noop}
        onEditHand={noop}
        onPayment={noop}
        onPlayers={noop}
        onHome={noop}
      />,
    ),
  ).replace(/<span class="status-part">([^<]*)<\/span>/g, '$1') // read the status bar as one line

describe('score view', () => {
  it('new game: status bar, nickname header in seat order, no rows yet, Score next hand', () => {
    const html = renderGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    expect(html).toContain('Hand 1 · Dealer: Commy')
    const heads = [...html.matchAll(/class="nick-head"[^>]*>([^<]+)</g)].map((m) => m[1])
    expect(heads).toEqual(['CO', 'NA', 'CU', 'NI', 'ST', 'OS', 'BP'])
    expect(html).toContain('aria-label="BP: Big P"') // tap a nickname for the full name
    expect(html).toContain('No hands yet.')
    expect(html).toContain('Score next hand')
    expect(html).toContain('>Players<')
  })

  it('SPEC 6.1: the grid shows every row with totals, codes, markers and colours', () => {
    const html = renderGame(buildSampleGame())
    expect(html).toContain('Hand 7 · Dealer: Big P')
    expect(html.match(/<tr class="grid-hand"/g)).toHaveLength(6)
    expect(html.match(/<tr class="grid-payment"/g)).toHaveLength(1)
    // Hand 3: Commy picked (8, green), Curran dealt and sat (gray), code "x2 NS".
    expect(html).toContain('aria-label="Hand 3. Tap to edit."')
    expect(html).toContain('<td class="col-code">x2 NS</td>')
    expect(html).toContain('<td class="cell up">8<sup>P</sup></td>')
    expect(html).toContain('<td class="cell out">−5<sup>d</sup></td>')
    // Hand 5: Big P alone, bumped at x3: −27, red, P.
    expect(html).toContain('<td class="col-code">x3 B</td>')
    expect(html).toContain('<td class="cell down">−27<sup>P</sup></td>')
    // Payment row: who paid whom, and the "$" code.
    expect(html).toContain('BP → CO $2.00')
    expect(html).toContain('<td class="col-code">$</td>')
    expect(html).toContain('<td class="cell up">−22</td>')
  })

  it('a player added later appears as a new column at 0', () => {
    const game = addPlayerToGame(buildSampleGame(), 'Dan', 'DAN')
    const html = renderGame(game)
    expect(html).toContain('>DAN<')
  })

  it('Score next hand is disabled, with the reason, when fewer than 5 are active', () => {
    // Leaving is refused below 5 players, so this game is built by hand (e.g. an old save).
    const game = startNewGame(SAMPLE_PLAYERS, '2026-12-04')
    game.players = game.players.map((p) => (['NA', 'CU', 'NI'].includes(p.id) ? { ...p, active: false } : p))
    const html = renderGame(game)
    expect(html).toContain('Only 4 active players — need at least 5 to score')
    expect(html).toMatch(/disabled="">Score next hand/)
  })

  it('after scoring hand 1: one row, and hand 2 is next', () => {
    let game = startNewGame(SAMPLE_PLAYERS, '2026-12-04')
    game = recordHand(game, togglePartner(togglePicker(draftNextHand(game), 'NA'), 'NI'))
    const html = renderGame(game)
    expect(html).toContain('Hand 2 · Dealer: Nacho')
    expect(html).toContain('<td class="cell up">2<sup>P</sup></td>')
    expect(html).toContain('<td class="cell up">1<sup>*</sup></td>')
  })
})

describe('hand scoring screen', () => {
  const render = (game: Game, hand: HandEntry = draftNextHand(game)) =>
    text(
      renderToString(
        <HandScreen
          players={game.players}
          initialHand={hand}
          scoresBefore={currentTotals(game)}
          onScore={noop}
          onCancel={noop}
        />,
      ),
    )
  const fresh = () => startNewGame(SAMPLE_PLAYERS, '2026-12-04')

  it('shows every player in seat order with the defaults: D badge, roles, Normal, x1', () => {
    const html = render(fresh())
    const names = SAMPLE_PLAYERS.map((p) => html.indexOf(`>${p.name}<`))
    expect(names.every((i) => i > 0)).toBe(true)
    expect([...names].sort((a, b) => a - b)).toEqual(names)
    expect(html).toContain('Hand 1')
    expect(html).toContain('Dealer: Commy')
    expect(html.match(/aria-label="dealer">D</g)).toHaveLength(1)
    expect(html.match(/>Sitting</g)).toHaveLength(2)
    expect(html.match(/>Defender</g)).toHaveLength(5)
    expect(html.match(/role-button picker/g)).toHaveLength(5) // only playing players get P and ★
    expect(html.match(/role-button partner/g)).toHaveLength(5)
    expect(html).toMatch(/aria-checked="true"[^>]*>Normal</)
    expect(html).toContain('>x1<')
  })

  it('Score is disabled with a plain-English reason until there is a picker', () => {
    const html = render(fresh())
    expect(html).toContain('Pick a picker')
    expect(html).toMatch(/disabled="">Score</)
  })

  it('with a picker: Score is enabled and the preview shows each +/−', () => {
    const game = fresh()
    const hand = setBump(togglePartner(togglePicker(draftNextHand(game), 'NA'), 'NI'), true)
    const html = render(game, hand)
    expect(html).toContain('Ready to score')
    expect(html).not.toMatch(/disabled="">Score</)
    expect(html).toContain('>−4<') // Nacho
    expect(html).toContain('>−2<') // Nicki
    expect(html.match(/>\+2</g)).toHaveLength(3) // Curran, Steph, OS
  })

  it('shows each player’s score before this hand', () => {
    let game = fresh()
    game = recordHand(game, togglePicker(draftNextHand(game), 'NA')) // Nacho alone +4
    expect(render(game)).toContain('<span>Score 4</span>')
  })

  it('hides players who have left', () => {
    const game = leaveGame(fresh(), 'ST')
    expect(render(game)).not.toContain('>Steph<')
  })

  it('editing: opens hand 2 of SPEC 6.1 filled in exactly as entered', () => {
    const game = buildSampleGame()
    const { hand, players, scoresBefore } = handForEdit(game, 1)
    const html = text(
      renderToString(
        <HandScreen players={players} initialHand={hand} editing scoresBefore={scoresBefore} onScore={noop} onCancel={noop} />,
      ),
    )
    expect(html).toContain('Edit hand 2')
    expect(html).toContain('Dealer: Nacho')
    expect(html).toMatch(/aria-pressed="true" aria-label="Curran picked"/)
    expect(html).toMatch(/aria-pressed="true" aria-label="Other Steph is partner"/)
    expect(html).toMatch(/class="bump-box checked/)
    expect(html).toContain('<span>Score −1</span>') // Curran before hand 2
    expect(html).toContain('>−4<') // Curran's preview: bumped picker
  })
})

describe('score view: money, passes and doublers (Phase 5)', () => {
  it('Points / $ toggle: SPEC 6.1 totals after the payment in dollars', () => {
    const html = renderGame(buildSampleGame(), 'money')
    expect(html).toContain('<td class="cell up">−$5.50</td>') // Big P after the payment
    expect(html).toContain('<td class="cell down">$0.50</td>') // Commy after the payment
    expect(html).toContain('<span class="on">$</span>')
    expect(renderGame(buildSampleGame())).toContain('<span class="on">Points</span>')
  })

  it('has Nobody picked, Doublers, Payment and Players buttons; Undo pass only after a pass', () => {
    const game = buildSampleGame()
    const html = renderGame(game)
    for (const label of ['Nobody picked', 'Doublers', 'Payment', 'Players']) expect(html).toContain(`>${label}<`)
    expect(html).not.toContain('Undo pass')
    expect(renderGame(nobodyPicked(game))).toContain('>Undo pass<')
  })

  it('status bar: bold badge for x2 and more; Doublers left hidden at 0', () => {
    const game = buildSampleGame()
    expect(renderGame(game)).not.toContain('multiplier-badge')
    expect(renderGame(game)).not.toContain('Doublers left')
    const html = renderGame(nobodyPicked(addDoublers(game, 2)))
    expect(html).toContain('Hand 7 · Dealer: Big P · <span class="multiplier-badge">x3 TRIPLER</span> · Doublers left: 2')
  })

  it('payment rows can be tapped to edit', () => {
    expect(renderGame(buildSampleGame())).toContain('aria-label="Payment BP → CO $2.00. Tap to edit or remove."')
  })

  it('a player who left: slim "Steph left" row, grayed column, and a "Steph rejoined" row', () => {
    let game = leaveGame(buildSampleGame(), 'ST')
    let html = renderGame(game)
    expect(html).toContain('<tr class="status-note leave" data-index="7"><td colSpan="9"><span>Steph left</span>')
    expect(html).toContain('<th scope="col" class="left-game">')
    game = recordHand(game, togglePicker(draftNextHand(game), 'CO'))
    html = renderGame(game)
    expect(html).toContain('<td class="cell out">−4</td>') // Steph gray at her old score
  })
})

describe('hand scoring screen: Nobody picked', () => {
  const game = buildSampleGame()
  const props = { players: game.players, scoresBefore: currentTotals(game), onScore: noop, onCancel: noop }

  it('shows Nobody picked for a new hand', () => {
    const html = text(renderToString(<HandScreen {...props} initialHand={draftNextHand(game)} onNobodyPicked={noop} />))
    expect(html).toContain('Nobody picked')
  })

  it('not when editing an old hand', () => {
    const html = text(renderToString(<HandScreen {...props} initialHand={handForEdit(game, 1).hand} editing />))
    expect(html).not.toContain('Nobody picked')
  })
})

describe('payment form', () => {
  const game = buildSampleGame()

  it('new payment: from, to, amount with $1 / $2 / $5, and a reason until it’s filled in', () => {
    const html = text(renderToString(<PaymentScreen players={game.players} initial={null} onSave={noop} onCancel={noop} />))
    expect(html).toContain('Who pays?')
    expect(html).toContain('Who gets paid?')
    for (const quick of ['$1', '$2', '$5']) expect(html).toContain(`>${quick}</button>`)
    expect(html).toContain('Choose who pays')
    expect(html).not.toContain('Remove this payment')
  })

  it('editing the SPEC 6.1 payment: filled in, with the point change preview and Remove', () => {
    const payment = game.entries[6]
    if (payment.kind !== 'payment') throw new Error('expected a payment')
    const html = text(
      renderToString(<PaymentScreen players={game.players} initial={payment} onSave={noop} onRemove={noop} onCancel={noop} />),
    )
    expect(html).toContain('Edit payment')
    expect(html).toContain('value="2.00"')
    expect(html).toMatch(/aria-pressed="true"><span class="pick-name">Big P/)
    expect(html).toContain('+8 points')
    expect(html).toContain('−8 points')
    expect(html).toContain('Big P pays Commy $2.00')
    expect(html).toContain('Remove this payment')
  })
})

describe('players screen: leaving and rejoining', () => {
  it('a player who left shows Rejoin and their score', () => {
    const game = leaveGame(buildSampleGame(), 'ST')
    const html = text(renderToString(<PlayersScreen game={game} onChange={noop} onDone={noop} />))
    expect(html).toContain('Left the game · score −4')
    expect(html).toContain('>Rejoin<')
  })
})
