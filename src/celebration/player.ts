// Playing the bump celebration's sound on this phone (SPEC 5.8). Browser
// parts only; the decisions (which item, the names, the boost) are in
// items.ts and wav.ts, where they're tested.
//
// - Phrases: the phone's built-in voice ("speech synthesis").
// - Clips: turned into an ordinary sound file and played like any sound
//   (an <audio> player, not the Web Audio mixer), because on iPhones the
//   Web Audio mixer is silenced by Silent mode and ignores volume changes.
//   Volume and boost are applied to the sound itself, so they work everywhere.
// - Phones only allow sound after the person has tapped the page. The first
//   tap "unlocks" it (unlockSound): one sound player is started during that
//   tap and reused for every clip after, and the voice says nothing once, so
//   later celebrations can play without a tap (the viewers' phones, SPEC 5.8).
import { fillPhrase, type CelebrationItem } from './items'
import type { SoundSettings } from './soundSettings'
import { encodePcm16Wav, renderClip, toBase64 } from './wav'

let playing: { audio: HTMLAudioElement; url: string } | null = null
/** The one sound player, started during a tap so the phone lets it play later. */
let player: HTMLAudioElement | null = null
let unlocked = false

/** True once this page has had the tap that lets it play sound. */
export function soundUnlocked(): boolean {
  return unlocked
}

/**
 * Call during a tap: lets this page play sound from now on (until the app
 * is closed). Safe to call on every tap.
 */
export function unlockSound(): void {
  if (unlocked || typeof window === 'undefined') return
  unlocked = true
  try {
    player ??= new Audio()
    // A tenth of a second of silence.
    player.src = `data:audio/wav;base64,${toBase64(encodePcm16Wav(new Float32Array(800), 8000))}`
    player.play().catch(() => {
      unlocked = false // refused: try again on the next tap
    })
  } catch {
    // no sound player on this phone
  }
  try {
    const synth = window.speechSynthesis
    if (synth && typeof SpeechSynthesisUtterance !== 'undefined') {
      const hush = new SpeechSynthesisUtterance(' ')
      hush.volume = 0
      synth.speak(hush)
    }
  } catch {
    // no voice on this phone
  }
}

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

function playClip(clip: string, settings: SoundSettings) {
  const wav = renderClip(clip, settings)
  const url = URL.createObjectURL(new Blob([wav as BlobPart], { type: 'audio/wav' }))
  // The player unlocked by a tap is reused, so it may play without one.
  const audio = player ?? new Audio()
  player = audio
  audio.src = url
  playing = { audio, url }
  audio.onended = () => {
    if (playing?.audio === audio) stopSounds()
  }
  audio.play().catch(() => {
    // The phone refused to play (e.g. not started by a tap). Nothing more to do.
  })
}

/**
 * Plays one item (phones only allow sound once the page has been tapped: see
 * unlockSound). Gives what to show on screen: the phrase with names filled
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
