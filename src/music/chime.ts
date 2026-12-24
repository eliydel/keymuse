import { clamp } from './tracks.ts'

// The recorded bell in Music Box Theme, 2.664–3.109 s, is close to D6.
// Play it in the register of the notes sounding in the recording.
export const chimeHz = 1176.5
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const pitches = new WeakMap<Float32Array, Map<number, number[]>>()

/** Read the harmony where the song is playing now, even if there hasn't
 * been a strong attack in several seconds. Share 80 ms analysis frames. */
export function tonesFor(channel: Float32Array, rate: number, seconds: number) {
  let frames = pitches.get(channel)
  if (!frames) {
    frames = new Map()
    pitches.set(channel, frames)
  }
  const frame = Math.floor(seconds / 0.08)
  const seen = frames.get(frame)
  if (seen) return seen
  const from = Math.max(
    0,
    Math.min(channel.length - Math.ceil(rate * 0.16), Math.round(frame * 0.08 * rate)),
  )
  const step = Math.max(1, Math.floor(rate / 12000))
  const n = Math.floor(Math.min(channel.length - from, rate * 0.16) / step)
  if (n < 128) return []
  const part = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    part[i] = channel[from + i * step] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)))
  }
  // A Goertzel measurement at each piano pitch. Keep at most three distinct
  // pitch classes, so repeated keystrokes can voice an actual chord.
  const levels: { pitch: number; power: number }[] = []
  for (let pitch = 43; pitch <= 103; pitch++) {
    const c = 2 * Math.cos((2 * Math.PI * hz(pitch) * step) / rate)
    let a = 0,
      b = 0
    for (let i = 0; i < n; i++) {
      const v = part[i] + c * a - b
      b = a
      a = v
    }
    levels.push({ pitch, power: a * a + b * b - c * a * b })
  }
  const peaks = levels.filter(
    ({ power }, i) => power > (levels[i - 1]?.power ?? 0) && power >= (levels[i + 1]?.power ?? 0),
  )
  peaks.sort((a, b) => b.power - a.power)
  const result: number[] = []
  for (const { pitch, power } of peaks) {
    if (power < Math.max(0.01, peaks[0].power * 0.052) || result.length === 3) break
    let key = pitch
    while (key < 64) key += 12
    while (key > 83) key -= 12
    if (result.some((v) => Math.abs(v - key) % 12 < 3 || Math.abs(v - key) % 12 > 9)) continue
    result.push(key)
  }
  frames.set(frame, result)
  return result
}

/** Alternate notes actually present in this chord. On a single sustained
 * tone, a third repeated key can echo it in the neighbouring octave. */
export function nextPitch(chord: readonly number[], previous?: number, penultimate?: number) {
  if (!chord.length) return previous ?? 74
  const change = chord.find((key) => key !== previous && key !== penultimate)
  if (change !== undefined) return change
  const key = chord.find((p) => p !== previous) ?? chord[0]
  if (key === previous && key === penultimate) return key <= 71 ? key + 12 : key - 12
  return key
}

export function chimeRate(pitch: number) {
  return hz(pitch) / chimeHz
}

/** Lift the new voice in louder passages. The recording and the previous
 * keys keep their own levels, so accents never make the backing pump. */
export function chimeAccent(
  channel: Float32Array,
  rate: number,
  seconds: number,
  backingGain: number,
  wrong: boolean,
) {
  const start = Math.max(0, Math.floor((seconds - 0.04) * rate))
  const end = Math.min(channel.length, start + Math.round(rate * 0.16))
  if (start >= end) return 1
  let sum = 0
  for (let i = start; i < end; i++) sum += channel[i] * channel[i]
  const level = Math.sqrt(sum / (end - start)) * backingGain
  return wrong ? clamp(0.68 + 7.5 * level, 1, 2) : clamp(0.81 + 3.2 * level, 0.8, 1.46)
}

/** Normal keys scoop into pitch and let the release fall. A mistake starts
 * a semitone sharp against the current note and slides through a tritone.
 * Never pitch-shift the entire song or change the playhead on a mistake. */
export function articulate(
  param: AudioParam,
  start: number,
  duration: number,
  amount: number,
  wrong: boolean,
) {
  const glide = clamp(amount, 0, 1)
  if (wrong) {
    param.setValueAtTime(114, start)
    param.linearRampToValueAtTime(92, start + duration * 0.21)
    param.linearRampToValueAtTime(-110, start + duration * 0.4)
    param.linearRampToValueAtTime(-560, start + duration * 0.68)
    param.linearRampToValueAtTime(-645, start + duration)
  } else if (glide) {
    param.setValueAtTime(-82 * glide, start)
    param.linearRampToValueAtTime(8 * glide, start + 0.04)
    param.linearRampToValueAtTime(0, start + duration * 0.22)
    param.linearRampToValueAtTime(-24 * glide, start + duration * 0.34)
    param.linearRampToValueAtTime(-132 * glide, start + duration * 0.62)
    param.linearRampToValueAtTime(-110 * glide, start + duration)
  }
}
