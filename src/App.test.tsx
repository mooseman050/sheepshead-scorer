import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import App, { type GroupActions } from './App'
import { createMemoryBackend } from './group/memoryBackend'
import { newScorer, type Scorer } from './group/scorer'
import { Root } from './Root'
import { WelcomeScreen } from './screens/WelcomeScreen'
import {
  addPlayerToGame,
  currentTotals,
  draftNextHand,
  handForEdit,
  addDoublers,
  leaveGame,
  addOneToNextMultiplier,
  recordHand,
  setBump,
  setNextDealer,
  togglePartner,
  togglePicker,
  startNewGame,
  type Game,
  type HandEntry,
  type Profile,
  withProfiles,
} from './engine'
import { buildSampleGame, SAMPLE_PLAYERS } from './engine/sampleGame'
import { type ScoreUnit } from './format'
import { GameScreen } from './screens/GameScreen'
import { GroupSettingsScreen } from './screens/GroupSettingsScreen'
import { InGroupScreen } from './screens/InGroupScreen'
import { JoinScreen } from './screens/JoinScreen'
import { HandScreen } from './screens/HandScreen'
import { PaymentScreen } from './screens/PaymentScreen'
import { PlayersScreen } from './screens/PlayersScreen'
import { SetupScreen } from './screens/SetupScreen'
import { FinalScreen } from './screens/FinalScreen'
import { newestFirst, PastGameLine, PastGamesScreen } from './screens/PastGamesScreen'
import { daysLeftText, TrashScreen } from './screens/TrashScreen'
import { LockedScreen } from './screens/LockedScreen'
import { InviteCard, textMeLink } from './components/InviteCard'
import { addLatePayment } from './engine'
import { RosterScreen } from './screens/RosterScreen'
import { ScorerPickerDialog, scorerFirstChoices } from './components/ScorerDialogs'
import { ProfileForm } from './components/ProfileForm'
import { PlayerStatsScreen } from './screens/StatsScreen'
import { buildStats, gameStats } from './engine'

const noop = () => {}
const text = (html: string) => html.replace(/<!-- -->/g, '')

const GROUP = { id: 'K7QM3XWP9TRB', name: 'Thursday Sheepshead', practice: false }
const PRACTICE = { id: '222222222222', name: 'Testing', practice: true }
const noActions: GroupActions = {
  saveGame: noop,
  startGame: noop,
  discardGame: noop,
  rename: noop,
  loadData: async () => ({ currentGame: null, lastPlayers: null, pastGames: [] }),
  planImport: async () => ({ setGame: null, setLastPlayers: null, addPast: [], currentToPast: false, alreadyThere: 0 }),
  applyImport: noop,
  takeOver: async () => 'ok',
  setScorerName: noop,
  setScorerProfile: noop,
  endGame: () => null,
  saveProfile: noop,
  deleteProfile: noop,
  listPastGames: async () => [],
  deletePastGame: async () => {},
  dismissNote: noop,
  dismissLost: noop,
  saveCelebration: noop,
  deleteCelebration: noop,
}
/** This phone, scoring as Mike (by default the app tests are on the scorer's phone). */
const MIKE = newScorer('me', 'Mike', 0)
const renderApp = (game: Game | null, group = GROUP, loaded = true, scorer: Scorer | null = MIKE) =>
  text(
    renderToString(
      <App
        group={group}
        state={loaded ? { game, lastPlayers: null, scorer: game ? scorer : null, rev: 1 } : null}
        sync="synced"
        actions={noActions}
        onLeaveGroup={noop}
        myId="me"
        scorerName="Mike"
      />,
    ),
  )

describe('start screen', () => {
  it('with no game: New Game, Past Games and Roster; no Continue, End game or Discard', () => {
    const html = renderApp(null)
    expect(html).toContain('New Game')
    expect(html).toContain('Past Games')
    expect(html).toContain('Roster')
    expect(html).not.toContain('Coming soon')
    expect(html).not.toContain('Continue Game')
    expect(html).not.toContain('End game')
    expect(html).not.toContain('Discard game')
  })

  it('with a game in progress: Continue Game and Discard game', () => {
    const html = renderApp(startNewGame(SAMPLE_PLAYERS, '2026-12-04'))
    expect(html).toContain('Continue Game')
    expect(html).toContain('7 players · Hand 1')
    expect(html).toContain('Discard game')
  })

  it('shows which group this phone is in, live status, and a way to the group settings', () => {
    const html = renderApp(null)
    expect(html).toContain('Thursday Sheepshead')
    expect(html).toContain('Group ⚙')
    expect(html).toContain('Live: in step with the group')
    expect(html).not.toContain('PRACTICE')
  })

  it('a practice group is clearly marked', () => {
    const html = renderApp(null, PRACTICE)
    expect(html).toContain('PRACTICE')
    expect(html).toContain('Testing')
  })

  it('while the group’s games are loading: no game buttons yet', () => {
    const html = renderApp(null, GROUP, false)
    expect(html).toContain('Loading the group’s games')
    expect(html).not.toContain('New Game')
  })

  it('has Export backup (never backed up yet) and Import backup', () => {
    const html = renderApp(null)
    expect(html).toContain('Export backup')
    expect(html).toContain('Last backup: Never')
    expect(html).toContain('Import backup')
  })
})

