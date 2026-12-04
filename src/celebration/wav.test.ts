// Squeezing clips small and playing them back (SPEC 5.8).
import { describe, expect, it } from 'vitest'
import { MAX_AUDIO_CHARS, MAX_CLIP_MS } from './items'
import {
  CLIP_RATE,
  decodeMulawWav,
  downsample,
  encodeMulawWav,
  fromBase64,
  linearToMulaw,
  makeClip,
  mulawToLinear,
  PLAY_RATE,
  renderClip,
  toBase64,
  trimAndNormalize,
} from './wav'

/** A tone: `seconds` long at `rate` samples a second. */
function tone(seconds: number, rate: number, level = 0.5, hz = 440): Float32Array {
  const out = new Float32Array(Math.round(seconds * rate))
  for (let i = 0; i < out.length; i++) out[i] = level * Math.sin((2 * Math.PI * hz * i) / rate)
  return out
}

/** Reads a 16-bit WAV file's samples. */
function pcm16(bytes: Uint8Array): { rate: number; samples: number[] } {
  const view = new DataView(bytes.buffer)
  const samples: number[] = []
  for (let at = 44; at < bytes.length; at += 2) samples.push(view.getInt16(at, true) / 32767)
  return { rate: view.getUint32(24, true), samples }
}

describe('µ-law (one byte per sample)', () => {
  it('round trip is close: small error for quiet and loud sounds', () => {
    for (const s of [0, 100, -100, 1000, -5000, 20000, -32000]) {
      const back = mulawToLinear(linearToMulaw(s))
      expect(Math.abs(back - s)).toBeLessThanOrEqual(Math.max(8, Math.abs(s) * 0.07))
    }
  })

  it('every byte is 0–255', () => {
    for (const s of [-40000, -32768, 0, 32767, 40000]) {
      const b = linearToMulaw(s)
      expect(b).toBeGreaterThanOrEqual(0)
      expect(b).toBeLessThanOrEqual(255)
    }
  })
})

describe('shaping the recording', () => {
  it('48,000 → 11,025 samples a second keeps the length in time', () => {
    expect(downsample(tone(1, 48_000), 48_000, CLIP_RATE).length).toBe(CLIP_RATE)
  })

  it('cuts silence at both ends and makes the loudest part full volume', () => {
    const rate = 1000
    const s = new Float32Array(3000)
    s.set(tone(1, rate, 0.2, 50), 1000) // silence, 1 s of sound, silence
    const out = trimAndNormalize(s, rate)
    expect(out.length).toBeLessThan(1200)
    expect(Math.max(...out.map(Math.abs))).toBeCloseTo(0.98, 2)
  })
})

describe('WAV file and text', () => {
  it('µ-law WAV round trip', () => {
    const s = tone(0.1, CLIP_RATE)
    const { rate, samples } = decodeMulawWav(encodeMulawWav(s, CLIP_RATE))
    expect(rate).toBe(CLIP_RATE)
    expect(samples.length).toBe(s.length)
    for (let i = 0; i < s.length; i++) expect(Math.abs(samples[i] - s[i])).toBeLessThan(0.04)
  })

  it('base64 round trip', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255])
    expect([...fromBase64(toBase64(bytes))]).toEqual([...bytes])
  })

  it('refuses something that isn’t a WAV', () => {
    expect(() => decodeMulawWav(new Uint8Array([1, 2, 3]))).toThrow()
  })
})

describe('a whole clip', () => {
  it('a 10-second recording fits in the database limit', () => {
    const clip = makeClip(tone(10, 48_000), 48_000, MAX_CLIP_MS)
    expect(clip.audio.length).toBeLessThanOrEqual(MAX_AUDIO_CHARS)
    expect(clip.durationMs).toBeGreaterThan(9900)
  })

  it('longer than 10 seconds is cut at 10', () => {
    const clip = makeClip(tone(14, 48_000), 48_000, MAX_CLIP_MS)
    expect(clip.durationMs).toBeLessThanOrEqual(MAX_CLIP_MS)
  })

  it('plays back at 22,050 samples a second, at the volume asked', () => {
    const { audio } = makeClip(tone(1, 48_000), 48_000, MAX_CLIP_MS)
    const full = pcm16(renderClip(audio, { volume: 1, boost: false }))
    const half = pcm16(renderClip(audio, { volume: 0.5, boost: false }))
    expect(full.rate).toBe(PLAY_RATE)
    const peak = (x: number[]) => Math.max(...x.map(Math.abs))
    expect(peak(full.samples)).toBeGreaterThan(0.9)
    expect(peak(half.samples)).toBeCloseTo(peak(full.samples) / 2, 1)
  })

  it('Obnoxious boost makes it louder overall than normal playback', () => {
    const { audio } = makeClip(tone(1, 48_000), 48_000, MAX_CLIP_MS)
    const energy = (x: number[]) => x.reduce((sum, s) => sum + s * s, 0)
    const normal = pcm16(renderClip(audio, { volume: 1, boost: false })).samples
    const boosted = pcm16(renderClip(audio, { volume: 1, boost: true })).samples
    expect(energy(boosted)).toBeGreaterThan(energy(normal) * 1.5)
    expect(Math.max(...boosted.map(Math.abs))).toBeLessThanOrEqual(1)
  })
})
