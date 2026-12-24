import { embedded } from '../assets.ts'

const personal = embedded('music/farewell.mp3')
const farewell = {
  id: 'farewell',
  name: '诀别书',
  title: '邓垚 · 本机默认',
  detail: '钢琴',
  isrc: '',
} as const
export const tracks = [
  ...(personal ? [farewell] : []),
  {
    id: 'music-box',
    title: 'Music Box Theme',
    name: '八音盒',
    detail: '钟琴、钢片琴',
    isrc: 'USUAN1100417',
  },
  { id: 'clear-waters', title: 'Clear Waters', name: '水光钢琴', detail: '轻柔钢琴', isrc: 'USUAN1100290' },
  { id: 'heartwarming', title: 'Heartwarming', name: '流动琴键', detail: '流动钢琴', isrc: 'USUAN1100207' },
] as const
export type Song = (typeof tracks)[number]['id'] | 'local'
export const gapOptions = [0, 0.5, 0.6, 0.9, 1.2] as const
export type TempoProfile = {
  reference: number
  base: number
  slope: number
  ceiling: number
  stopAfter: (typeof gapOptions)[number]
}
export const recommendedTempo: TempoProfile = {
  reference: 6,
  base: 0.9,
  slope: 0.1,
  ceiling: 2,
  stopAfter: 0,
}
export type MusicPrefs = {
  enabled: boolean
  mode: 'keys' | 'loop'
  track: Song
  volume: number
  smooth: boolean
  motion: boolean
  glide: number
  tempo: TempoProfile
}
export const musicDefaults: MusicPrefs = {
  enabled: true,
  mode: 'keys',
  track: personal ? 'farewell' : 'clear-waters',
  volume: 0.46,
  smooth: true,
  motion: true,
  glide: 0.49,
  tempo: recommendedTempo,
}
export function sourceURL(id: string) {
  const song = tracks.find((t) => t.id === id)
  if (!song?.isrc) return undefined
  return 'https://incompetech.com/music/royalty-free/index.html?isrc=' + song?.isrc
}

export function openingTrack(saved: Song | undefined): Song {
  if (personal) return 'farewell'
  return tracks.find((t) => t.id === saved)?.id ?? musicDefaults.track
}
export const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b))

/** Mark strong attacks in an imported performance. No pitches are generated.
 * Fast envelopes of the waveform and two difference bands track piano,
 * plucked-string and bell attacks even in the presence of a long decay. */
export function detectAttacks(channel: Float32Array, sampleRate: number) {
  const step = Math.max(1, Math.round(sampleRate * 0.006))
  const n = Math.floor(channel.length / step)
  const strength = new Float32Array(n)
  const rms = new Float32Array(n)
  let prior = 0,
    priorDiff = 0,
    bass = 0,
    mids = 0,
    highs = 0
  for (let i = 0; i < n; i++) {
    let a = 0,
      b = 0,
      c = 0
    for (let j = i * step; j < (i + 1) * step; j++) {
      const x = channel[j],
        dx = x - prior,
        dd = dx - priorDiff
      prior = x
      priorDiff = dx
      a += x * x
      b += dx * dx
      c += dd * dd
    }
    a = Math.sqrt(a / step)
    b = Math.sqrt(b / step)
    c = Math.sqrt(c / step)
    rms[i] = a
    strength[i] = Math.max(0, a - bass) * 0.7 + Math.max(0, b - mids) * 2.7 + Math.max(0, c - highs) * 2.4
    bass = 0.77 * bass + 0.23 * a
    mids = 0.77 * mids + 0.23 * b
    highs = 0.77 * highs + 0.23 * c
  }
  const ordered = strength.slice().sort()
  const floor = Math.max(0.001, ordered[Math.floor(n * 0.87)] * 0.54 || 0)
  const peaks: number[] = []
  for (let i = 0; i < n - 17; i++) {
    if (strength[i] < floor || strength[i] < (strength[i - 1] || 0) || strength[i] < strength[i + 1])
      continue
    const last = peaks.at(-1)
    if (last !== undefined && i - last < 23) {
      if (strength[i] < strength[last] * 1.45) continue
      peaks.pop()
    }
    if (rms[i] > 0.0005) peaks.push(i)
  }
  const ms = (step * 1000) / sampleRate
  return peaks.map((frame) => Math.max(0, Math.round((frame - 2) * ms)))
}

export type Slice = { offset: number; duration: number; level: number }
export function measureNotes(channel: Float32Array, sampleRate: number, marks: readonly number[]) {
  const result: Slice[] = []
  for (let i = 0; i < marks.length; i++) {
    const offset = marks[i] / 1000
    const duration = Math.min(
      0.68,
      (marks[i + 1] ?? marks[i] + 675) / 1000 - offset - 0.003,
      channel.length / sampleRate - offset,
    )
    if (duration < 0.05) continue
    const start = Math.round(offset * sampleRate)
    const end = start + Math.floor(sampleRate * Math.min(0.123, duration))
    let sum = 0,
      peak = 0
    for (let j = start; j < end; j++) {
      const v = channel[j]
      sum += v * v
      peak = Math.max(peak, Math.abs(v))
    }
    const rms = Math.sqrt(sum / (end - start))
    if (rms < 0.00045) continue
    result.push({
      offset,
      duration,
      level: Math.min(0.87 / peak, clamp(0.103 / Math.max(0.01, rms), 0.31, 6.5)),
    })
  }
  return result
}
export function energyFor(last: number, time: number, prior: number) {
  const gap = time - last
  if (!Number.isFinite(gap) || gap > 1100) return 0
  return prior * 0.63 + 0.37 * clamp((470 - gap) / 363, 0, 1)
}