describe('phone not in a group yet', () => {
  it('opens on the welcome screen: join with a link or code; creating groups is turned off', () => {
    const html = text(renderToString(<Root backend={createMemoryBackend()} />))
    expect(html).toContain('Join your group')
    expect(html).toContain('Paste the invite link, or type the code')
    expect(html).not.toContain('Create one')
    expect(html).toContain('ask someone in your group for the invite link')
  })

  it('“Create a group” only shows with ?create in the address (for whoever turns it back on)', () => {
    const html = text(
      renderToString(<WelcomeScreen backend={createMemoryBackend()} hasOldGames={false} allowCreate onJoin={noop} onCreated={noop} />),
    )
    expect(html).toContain('No group yet? Create one')
  })

  it('the join screen looks the group up first', () => {
    const html = text(
      renderToString(
        <JoinScreen backend={createMemoryBackend()} code="K7QM3XWP9TRB" current={PRACTICE} onJoined={noop} onCancel={noop} />,
      ),
    )
    expect(html).toContain('Finding the group')
  })

  it('after joining in Safari on an iPhone: Copy invite, add to the home screen, then paste it there', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 })
    try {
      const html = text(renderToString(<InGroupScreen group={GROUP} code={GROUP.id} how="joined" onDone={noop} />))
      expect(html).toContain('You’re in!')
      expect(html).toContain('Copy invite')
      expect(html).toContain('Add to Home Screen')
      expect(html).toContain('Tap <b>Paste</b>, then <b>Join</b>')
      expect(html).toContain('K7QM-3XWP-9TRB')
      // The first time in: save the link somewhere safe.
      expect(html).toContain('Save your invite link')
      expect(html).toContain('Text me my invite link')
      expect(html).toContain('sms:?&amp;body=')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('after joining in Chrome on Android: install, and it’s already in the group', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9)', maxTouchPoints: 5 })
    try {
      const html = text(renderToString(<InGroupScreen group={GROUP} code={GROUP.id} how="joined" onDone={noop} />))
      expect(html).toContain('Install app')
      expect(html).toContain('already in this group')
      expect(html).not.toContain('Copy invite')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('after creating a group: the invite code and link', () => {
    const html = text(renderToString(<InGroupScreen group={PRACTICE} code={PRACTICE.id} how="created" onDone={noop} />))
    expect(html).toContain('Group created')
    expect(html).toContain('2222-2222-2222')
    expect(html).toContain('#join=222222222222')
    expect(html).toContain('PRACTICE')
  })
})

describe('group settings', () => {
  it('name, invite link and code, which group this phone is in, and leaving', () => {
    const html = text(
      renderToString(<GroupSettingsScreen group={GROUP} sync="pending" onRename={noop} onLeaveGroup={noop} onDone={noop} />),
    )
    expect(html).toContain('This phone is in')
    expect(html).toContain('Real group')
    expect(html).toContain('Thursday Sheepshead')
    expect(html).toContain('K7QM-3XWP-9TRB')
    expect(html).toContain('https://mooseman050.github.io/sheepshead-scorer/#join=K7QM3XWP9TRB')
    expect(html).toContain('Copy link')
    expect(html).toContain('will sync when you’re back online')
    expect(html).toContain('Leave this group on this phone')
  })

  it('a practice group says so', () => {
    const html = text(
      renderToString(<GroupSettingsScreen group={PRACTICE} sync="synced" onRename={noop} onLeaveGroup={noop} onDone={noop} />),
    )
    expect(html).toContain('PRACTICE')
    expect(html).toContain('Practice group: for testing')
  })
})

/** The SPEC 6.1 players as roster profiles (with Steve archived). */
const ROSTER: Profile[] = [
  ...SAMPLE_PLAYERS.map((p) => ({ id: p.id, name: p.name, nickname: p.nickname, venmo: '', archived: false })),
  { id: 'SV', name: 'Steve', nickname: 'SV', venmo: '', archived: true },
]

describe('setup screen: picking players from the roster (SPEC 5.2, 5.11)', () => {
  const setup = (lastPlayers: Game['players'] | null) =>
    text(renderToString(<SetupScreen roster={ROSTER} lastPlayers={lastPlayers} onCreateProfile={noop} onStart={noop} onCancel={noop} />))

  it('"Same as last game", with the last game’s nicknames in seat order', () => {
    const html = setup(SAMPLE_PLAYERS.map((p) => ({ ...p, profileId: p.id })))
    expect(html).toContain('Same as last game')
    expect(html).toContain('CO · NA · CU · NI · ST · OS · BP')
  })

  it('no last game: no shortcut; the roster to tap (archived left out) and + New player', () => {
    const html = setup(null)
    expect(html).not.toContain('Same as last game')
    expect(html).toContain('Who’s playing?')
    expect(html).toContain('Other Steph')
    expect(html).not.toContain('Steve')
    expect(html).toContain('+ New player')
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
  )
    // read the status bar as one line
    .replace(/<button type="button" class="dealer-tap"[^>]*>(.*?)<span class="dealer-caret"[^>]*>▾<\/span><\/button>/g, '$1')
    .replace(/<span class="status-part">([^<]*)<\/span>/g, '$1')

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
    expect(html).toContain('<td class="cell out dealer">−5<span class="visually-hidden"> (dealer)</span></td>')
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
    // Every player gets P, ★ and 🪑, sitting or not.
    expect(html.match(/role-button picker/g)).toHaveLength(7)
    expect(html.match(/role-button partner/g)).toHaveLength(7)
    expect(html.match(/role-button sitting/g)).toHaveLength(7)
    // 🪑 is pressed for the two sitters (Commy and Big P), not for the others.
    expect(html.match(/class="role-button sitting" aria-pressed="true"/g)).toHaveLength(2)
    expect(html).toContain('aria-pressed="true" aria-label="Commy is sitting">🪑</button>')
    expect(html).toContain('aria-pressed="false" aria-label="Nacho is sitting">🪑</button>')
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

  it('buttons: Add doublers, Payment, Points / $ and Players; no Nobody picked or Undo pass', () => {
    const html = renderGame(buildSampleGame())
    for (const label of ['Add doublers', 'Payment', 'Players']) expect(html).toContain(`>${label}<`)
    expect(html).not.toContain('Nobody picked')
    expect(html).not.toContain('Undo pass')
  })

  it('command box: the multiplier is a button (tap +1, hold to type), x1 plain, badge from x2', () => {
    const game = buildSampleGame()
    const plain = renderGame(game)
    expect(plain).toContain('Hand 7 · Dealer: Big P')
    expect(plain).toMatch(/<button type="button" class="multiplier-tap" aria-label="Multiplier x1\. Tap to add one, press and hold to type a number\."[^>]*>x1<\/button>/)
    expect(plain).not.toContain('Doublers left')
    const html = renderGame(addOneToNextMultiplier(addDoublers(game, 2)))
    expect(html).toMatch(/class="multiplier-tap multiplier-badge"[^>]*>x3 TRIPLER<\/button><span class="status-part doublers-left">Doublers left: 2<\/span>/)
  })

  it('doublers left: blank x2 rows after the last scored hand, numbered with the hands to come', () => {
    const html = renderGame(addDoublers(buildSampleGame(), 2))
    const rows = [...html.matchAll(/<tr class="grid-upcoming"[^>]*><th scope="row" class="col-num">(\d+)<\/th><td class="col-code">x2<\/td>/g)]
    expect(rows.map((m) => m[1])).toEqual(['7', '8'])
    // They come after the last scored row (the $2 payment), which is marked for scrolling.
    expect(html.indexOf('data-last=""')).toBeLessThan(html.indexOf('grid-upcoming'))
    expect(html.match(/data-last=""/g)).toHaveLength(1)
  })

  it('payment rows can be tapped to edit', () => {
    expect(renderGame(buildSampleGame())).toContain('aria-label="Payment BP → CO $2.00. Tap to edit or remove."')
  })

  it('a player who left: slim "Steph left" row, grayed column, and a "Steph rejoined" row', () => {
    let game = leaveGame(buildSampleGame(), 'ST')
    let html = renderGame(game)
    expect(html).toContain('<tr class="status-note leave" data-index="7" data-last=""><td colSpan="9"><span>Steph left</span>')
    expect(html).toContain('<th scope="col" class="left-game">')
    game = recordHand(game, togglePicker(draftNextHand(game), 'CO'))
    html = renderGame(game)
    expect(html).toContain('<td class="cell out">−4</td>') // Steph gray at her old score
  })
})

describe('score view: choosing the dealer', () => {
  it('"Dealer: …" in the command box is a button showing the chosen dealer’s full name', () => {
    const game = setNextDealer(buildSampleGame(), 'NI')
    const raw = text(
      renderToString(
        <GameScreen
          game={game}
          onChange={noop}
          unit="points"
          onToggleUnit={noop}
          onScoreHand={noop}
          onEditHand={noop}
          onPayment={noop}
          onPlayers={noop}
          onHome={noop}
        />,
      ),
    )
    expect(raw).toContain('class="dealer-tap" aria-label="Dealer: Nicki. Tap to choose who deals next."')
    expect(renderGame(game)).toContain('Hand 7 · Dealer: Nicki')
  })
})

describe('hand scoring screen: no Nobody picked button', () => {
  it('is gone; the multiplier button is still there', () => {
    const game = buildSampleGame()
    const html = text(
      renderToString(
        <HandScreen
          players={game.players}
          scoresBefore={currentTotals(game)}
          initialHand={draftNextHand(addOneToNextMultiplier(game))}
          onScore={noop}
          onCancel={noop}
        />,
      ),
    )
    expect(html).not.toContain('Nobody picked')
    expect(html).toContain('<span class="multiplier-value">x2</span>') // starts with the command box value
  })
})

describe('payment form', () => {
  const game = buildSampleGame()

  it('new payment: from, to, amount at $0 with +$1, +$0.25, Full balance and Clear', () => {
    const html = text(renderToString(<PaymentScreen game={game} editIndex={null} onSave={noop} onCancel={noop} />))
    expect(html).toContain('Who pays?')
    expect(html).toContain('Who gets paid?')
    expect(html).toContain('value="0.00"')
    for (const label of ['+$1.00', '+$0.25', 'Clear']) expect(html).toContain(`>${label}</button>`)
    expect(html).toMatch(/disabled="">Full balance<\/button>/) // until a payer is chosen
    expect(html).not.toMatch(/>\$[125]<\/button>/) // the old $1 / $2 / $5 buttons are gone
    expect(html).toContain('Choose who pays')
    expect(html).not.toContain('Remove this payment')
  })

  it('editing the SPEC 6.1 payment: filled in, with the point change preview and Remove', () => {
    const payment = game.entries[6]
    if (payment.kind !== 'payment') throw new Error('expected a payment')
    const html = text(
      renderToString(<PaymentScreen game={game} editIndex={6} onSave={noop} onRemove={noop} onCancel={noop} />),
    )
    expect(html).toContain('Edit payment')
    expect(html).toContain('value="2.00"')
    expect(html).toMatch(/aria-pressed="true"><span class="pick-name">Big P/)
    expect(html).toContain('+8 points')
    expect(html).toContain('−8 points')
    expect(html).toContain('Big P pays Commy $2.00')
    expect(html).toContain('Remove this payment')
    expect(html).toContain('Big P owes $7.50') // before this payment, for Full balance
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

describe('one scorer at a time: view-only phones (SPEC 5.14)', () => {
  const NACHO = newScorer('nacho-phone', 'Nacho', 0)
  const renderViewing = (scorer: Scorer | null, game = buildSampleGame()) =>
    text(
      renderToString(
        <GameScreen
          game={game}
          onChange={noop}
          unit="points"
          onToggleUnit={noop}
          onScoreHand={noop}
          onEditHand={noop}
          onPayment={noop}
          onPlayers={noop}
          onHome={noop}
          viewing={{ scorer, onTakeOver: noop }}
        />,
      ),
    )

  it('score view: "Viewing · Nacho is scoring" banner with Take over scoring', () => {
    const html = renderViewing(NACHO)
    expect(html).toContain('<b>Viewing</b> · Nacho is scoring')
    expect(html).toContain('Take over scoring')
  })

  it('nothing that changes the game; Points / $ and Home still there', () => {
    const html = renderViewing(NACHO)
    for (const gone of ['Score next hand', 'Add doublers', '>Payment<', '>Players<', 'tap +1', 'dealer-tap', 'Tap to edit']) {
      expect(html).not.toContain(gone)
    }
    expect(html).toContain('Points')
    expect(html).toContain('Home')
    expect(html).toContain('Hand 7 ·</span> <span class="status-part">Dealer: Big P</span>') // plain text, not a button
    expect(html).toContain('Hand 3. Tap to see its details.')
  })

  it('the grid still shows every row', () => {
    const html = renderViewing(NACHO)
    expect(html.match(/class="grid-hand/g)).toHaveLength(6)
    expect(html).toContain('BP → CO $2.00')
  })

  it('a game from before scorers: "Nobody is scoring"', () => {
    expect(renderViewing(null)).toContain('<b>Viewing</b> · Nobody is scoring')
  })

  it('the scorer’s own phone: no banner, all the buttons', () => {
    const html = renderGame(buildSampleGame())
    expect(html).not.toContain('Viewing')
    expect(html).toContain('Score next hand')
  })

  it('start screen on a viewing phone: who is scoring; no Discard; New Game only for the scorer', () => {
    const html = renderApp(buildSampleGame(), GROUP, true, NACHO)
    expect(html).toContain('Viewing · Nacho is scoring')
    expect(html).toContain('Continue Game')
    expect(html).not.toContain('Discard game')
    expect(html).toMatch(/<button type="button" class="button big" disabled="">New Game/)
    expect(html).toContain('Only the scorer can start a new game')
  })

  it('start screen on the scorer’s phone: "You’re scoring (as Mike)", Discard and New Game', () => {
    const html = renderApp(buildSampleGame())
    expect(html).toContain('You’re scoring (as Mike)')
    expect(html).toContain('Discard game')
    expect(html).not.toContain('Only the scorer')
  })

  it('changes that didn’t save are listed until OK', () => {
    const html = text(
      renderToString(
        <App
          group={GROUP}
          state={{ game: buildSampleGame(), lastPlayers: null, scorer: NACHO, rev: 1 }}
          sync="synced"
          actions={noActions}
          onLeaveGroup={noop}
          myId="me"
          scorerName="Mike"
          lost={{ takenBy: 'Nacho', items: ['Payment: Steph paid Nacho $1.00'] }}
        />,
      ),
    )
    expect(html).toContain('This change wasn’t saved')
    expect(html).toContain('Nacho took over scoring while this phone was offline, so it couldn’t be saved. Ask Nacho to enter it again:')
    expect(html).toContain('Payment: Steph paid Nacho $1.00')
  })

  it('group settings: who’s scoring on this phone, changeable', () => {
    const html = text(
      renderToString(
        <GroupSettingsScreen group={GROUP} sync="synced" scorerName="Mike" onRename={noop} onLeaveGroup={noop} onDone={noop} />,
      ),
    )
    expect(html).toContain('Who’s scoring on this phone')
    expect(html).toContain('Mike')
    expect(html).toContain('Change')
  })
})

describe('take over: connection and presence (SPEC 5.14)', () => {
  const NACHO = newScorer('nacho-phone', 'Nacho', 0)
  const banner = (props: { online?: boolean; scorerOffline?: boolean; busy?: boolean }) =>
    text(
      renderToString(
        <GameScreen
          game={buildSampleGame()}
          onChange={noop}
          unit="points"
          onToggleUnit={noop}
          onScoreHand={noop}
          onEditHand={noop}
          onPayment={noop}
          onPlayers={noop}
          onHome={noop}
          viewing={{ scorer: NACHO, onTakeOver: noop, ...props }}
        />,
      ),
    )

  it('offline: Take over scoring is disabled, with the reason', () => {
    const html = banner({ online: false })
    expect(html).toMatch(/<button type="button" class="button take-over" disabled="">Take over scoring/)
    expect(html).toContain('You need a connection to take over scoring.')
  })

  it('online: Take over scoring can be tapped, no reason shown', () => {
    const html = banner({ online: true })
    expect(html).toMatch(/<button type="button" class="button take-over">Take over scoring/)
    expect(html).not.toContain('You need a connection')
  })

  it('the scorer’s phone looks offline: the banner says so', () => {
    expect(banner({ scorerOffline: true })).toContain('Nacho is scoring<span class="scorer-offline"> · offline</span>')
    expect(banner({ scorerOffline: false })).not.toContain('· offline')
  })

  it('waiting for the database to confirm: “Taking over…”', () => {
    expect(banner({ busy: true })).toContain('Taking over…')
  })
})

describe('Phase 6c: profiles, End game, Past Games', () => {
  const NACHO = newScorer('nacho-phone', 'Nacho', 0)

  it('start screen: End game only on the scorer’s phone', () => {
    expect(renderApp(buildSampleGame())).toContain('End game')
    expect(renderApp(buildSampleGame(), GROUP, true, NACHO)).not.toContain('End game')
  })

  it('a renamed profile shows its new name and nickname in the game', () => {
    const game = { ...buildSampleGame(), players: buildSampleGame().players.map((p) => ({ ...p, profileId: p.id })) }
    const renamed = ROSTER.map((p) => (p.id === 'BP' ? { ...p, name: 'Big Paul', nickname: 'BIGP' } : p))
    const html = text(
      renderToString(
        <App
          group={GROUP}
          state={{ game, lastPlayers: null, scorer: MIKE, rev: 1 }}
          sync="synced"
          actions={noActions}
          onLeaveGroup={noop}
          myId="me"
          scorerName="Mike"
          roster={renamed}
        />,
      ),
    )
    expect(html).toContain('Continue Game')
    const grid = renderGame(withProfiles(game, renamed))
    expect(grid).toContain('BIGP')
    expect(grid).not.toContain('>BP<')
  })

  it('a note (e.g. a game ended automatically) shows until OK', () => {
    const html = text(
      renderToString(
        <App
          group={GROUP}
          state={{ game: null, lastPlayers: null, scorer: null, rev: 1 }}
          sync="synced"
          actions={noActions}
          onLeaveGroup={noop}
          notes={[{ title: 'Game ended automatically', message: 'Your game from Fri, Dec 4 was ended automatically…' }]}
        />,
      ),
    )
    expect(html).toContain('Game ended automatically')
    expect(html).toContain('Your game from Fri, Dec 4')
  })

  it('final totals: every player in points and dollars, highest first', () => {
    const html = text(renderToString(<FinalScreen game={buildSampleGame()} onDone={noop} />))
    expect(html).toContain('Final totals')
    expect(html).toContain('6 hands')
    expect(html.indexOf('Nacho')).toBeLessThan(html.indexOf('Big P'))
    expect(html).toContain('$3.25') // Nacho 13 points
    expect(html).toContain('−$5.50') // Big P −22 points
  })

  it('a past game in the list: date, hands, players, biggest winner and loser, labels', () => {
    const game = { ...buildSampleGame(), startedOffline: true }
    const html = text(renderToString(<PastGameLine past={{ id: 'g', game, source: 'auto-ended' }} roster={[]} />))
    expect(html).toContain('Thu, Dec 3 · 6 hands')
    expect(html).toContain('CO · NA · CU · NI · ST · OS · BP')
    expect(html).toContain('Biggest winner: Nacho +13 (+$3.25)')
    expect(html).toContain('Biggest loser: Big P −30 (−$7.50)')
    expect(html).toContain('Started offline')
    expect(html).toContain('Ended automatically')
  })

  it('past games are listed newest first', () => {
    const g = (date: string, savedAt: number) => ({ id: date + savedAt, game: { ...buildSampleGame(), date }, savedAt })
    expect(newestFirst([g('2026-11-01', 1), g('2026-12-01', 1), g('2026-12-01', 5)]).map((p) => p.id)).toEqual([
      '2026-12-015',
      '2026-12-011',
      '2026-11-011',
    ])
  })

  it('a past game opens read-only: the grid, Points / $, Back and Delete; nothing to change it', () => {
    const html = text(
      renderToString(
        <GameScreen
          game={buildSampleGame()}
          archived={{ title: 'Thu, Dec 3 · 6 hands', labels: ['Started offline'], onBack: noop, onDelete: noop }}
          onChange={noop}
          unit="money"
          onToggleUnit={noop}
          onScoreHand={noop}
          onEditHand={noop}
          onPayment={noop}
          onPlayers={noop}
          onHome={noop}
        />,
      ),
    )
    expect(html).toContain('Thu, Dec 3 · 6 hands')
    expect(html).toContain('Started offline')
    expect(html).toContain('Back')
    expect(html).toContain('Delete')
    expect(html).toContain('Points')
    expect(html).toContain('−$5.50')
    for (const gone of ['Score next hand', 'Add doublers', 'Payment<', 'Players<', 'Take over', 'Dealer:']) {
      expect(html).not.toContain(gone)
    }
  })

  it('roster: active profiles, + New player, archived hidden until asked', () => {
    const html = text(renderToString(<RosterScreen roster={ROSTER} played={new Set()} onSave={noop} onDelete={noop} onDone={noop} />))
    expect(html).toContain('Roster')
    expect(html).toContain('+ New player')
    expect(html).toContain('Commy')
    expect(html).not.toContain('Steve')
    expect(html).toContain('Show archived (1)')
  })

  it('players screen: add a player from the roster (those already playing aren’t offered)', () => {
    const game = startNewGame(SAMPLE_PLAYERS.slice(0, 5).map((p) => ({ ...p, profileId: p.id })), '2026-12-04')
    const html = text(renderToString(<PlayersScreen game={game} roster={ROSTER} onChange={noop} onDone={noop} />))
    expect(html).toContain('Tap someone from the roster')
    expect(html).toContain('Other Steph')
    expect(html).toContain('Big P')
    expect(html.match(/class="pick-name">Commy</g)).toBeNull()
    expect(html).toContain('+ New player')
  })

  it('"Who’s scoring on this phone?" is a pick from the roster', () => {
    const html = text(renderToString(<ScorerPickerDialog roster={ROSTER} onPick={noop} onCreate={noop} onCancel={noop} />))
    expect(html).toContain('Who’s scoring on this phone?')
    expect(html).toContain('Nacho')
    expect(html).toContain('+ New player')
  })

  it('"Who’s scoring on this phone?": the game’s players first, then “Other players…” for everyone else', () => {
    const first = ['NA', 'NI', undefined, 'not-in-roster']
    expect(scorerFirstChoices(ROSTER, first).map((p) => p.name)).toEqual(['Nacho', 'Nicki'])
    const html = text(renderToString(<ScorerPickerDialog roster={ROSTER} first={first} onPick={noop} onCreate={noop} onCancel={noop} />))
    expect(html).toContain('Players in this game:')
    expect(html).toContain('Nacho')
    expect(html).toContain('Other players…')
    expect(html).not.toContain('Commy')
    expect(html).not.toContain('+ New player')
  })

  it('the new player form: name, nickname, optional Venmo, and “Save to roster” or “Guest (this game only)”', () => {
    const html = text(renderToString(<ProfileForm roster={ROSTER} allowGuest onSave={noop} onCancel={noop} />))
    expect(html).toContain('Venmo username (optional)')
    expect(html).toContain('Save to roster')
    expect(html).toContain('Guest (this game only)')
    // Editing someone in the Roster doesn't offer it.
    expect(text(renderToString(<ProfileForm roster={ROSTER} profile={ROSTER[0]} onSave={noop} onCancel={noop} />))).not.toContain('Guest')
  })

  it('roster: guests are kept apart, with “Add to roster”', () => {
    const guest = { id: 'JO', name: 'Joe', nickname: 'JO', venmo: '', archived: false, guest: true }
    const html = text(renderToString(<RosterScreen roster={[...ROSTER, guest]} played={new Set()} onSave={noop} onDelete={noop} onDone={noop} />))
    expect(html).toContain('Show guests (1)')
    expect(html).not.toContain('Joe')
  })
})

describe('bump celebration: sound banner on viewers’ phones (SPEC 5.8)', () => {
  const OTHER = newScorer('someone-else', 'Nacho', 0)
  it('a phone viewing a game in progress asks for a tap to turn on sounds', () => {
    expect(renderApp(buildSampleGame(), GROUP, true, OTHER)).toContain('Tap to turn on sounds 🔊')
  })
  it('the scorer’s phone doesn’t (it gets its tap when Score is tapped)', () => {
    expect(renderApp(buildSampleGame(), GROUP, true, newScorer('me', 'Mike', 0))).not.toContain('Tap to turn on sounds')
  })
  it('no game in progress: no banner', () => {
    expect(renderApp(null)).not.toContain('Tap to turn on sounds')
  })
})

describe('Phase 6d-2 part 2: past games, Who owes what, Trash, invites', () => {
  const lateGame = addLatePayment(buildSampleGame(), { kind: 'payment', fromId: 'BP', toId: 'CO', amountCents: 200 }, '2026-12-06')
  const archivedScreen = (game: Game, extra: object = {}) =>
    text(
      renderToString(
        <GameScreen
          game={game}
          archived={{ title: 'Thu, Dec 3 · 6 hands', labels: [], onBack: noop, onDelete: noop, settled: '$4.50 still owed', onPayment: noop, onEditPayment: noop, ...extra }}
          onChange={noop}
          unit="points"
          onToggleUnit={noop}
          onScoreHand={noop}
          onEditHand={noop}
          onPayment={noop}
          onPlayers={noop}
          onHome={noop}
        />,
      ),
    )

  it('a past game: still locked, but with a Payment button and how much is still owed', () => {
    const html = archivedScreen(buildSampleGame())
    expect(html).toContain('Payment</button>')
    expect(html).toContain('$4.50 still owed')
    expect(html).not.toContain('Score next hand')
  })

  it('a payment recorded later shows dated, and only it can be tapped to change', () => {
    const html = archivedScreen(lateGame)
    expect(html).toContain('BP → CO $2.00 · paid Dec 6')
    expect(html).toContain('aria-label="Payment BP → CO $2.00 · paid Dec 6. Tap to edit or remove."')
    // The game's own payment stays locked.
    expect(html).toContain('aria-label="Payment BP → CO $2.00"')
  })

  it('the payment form for a past game says which game, and can start filled in', () => {
    const html = text(
      renderToString(
        <PaymentScreen
          game={buildSampleGame()}
          editIndex={null}
          start={{ fromId: 'BP', toId: 'NA', amountCents: 550 }}
          pastTitle="Dec 3"
          onSave={noop}
          onCancel={noop}
        />,
      ),
    )
    expect(html).toContain('On the Dec 3 game')
    expect(html).toContain('Big P pays Nacho $5.50')
    expect(html).toContain('value="5.50"')
  })

  const past = [
    { id: 'g1', game: buildSampleGame(), source: 'ended' as const, savedAt: 1 },
    { id: 'g2', game: { ...buildSampleGame(), date: '2026-11-20' }, source: 'ended' as const, savedAt: 1, deletedAt: Date.UTC(2026, 11, 1) },
  ]

  it('Past Games: each game says Settled or how much is still owed; trashed games are out, with a link to the Trash', () => {
    const html = text(
      renderToString(
        <PastGamesScreen past={past} roster={[]} tab="games" onTab={noop} onOpen={noop} onSettle={noop} onTrash={noop} onDone={noop} />,
      ),
    )
    expect(html).toContain('$6.50 still owed')
    expect(html).toContain('Thu, Dec 3')
    expect(html).not.toContain('Fri, Nov 20')
    expect(html).toContain('Trash (1)')
  })

  it('Who owes what tab: totals per player with the breakdown, owed and owing, trashed games left out', () => {
    const html = text(
      renderToString(
        <PastGamesScreen past={past} roster={[]} tab="owes" onTab={noop} onOpen={noop} onSettle={noop} onTrash={noop} onDone={noop} />,
      ),
    )
    expect(html).toContain('Big P owes $5.50 total: $5.50 from Dec 3')
    expect(html).toContain('Nacho is owed $3.25 total')
    expect(html).toContain('Is owed')
    expect(html).toContain('Tap a game to record a payment')
  })

  it('Trash: deleted games with days left and Restore', () => {
    const html = text(renderToString(<TrashScreen past={past} roster={[]} onRestore={noop} onDone={noop} now={Date.UTC(2026, 11, 4)} />))
    expect(html).toContain('Fri, Nov 20')
    expect(html).not.toContain('Thu, Dec 3')
    expect(html).toContain('Restore')
    expect(html).toContain('Deleted for good in 27 days')
    expect(daysLeftText(0, 29.5 * 24 * 3600 * 1000)).toBe('Deleted for good in 1 day')
  })

  it('invite card: Text me my invite link, and Make a new invite link when allowed', () => {
    const html = text(renderToString(<InviteCard code="K7QM3XWP9TRB" groupName="Thursday" onNewInvite={async () => ({ ok: true, code: 'x' })} />))
    expect(html).toContain('Text me my invite link')
    expect(html).toContain('Make a new invite link')
    expect(textMeLink('Thursday', 'https://x/#join=K7QM3XWP9TRB')).toBe(
      'sms:?&body=' + encodeURIComponent('My Sheepshead Scorer invite for “Thursday”: https://x/#join=K7QM3XWP9TRB'),
    )
    expect(text(renderToString(<InviteCard code="K7QM3XWP9TRB" groupName="Thursday" />))).not.toContain('Make a new invite link')
  })

  it('group settings show the current invite code, not the group’s first one', () => {
    const html = text(
      renderToString(
        <GroupSettingsScreen group={GROUP} inviteCode="AAAABBBBCCCC" sync="synced" onRename={noop} onLeaveGroup={noop} onDone={noop} />,
      ),
    )
    expect(html).toContain('AAAA-BBBB-CCCC')
    expect(html).not.toContain('K7QM-3XWP-9TRB')
  })

  it('a phone locked out by a new invite link is asked for the new one', () => {
    const html = text(renderToString(<LockedScreen group={GROUP} onJoin={noop} onLeave={noop} />))
    expect(html).toContain('New invite link needed')
    expect(html).toContain('Use a different group')
  })
})

describe('Pay with Venmo on the payment form (SPEC 5.6)', () => {
  // The sample game's players, linked to roster profiles; only Nacho has a Venmo username.
  const sample = buildSampleGame()
  const game = { ...sample, players: sample.players.map((p) => ({ ...p, profileId: `p-${p.id}` })) }
  const roster = game.players.map((p) => ({
    id: `p-${p.id}`,
    name: p.name,
    nickname: p.nickname,
    venmo: p.id === 'NA' ? 'nacho-v' : '',
    archived: false,
  }))
  const plain = (html: string) => text(html).replace(/<[^>]+>/g, '')
  const form = (start: { fromId: string; toId: string; amountCents: number } | null, extra = {}) =>
    text(
      renderToString(
        <PaymentScreen game={game} editIndex={null} start={start} roster={roster} onSaveProfile={noop} onSave={noop} onCancel={noop} {...extra} />,
      ),
    )

  it('once payer, person paid and amount are chosen: a QR code, one line, and Open Venmo on this phone', () => {
    const html = form({ fromId: 'BP', toId: 'NA', amountCents: 550 })
    const link = 'https://venmo.com/nacho-v?txn=pay&amp;amount=5.50&amp;note=Sheepshead%20Dec%203'
    expect(html).toContain('Pay with Venmo')
    expect(html).toContain('<svg') // the QR code
    expect(plain(html)).toContain('Big P: scan this with your phone’s camera to open your Venmo, ready to pay Nacho $5.50.')
    expect(html).toContain(`href="${link}"`)
    expect(html).toContain('Open Venmo on this phone</a>')
    expect(plain(html)).toContain('@nacho-v · $5.50 · “Sheepshead Dec 3”')
  })

  it('nothing is recorded by itself: the button says Record payment', () => {
    const html = form({ fromId: 'BP', toId: 'NA', amountCents: 550 })
    expect(plain(html)).toContain('Once it has, tap Record payment.')
    expect(html).toMatch(/>Record payment<\/button>/)
  })

  it('without a Venmo username for the person paid: a link to add it, and no QR code', () => {
    const html = form({ fromId: 'BP', toId: 'CO', amountCents: 200 })
    expect(plain(html)).toContain('Add Commy’s Venmo username in the roster to use Venmo.')
    expect(html).toMatch(/<button[^>]*>Commy’s Venmo username<\/button>/)
    expect(html).not.toContain('<svg')
    expect(html).not.toContain('Open Venmo')
  })

  it('not shown until all three are chosen, or for an amount of $0', () => {
    expect(form(null)).not.toContain('Venmo')
    expect(form({ fromId: 'BP', toId: 'NA', amountCents: 0 })).not.toContain('Venmo')
  })

  it('not offered when editing a payment already recorded (that button stays Save)', () => {
    const html = form(null, { editIndex: 6, onRemove: noop })
    expect(html).toContain('Edit payment')
    expect(html).not.toContain('Venmo')
    expect(html).toMatch(/>Save<\/button>/)
  })

  it('the Venmo username is typed without the @, which is shown in front of the box', () => {
    const html = text(renderToString(<ProfileForm roster={roster} onSave={noop} onCancel={noop} />))
    expect(html).toContain('<span aria-hidden="true">@</span>')
    expect(html).toContain('placeholder="username"')
  })

  it('the roster offers + Venmo for anyone without a username', () => {
    const html = text(renderToString(<RosterScreen roster={roster} played={null} onSave={noop} onDelete={noop} onDone={noop} />))
    expect(html).toContain('aria-label="Add Commy’s Venmo username"')
    expect(html).not.toContain('aria-label="Add Nacho’s Venmo username"')
    expect(html).toContain('@nacho-v')
  })
})

describe('Phase 6e: lifetime stats', () => {
  // The SPEC 6.1 game as a past game, with every player in the roster except Steph, a guest.
  const sample = buildSampleGame()
  const game: Game = { ...sample, players: sample.players.map((p) => ({ ...p, profileId: p.id })) }
  const roster: Profile[] = game.players.map((p) => ({
    id: p.id,
    name: p.name,
    nickname: p.nickname,
    venmo: '',
    archived: false,
    ...(p.id === 'ST' ? { guest: true } : {}),
  }))
  const pastGames = [{ id: 'g1', game, source: 'ended' as const }]
  const stats = buildStats([gameStats('g1', game)], roster)

  it('Stats tab: leaderboards and records with points and dollars; guests left out', () => {
    const html = text(
      renderToString(
        <PastGamesScreen past={pastGames} roster={roster} tab="stats" onTab={noop} onOpen={noop} onSettle={noop} onTrash={noop} onDone={noop} stats={stats} />,
      ),
    )
    expect(html).toContain('From 1 finished game.')
    expect(html).toContain('All time')
    expect(html).toContain(`This year (${new Date().getFullYear()})`)
    // Big P went alone at x3 and was bumped: −24, the biggest losing hand.
    expect(html).toContain('−24 (−$6.00)')
    expect(html).toContain('Picked alone · bumped · x3')
    // His night: −30 from the hands (the $2.00 payment isn't counted).
    expect(html).toContain('−30 (−$7.50)')
    expect(html).toContain('100% (2 of 2)')
    expect(html).toContain('Most times bumped')
    expect(html).not.toContain('>Steph<') // the guest
    expect(html).toContain('Other Steph')
  })

  it('Stats tab with no games says so', () => {
    const html = text(
      renderToString(
        <PastGamesScreen past={[]} roster={roster} tab="stats" onTab={noop} onOpen={noop} onSettle={noop} onTrash={noop} onDone={noop} stats={buildStats([], roster)} />,
      ),
    )
    expect(html).toContain('No finished games yet')
  })

  it('a player’s own page: all their numbers, rates with counts', () => {
    const html = text(
      renderToString(<PlayerStatsScreen profile={roster[1]} stats={stats} filter="all" onFilter={noop} onDone={noop} />),
    )
    expect(html).toContain('Nacho')
    expect(html).toContain('+13 (+$3.25)') // total and best night
    expect(html).toContain('Won 100% (2 of 2)')
    expect(html).toContain('Went alone')
    expect(html).toContain('Trickless')
    expect(html).toContain('dealt 1 · suffered 0')
  })

  it('the start screen has a Stats button', () => {
    const html = text(renderApp(null))
    expect(html).toContain('>Stats<')
  })
})
