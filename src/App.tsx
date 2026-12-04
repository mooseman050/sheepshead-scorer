// The app: which screen is showing, and the game in progress (saved after every change).
import { useEffect, useState } from 'react'
import './App.css'
import { currentTotals, draftNextHand, recordHand, startNewGame, type Game, type HandEntry, type Player } from './engine'
import { todayISO } from './format'
import { GameScreen } from './screens/GameScreen'
import { HandScreen } from './screens/HandScreen'
import { PlayersScreen } from './screens/PlayersScreen'
import { SetupScreen } from './screens/SetupScreen'
import { StartScreen } from './screens/StartScreen'
import { loadCurrentGame, loadLastPlayers, replaceCurrentGame, saveCurrentGame } from './storage'

type Screen = 'start' | 'setup' | 'game' | 'players' | 'hand'

function App() {
  const [game, setGame] = useState<Game | null>(() => loadCurrentGame())
  const [screen, setScreen] = useState<Screen>('start')

  // The phone's Back button/gesture goes to the previous screen instead of leaving the app.
  useEffect(() => {
    history.replaceState({ screen: 'start' }, '')
    const onBack = (e: PopStateEvent) => {
      setScreen((e.state?.screen as Screen | undefined) ?? 'start')
      window.scrollTo(0, 0)
    }
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])

  /** Opens a screen. `replace` = don't let Back return to the current screen. */
  function go(next: Screen, replace = false) {
    if (replace) history.replaceState({ screen: next }, '')
    else history.pushState({ screen: next }, '')
    setScreen(next)
    window.scrollTo(0, 0)
  }

  function changeGame(next: Game) {
    setGame(next)
    saveCurrentGame(next)
  }

  function startGame(players: Player[]) {
    const fresh = startNewGame(players, todayISO())
    replaceCurrentGame(fresh)
    setGame(fresh)
    go('game', true)
  }

  /** Saves a newly scored hand and goes back to the game screen. */
  function scoreHand(hand: HandEntry) {
    if (!game) return
    changeGame(recordHand(game, hand))
    setScreen('game')
    history.back() // so the phone's Back button doesn't reopen the hand
  }

  if (screen === 'setup') {
    return <SetupScreen lastPlayers={loadLastPlayers()} onStart={startGame} onCancel={() => history.back()} />
  }
  if (game && screen === 'game') {
    return (
      <GameScreen
        game={game}
        onScoreHand={() => go('hand')}
        onPlayers={() => go('players')}
        onHome={() => go('start')}
      />
    )
  }
  if (game && screen === 'hand') {
    return (
      <HandScreen
        game={game}
        initialHand={draftNextHand(game)}
        scoresBefore={currentTotals(game)}
        onScore={scoreHand}
        onCancel={() => history.back()}
      />
    )
  }
  if (game && screen === 'players') {
    return <PlayersScreen game={game} onChange={changeGame} onDone={() => history.back()} />
  }
  return <StartScreen game={game} onContinue={() => go('game')} onNewGame={() => go('setup')} />
}

export default App
