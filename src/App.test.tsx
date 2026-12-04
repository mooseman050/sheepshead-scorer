import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App (temporary Phase 1 math check)', () => {
  it('shows the SPEC 6.1 game with the final money totals', () => {
    const html = renderToString(<App />)

    expect(html).toContain('Phase 1 math check')
    for (const money of ['$0.50', '$3.25', '$1.00', '−$1.00', '$0.75', '−$5.50']) {
      expect(html).toContain(money)
    }
    expect(html).toContain('Dealer: <!-- -->Big P')
  })
})
