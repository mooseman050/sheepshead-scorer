// The celebration's volume settings, remembered on each phone (SPEC 5.8):
// not shared with the group, because each phone's speaker is different.
import { defaultStore, type KeyValueStore } from '../storage'

export interface SoundSettings {
  /** 0 (silent) to 1 (as loud as the phone's own volume allows). */
  volume: number
  /** Recorded clips play louder than normal, with some distortion. */
  boost: boolean
  /** No sound at all (the flash and shake still happen). */
  mute: boolean
}

export const DEFAULT_SOUND: SoundSettings = { volume: 1, boost: false, mute: false }

const KEY = 'sheepshead.celebrationSound'

export function loadSoundSettings(store: KeyValueStore | null = defaultStore()): SoundSettings {
  try {
    const raw = store?.getItem(KEY)
    if (!raw) return { ...DEFAULT_SOUND }
    const o = JSON.parse(raw) as Partial<SoundSettings>
    return {
      volume: typeof o.volume === 'number' && o.volume >= 0 && o.volume <= 1 ? o.volume : DEFAULT_SOUND.volume,
      boost: o.boost === true,
      mute: o.mute === true,
    }
  } catch {
    return { ...DEFAULT_SOUND }
  }
}

export function saveSoundSettings(settings: SoundSettings, store: KeyValueStore | null = defaultStore()): void {
  try {
    store?.setItem(KEY, JSON.stringify(settings))
  } catch {
    // Storage full or blocked: the setting lasts until the app closes.
  }
}

/** True if a celebration would make any sound. */
export function audible(settings: SoundSettings): boolean {
  return !settings.mute && settings.volume > 0
}

const MIC_KEY = 'sheepshead.micExplained'

/** True once this phone has recorded a clip: the microphone explanation isn't shown again. */
export function loadMicExplained(store: KeyValueStore | null = defaultStore()): boolean {
  try {
    return store?.getItem(MIC_KEY) === '1'
  } catch {
    return false
  }
}

export function saveMicExplained(store: KeyValueStore | null = defaultStore()): void {
  try {
    store?.setItem(MIC_KEY, '1')
  } catch {
    // not remembered: the explanation shows again next time
  }
}
