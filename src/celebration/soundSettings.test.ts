// Volume settings are remembered on each phone (SPEC 5.8).
import { describe, expect, it } from 'vitest'
import type { KeyValueStore } from '../storage'
import { audible, DEFAULT_SOUND, loadSoundSettings, saveSoundSettings } from './soundSettings'

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) }
}

describe('sound settings', () => {
  it('start at full volume, no boost, not muted', () => {
    expect(loadSoundSettings(memoryStore())).toEqual(DEFAULT_SOUND)
  })

  it('are remembered', () => {
    const store = memoryStore()
    saveSoundSettings({ volume: 0.4, boost: true, mute: true }, store)
    expect(loadSoundSettings(store)).toEqual({ volume: 0.4, boost: true, mute: true })
  })

  it('a damaged save gives the defaults', () => {
    const store = memoryStore()
    store.setItem('sheepshead.celebrationSound', '{bad')
    expect(loadSoundSettings(store)).toEqual(DEFAULT_SOUND)
  })

  it('muted or at 0% makes no sound', () => {
    expect(audible({ volume: 1, boost: false, mute: true })).toBe(false)
    expect(audible({ volume: 0, boost: false, mute: false })).toBe(false)
    expect(audible(DEFAULT_SOUND)).toBe(true)
  })
})
