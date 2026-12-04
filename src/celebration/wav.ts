// Making recorded clips small enough to keep right in the database (SPEC 5.8),
// and turning them back into sound. Plain math, no browser parts, so it's tested.
//
// A recording is a long list of numbers between −1 and 1 ("samples"), tens
// of thousands per second. To make it small:
//   1. keep 11,025 samples a second (telephone-like quality),
//   2. cut the silence at the start and end and make the loudest part full volume,
//   3. store each sample in one byte with "µ-law", the telephone trick that keeps
//      quiet sounds clear,
//   4. wrap it in a standard WAV sound file and write it as text (base64).
// 10 seconds ≈ 110 KB, or about 147,000 characters of text.
//
// Playing it back: the clip is turned back into numbers, made louder (volume,
// and the "Obnoxious boost": loud with some distortion), and made into an
// ordinary 16-bit WAV file that the phone plays like any sound.

/** Samples a second kept in a clip. */
export const CLIP_RATE = 11_025
/** Samples a second in the sound played back (exactly twice CLIP_RATE: widely supported). */
export const PLAY_RATE = CLIP_RATE * 2
/** How hard the Obnoxious boost pushes (bigger = louder and more distorted). */
export const BOOST = 6

// ---- µ-law: one byte per sample (G.711) ----

const BIAS = 0x84
const CLIP = 32_635

/** One sample from −32768…32767 to a µ-law byte. */
export function linearToMulaw(sample: number): number {
  let s = Math.max(-32768, Math.min(32767, Math.round(sample)))
  const sign = s < 0 ? 0x80 : 0
  if (sign) s = -s
  if (s > CLIP) s = CLIP
  s += BIAS
  let exponent = 7
  for (let mask = 0x4000; (s & mask) === 0 && exponent > 0; mask >>= 1) exponent--
  const mantissa = (s >> (exponent + 3)) & 0x0f
  return ~(sign | (exponent << 4) | mantissa) & 0xff
}

/** One µ-law byte back to a sample from −32768…32767. */
export function mulawToLinear(byte: number): number {
  const u = ~byte & 0xff
  const sign = u & 0x80
  const exponent = (u >> 4) & 0x07
  const mantissa = u & 0x0f
  const s = (((mantissa << 3) + BIAS) << exponent) - BIAS
  return sign ? -s : s
}

// ---- Shaping the recording ----

/** Fewer samples a second: each new sample is the average of the old ones it covers. */
export function downsample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate <= toRate) return resample(input, fromRate, toRate)
  const ratio = fromRate / toRate
  const out = new Float32Array(Math.floor((input.length * toRate) / fromRate))
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio)
    const end = Math.min(input.length, Math.floor((i + 1) * ratio))
    let sum = 0
    for (let j = start; j < end; j++) sum += input[j]
    out[i] = end > start ? sum / (end - start) : 0
  }
  return out
}

/** Any rate to any rate by drawing straight lines between samples (used to go up). */
export function resample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input.slice()
  const out = new Float32Array(Math.floor((input.length * toRate) / fromRate))
  for (let i = 0; i < out.length; i++) {
    const pos = (i * fromRate) / toRate
    const j = Math.floor(pos)
    const a = input[j] ?? 0
    const b = input[j + 1] ?? a
    out[i] = a + (b - a) * (pos - j)
  }
  return out
}

/** Cuts quiet bits at the start and end (keeping a moment either side) and makes the loudest sample `peak`. */
export function trimAndNormalize(input: Float32Array, rate: number, peak = 0.98): Float32Array {
  let max = 0
  for (const s of input) max = Math.max(max, Math.abs(s))
  if (max === 0) return input.slice()
  const quiet = max * 0.05
  let first = input.findIndex((s) => Math.abs(s) > quiet)
  let last = input.length - 1
  while (last > first && Math.abs(input[last]) <= quiet) last--
  const pad = Math.round(rate * 0.05)
  first = Math.max(0, first - pad)
  last = Math.min(input.length - 1, last + pad)
  const out = input.slice(first, last + 1)
  const gain = peak / max
  for (let i = 0; i < out.length; i++) out[i] *= gain
  return out
}

// ---- WAV files ----

function writeText(view: DataView, at: number, text: string) {
  for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i))
}

