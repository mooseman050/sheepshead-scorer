import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('shows the Phase 0 greeting', () => {
    const html = renderToString(<App />)

    expect(html).toContain('Hello Sheepshead')
    expect(html).toContain('Phase 0 complete')
  })
})
