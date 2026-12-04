// Playing the bump celebration's sound on this phone (SPEC 5.8). Browser
// parts only; the decisions (which item, the names, the boost) are in
// items.ts and wav.ts, where they're tested.
//
// - Phrases: the phone's built-in voice ("speech synthesis").
// - Clips: turned into an ordinary sound file and played like any sound
//   (an <audio> player, not the Web Audio mixer), because on iPhones the
//   Web Audio mixer is silenced by Silent mode and ignores volume changes.
//   Volume and boost are applied to the sound itself, so they work everywhere.
import { fillPhrase, type CelebrationItem } from './items'
import type { SoundSettings } from './soundSettings'
import { renderClip } from './wav'

let playing: { audio: HTMLAudioElement; url: string } | null = null

/** Stops whatever the celebration is playing. */
export function stopSounds(): void {
  try {
    window.speechSynthesis?.cancel()
  } catch {
    // no voice on this phone
  }
  if (playing) {
    playing.audio.pause()
    URL.revokeObjectURL(playing.url)
    playing = null
  }
}

function speak(text: string, volume: number) {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return
  const say = new SpeechSynthesisUtterance(text)
  say.volume = volume // some phones (iPhone) ignore this and use their own volume
  say.rate = 1.05
  synth.speak(say)
}

function playClip(audio: string, settings: SoundSettings) {
  const wav = renderClip(audio, settings)
  const url = URL.createObjectURL(new Blob([wav as BlobPart], { type: 'audio/wav' }))
  const player = new Audio(url)
  playing = { audio: player, url }
  player.onended = () => {
    if (playing?.audio === player) stopSounds()
  }
  player.play().catch(() => {
    // The phone refused to play (e.g. not started by a tap). Nothing more to do.
  })
}

/**
 * Plays one item (call it straight from a tap: phones only allow sound that a
 * tap started). Gives what to show on screen: the phrase with names filled
 * in, or the clip's name. Nothing plays when muted.
 */
export function playItem(
  item: CelebrationItem,
  names: { picker: string; partner: string | null },
  settings: SoundSettings,
): string {
  stopSounds()
  const caption = item.kind === 'phrase' ? fillPhrase(item.text, names) : `🔊 ${item.name}`
  if (settings.mute || settings.volume <= 0) return caption
  try {
    if (item.kind === 'phrase') speak(caption, settings.volume)
    else playClip(item.audio, settings)
  } catch {
    // A damaged clip or no sound on this phone: the flash still happens.
  }
  return caption
}

/** True if this phone has a built-in voice for phrases. */
export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
}
