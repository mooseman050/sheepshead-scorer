import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from './App'
import { addPlayerToGame, startNewGame } from './engine'
import { SAMPLE_PLAYERS } from './engine/sampleGame'
import { GameScreen } from './screens/GameScreen'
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
    const html = text(renderToString(<GameScreen game={game} onPlayers={noop} onHome={noop} />))
    expect(html).toContain('Hand 1 · Dealer: Commy')
    // 7 players, Commy deals → Commy and Big P sit.
    expect(html.match(/Sits out/g)).toHaveLength(2)
    expect(html.match(/>Plays</g)).toHaveLength(5)
  })

  it('a player added later appears in the last seat at 0', () => {
    const game = addPlayerToGame(startNewGame(SAMPLE_PLAYERS, '2026-12-04'), 'Dan', 'DA')
    const html = text(renderToString(<GameScreen game={game} onPlayers={noop} onHome={noop} />))
    expect(html).toContain('>DA<')
  })
})
