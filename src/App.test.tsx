import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from './App'
import {
  addPlayerToGame,
  currentTotals,
  draftNextHand,
  handForEdit,
  leaveGame,
  recordHand,
  setBump,
  togglePartner,
  togglePicker,
  startNewGame,
  type Game,
  type HandEntry,
} from './engine'
import { buildSampleGame, SAMPLE_PLAYERS } from './engine/sampleGame'
import { GameScreen } from './screens/GameScreen'
import { HandScreen } from './screens/HandScreen'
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

const renderGame = (game: Game) =>
  text(
    renderToString(
      <GameScreen game={game} onScoreHand={noop} onEditHand={noop} onPlayers={noop} onHome={noop} />,
    ),
  )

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
    let game = startNewGame(SAMPLE_PLAYERS, '2026-12-04')
    game = leaveGame(leaveGame(leaveGame(game, 'NA'), 'CU'), 'NI')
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