/** A µ-law WAV file (mono). */
export function encodeMulawWav(samples: Float32Array, rate: number): Uint8Array {
  const header = 12 + 26 + 12 + 8 // RIFF, fmt (18 bytes), fact, data
  const bytes = new Uint8Array(header + samples.length + (samples.length % 2))
  const view = new DataView(bytes.buffer)
  writeText(view, 0, 'RIFF')
  view.setUint32(4, bytes.length - 8, true)
  writeText(view, 8, 'WAVE')
  writeText(view, 12, 'fmt ')
  view.setUint32(16, 18, true)
  view.setUint16(20, 7, true) // 7 = µ-law
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, rate, true)
  view.setUint32(28, rate, true) // bytes a second
  view.setUint16(32, 1, true) // bytes per sample
  view.setUint16(34, 8, true) // bits per sample
  view.setUint16(36, 0, true) // no extra format bytes
  writeText(view, 38, 'fact')
  view.setUint32(42, 4, true)
  view.setUint32(46, samples.length, true)
  writeText(view, 50, 'data')
  view.setUint32(54, samples.length, true)
  for (let i = 0; i < samples.length; i++) bytes[header + i] = linearToMulaw(samples[i] * 32767)
  return bytes
}

/** Reads a µ-law WAV file made by encodeMulawWav. Throws if it isn't one. */
export function decodeMulawWav(bytes: Uint8Array): { rate: number; samples: Float32Array } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const text = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4))
  if (bytes.length < 12 || text(0) !== 'RIFF' || text(8) !== 'WAVE') throw new Error('Not a WAV file')
  let at = 12
  let rate = 0
  let format = 0
  while (at + 8 <= bytes.length) {
    const id = text(at)
    const size = view.getUint32(at + 4, true)
    if (id === 'fmt ') {
      format = view.getUint16(at + 8, true)
      rate = view.getUint32(at + 12, true)
    } else if (id === 'data') {
      if (format !== 7 || !rate) throw new Error('Not a µ-law WAV file')
      const data = bytes.subarray(at + 8, Math.min(bytes.length, at + 8 + size))
      const samples = new Float32Array(data.length)
      for (let i = 0; i < data.length; i++) samples[i] = mulawToLinear(data[i]) / 32768
      return { rate, samples }
    }
    at += 8 + size + (size % 2)
  }
  throw new Error('No sound in this WAV file')
}

/** An ordinary 16-bit WAV file (mono), which every phone can play. */
export function encodePcm16Wav(samples: Float32Array, rate: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  writeText(view, 0, 'RIFF')
  view.setUint32(4, bytes.length - 8, true)
  writeText(view, 8, 'WAVE')
  writeText(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // 1 = plain PCM
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeText(view, 36, 'data')
  view.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, Math.round(s * 32767), true)
  }
  return bytes
}

// ---- Text (base64) ----

export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

export function fromBase64(text: string): Uint8Array {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

// ---- The whole trip ----

/** A recording (at the microphone's rate) → the clip's text and length. Keeps at most `maxMs`. */
export function makeClip(recording: Float32Array, rate: number, maxMs: number): { audio: string; durationMs: number } {
  const kept = recording.subarray(0, Math.floor((rate * maxMs) / 1000))
  const small = trimAndNormalize(downsample(kept, rate, CLIP_RATE), CLIP_RATE)
  return {
    audio: toBase64(encodeMulawWav(small, CLIP_RATE)),
    durationMs: Math.round((small.length / CLIP_RATE) * 1000),
  }
}

/**
 * The clip's sound, ready to play: volume (0–1) and the Obnoxious boost
 * (a soft "squash" that makes everything near full volume: louder, a bit
 * distorted). Gives a 16-bit WAV file.
 */
export function renderClip(audio: string, settings: { volume: number; boost: boolean }): Uint8Array {
  const { rate, samples } = decodeMulawWav(fromBase64(audio))
  const volume = Math.max(0, Math.min(1, settings.volume))
  const squash = Math.tanh(BOOST)
  const out = new Float32Array(samples.length)
  for (let i = 0; i < samples.length; i++) {
    const s = settings.boost ? Math.tanh(samples[i] * BOOST) / squash : samples[i]
    out[i] = s * volume
  }
  return encodePcm16Wav(resample(out, rate, PLAY_RATE), PLAY_RATE)
}
