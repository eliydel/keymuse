import { clamp, gapOptions, recommendedTempo, type TempoProfile } from './tracks.ts'

export const maxCeiling = 2.4
export const minTempo = 0.6
export const normalRelease = 900
export const maxLinkedRelease = 1200

export function profileFor(input?: Partial<TempoProfile> & { minimumGap?: number }): TempoProfile {
  const clean = (v: number | undefined, defaultValue: number, lo: number, hi: number) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : defaultValue
  const ceiling = clean(input?.ceiling, recommendedTempo.ceiling, minTempo, maxCeiling)
  return {
    reference: clean(input?.reference, recommendedTempo.reference, 1, 15),
    base: Math.min(ceiling, clean(input?.base, recommendedTempo.base, minTempo, 1.5)),
    slope: clean(input?.slope, recommendedTempo.slope, 0, 0.3),
    // Preserve the actual choice made in the earlier "wait for next key" menu.
    stopAfter: gapOptions.find((gap) => gap === (input?.stopAfter ?? input?.minimumGap)) ?? 0,
    ceiling,
  }
}

export function tempoFor(keysPerSecond: number, profile: TempoProfile = recommendedTempo) {
  const { reference, base, slope, ceiling } = profile
  if (!Number.isFinite(keysPerSecond)) return base
  return Math.round(100 * clamp(base + (keysPerSecond - reference) * slope, minTempo, ceiling)) / 100
}

/** Within a phrase, typing speed and the end of the phrase are separate.
 * A run of easy letters mustn't shorten the time left to find the next word.
 * Only sustained slower playing extends the normal 900 ms, including the fade. */
export function linkedRelease(gaps: readonly number[]) {
  if (!gaps.length) return 1100
  const sorted = gaps.slice(-7).sort((a, b) => a - b)
  const typical = sorted[Math.floor(sorted.length * 0.65)]
  return Math.round(clamp(typical * 1.16 + 220, normalRelease, maxLinkedRelease))
}

/** Ignore one unusually quick pair or word break. Three consecutive similar
 * intervals are strong evidence of a deliberate change of speed. */
function pulse(gaps: number[]) {
  const recent = gaps.slice(-3)
  if (recent.length === 3 && Math.max(...recent) < Math.min(...recent) * 1.16)
    return recent.reduce((sum, gap) => sum + gap, 0) / 3
  const sorted = gaps.slice(-5).sort((a, b) => a - b)
  const core = sorted.length > 2 ? sorted.slice(1, -1) : sorted
  return core.reduce((sum, gap) => sum + gap, 0) / core.length
}

export class Tempo {
  private intervals: number[] = []
  private lastHit = -Infinity
  private sampled = -Infinity
  private speed = 0
  private interval = 0
  private stopAfter: TempoProfile['stopAfter'] = 0
  get cps() {
    return this.interval > 0 ? 1000 / this.interval : 0
  }
  currentCps(now: number) {
    if (!this.interval || now - this.lastHit >= this.release) return 0
    const overdue = now - this.lastHit - 110
    return 1000 / Math.max(this.interval, overdue)
  }
  get release() {
    return this.stopAfter ? this.stopAfter * 1000 : linkedRelease(this.intervals)
  }
  get fade() {
    // Leave room for the next expected key before starting to soften.
    // On a real rest, let the song recede for up to half a second.
    return clamp(this.release - this.interval - 105, 160, Math.min(500, this.release * 0.54))
  }
  hit(now: number, stopAfter: TempoProfile['stopAfter'] = 0) {
    const gap = now - this.lastHit
    this.stopAfter = stopAfter
    if (gap < 32) return
    if (gap >= this.release) this.reset()
    else {
      this.intervals.push(gap)
      if (this.intervals.length > 7) this.intervals.shift()
      this.interval = pulse(this.intervals)
    }
    this.lastHit = now
  }
  step(now: number, profile: TempoProfile = recommendedTempo) {
    const dt = clamp((now - this.sampled) / 1000, 0, 0.12)
    this.sampled = now
    const since = now - this.lastHit
    let goal =
      this.intervals.length >= 2 || (this.interval > 0 && this.cps < profile.reference)
        ? tempoFor(this.cps, profile)
        : profile.base
    // Hold the pulse over ordinary gaps. Ease out of a sprint on a longer rest.
    if (since > Math.max(335, this.interval * 1.8) && goal > profile.base)
      goal = Math.max(profile.base, tempoFor(this.currentCps(now), profile))
    if (!this.speed) this.speed = Math.min(profile.base, goal)
    const delta = goal - this.speed
    if (delta < 0 || since <= this.interval * 1.12) {
      const change = delta * (1 - Math.exp(-dt / (delta > 0 ? 0.27 : 0.22)))
      this.speed += clamp(change, -1.65 * dt, 1.12 * dt)
      if (Math.abs(this.speed - goal) < 0.007) this.speed = goal
    }
    this.speed = profile.slope === 0 ? profile.base : clamp(this.speed, minTempo, profile.ceiling)
    return Math.round(this.speed * 100) / 100
  }
  reset() {
    this.intervals = []
    this.lastHit = -Infinity
    this.sampled = -Infinity
    this.speed = 0
    this.interval = 0
  }
}

/** Calibration is a separate, user-initiated measurement. Never feeds
 * the playback clock except when the user accepts this reference speed. */
export function measuredRate(times: number[]) {
  if (times.length < 4) return
  const gaps = times
    .slice(1)
    .map((t, i) => t - times[i])
    .filter((x) => x >= 32 && x <= maxLinkedRelease)
    .sort((a, b) => a - b)
  if (gaps.length < 3) return
  const trim = Math.floor(gaps.length * 0.1)
  const core = gaps.slice(trim, gaps.length - trim)
  return clamp(Math.round((10 * 1000 * core.length) / core.reduce((a, b) => a + b, 0)) / 10, 1, 15)
}
