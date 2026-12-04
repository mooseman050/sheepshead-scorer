// Recording a clip with the phone's microphone (SPEC 5.8). Browser parts
// only: it collects the raw sound, and wav.ts makes it small.
//
// It reads the microphone through the Web Audio mixer (the raw numbers), not
// the browser's own recorder, because each phone's recorder saves a
// different file type (iPhones and Android phones can't always play each
// other's). Raw numbers squeezed by wav.ts play the same everywhere.
import { MAX_CLIP_MS } from './items'

export interface Recording {
  samples: Float32Array
  rate: number
}

export interface Recorder {
  /** Stops recording and gives the sound. */
  stop: () => Recording
  /** Stops and throws the sound away. */
  cancel: () => void
}

/** Why recording couldn't start, in plain English. */
export type MicProblem = 'denied' | 'no-mic' | 'unsupported' | 'other'

export function micProblem(e: unknown): MicProblem {
  const name = (e as { name?: string })?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no-mic'
  return 'other'
}

export function canRecord(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof window !== 'undefined' &&
    !!(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext)
  )
}

/**
 * Starts recording. Call it straight from a tap. The phone asks for the
 * microphone the first time. Stops by itself after 10 seconds (`onLimit`).
 */
export async function startRecording(onLimit: () => void): Promise<Recorder> {
  const Ctx: typeof AudioContext =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  // Made during the tap, or iPhones keep it silent.
  const ctx = new Ctx()
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
    })
  } catch (e) {
    void ctx.close()
    throw e
  }
  await ctx.resume().catch(() => {})
  const source = ctx.createMediaStreamSource(stream)
  // Hands over the sound in small pieces. (Old but the only way that works on every phone.)
  const tap = ctx.createScriptProcessor(4096, 1, 1)
  const chunks: Float32Array[] = []
  let length = 0
  const maxLength = Math.ceil((ctx.sampleRate * MAX_CLIP_MS) / 1000)
  let finished = false
  tap.onaudioprocess = (e) => {
    if (finished) return
    const piece = new Float32Array(e.inputBuffer.getChannelData(0))
    chunks.push(piece)
    length += piece.length
    if (length >= maxLength) onLimit()
  }
  source.connect(tap)
  tap.connect(ctx.destination) // needed for the pieces to arrive; it plays nothing

  const finish = () => {
    finished = true
    tap.onaudioprocess = null
    try {
      source.disconnect()
      tap.disconnect()
    } catch {
      // already disconnected
    }
    stream.getTracks().forEach((t) => t.stop()) // the microphone light goes off
    void ctx.close().catch(() => {})
  }

  return {
    stop() {
      const rate = ctx.sampleRate
      finish()
      const samples = new Float32Array(Math.min(length, maxLength))
      let at = 0
      for (const c of chunks) {
        if (at >= samples.length) break
        samples.set(c.subarray(0, samples.length - at), at)
        at += c.length
      }
      return { samples, rate }
    },
    cancel: finish,
  }
}
