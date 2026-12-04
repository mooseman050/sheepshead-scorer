import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from './App'
import {
  addPlayerToGame,
  currentTotals,
  draftNextHand,
  leaveGame,
  recordHand,
  setBump,
  togglePartner,
  togglePicker,
  startNewGame,
  type Game,
  type HandEntry,
} from './engine'
import { SAMPLE_PLAYERS } from './engine/sampleGame'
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

describe('temporary game screen', () => {
  it('shows hand 1, seat 1 dealing, and who sits out (from the engine)', () => {
    const game = startNewGame(SAMPLE_PLAYERS, '2026-12-04')
    const html = text(renderToString(<GameScreen game={game} onScoreHand={noop} onPlayers={noop} onHome={noop} />))
    expect(html).toContain('Hand 1 · Dealer: Commy')
    // 7 players, Commy deals → Commy and Big P sit.
    expect(html.match(/Sits out/g)).toHaveLength(2)
    expect(html.match(/>Plays</g)).toHaveLength(5)
  })

  it('a player added later appears in the last seat at 0', () => {
    const game = addPlayerToGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'), 'Dan', 'DA')
    const html = text(renderToString(<GameScreen game={game} onScoreHand={noop} onPlayers={noop} onHome={noop} />))
    expect(html).toContain('>DA<')
  })
})

describe('game screen: scoring hands', () => {
  it('has a Score next hand button and no hands yet', () => {
    const game = startNewGame(SAMPLE_PLAYERS, '2026-12-04')
    const html = text(renderToString(<GameScreen game={game} onScoreHand={noop} onPlayers={noop} onHome={noop} />))
    expect(html).toContain('Score next hand')
    expect(html).toContain('No hands yet.')
  })

  it('lists hands played with updated totals', () => {
    let game = startNewGame(SAMPLE_PLAYERS, '2026-12-04')
    game = recordHand(game, togglePartner(togglePicker(draftNextHand(game), 'NA'), 'NI'))
    const html = text(renderToString(<GameScreen game={game} onScoreHand={noop} onPlayers={noop} onHome={noop} />))
    expect(html).toContain('Nacho picked with Nicki · Won')
    expect(html).toContain('Hand 2 · Dealer: Nacho')
    expect(html).toContain('−1') // Curran, Steph, OS
  })

  it('Score next hand is disabled, with the reason, when fewer than 5 are active', () => {
    let game = startNewGame(SAMPLE_PLAYERS, '2026-12-04')
    game = leaveGame(leaveGame(leaveGame(game, 'NA'), 'CU'), 'NI')
    const html = text(renderToString(<GameScreen game={game} onScoreHand={noop} onPlayers={noop} onHome={noop} />))
    expect(html).toContain('Only 4 active players — need at least 5 to score')
    expect(html).toMatch(/disabled="">Score next hand/)
  })
})

describe('hand scoring screen', () => {
  const render = (game: Game, hand: HandEntry = draftNextHand(game)) =>
    text(
      renderToString(
        <HandScreen
          game={game}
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
})
