import { clamp, type Slice } from './tracks.ts'

/** Three short intervals qualify, but a single break between words shouldn't
 * stop the performance. All times in this class are milliseconds. */
export class Cadence {
  private presses: number[] = []
  private slowIntervals = 0
  flowing = false
  hit(now: number) {
    const gap = now - (this.presses.at(-1) ?? -Infinity)
    if (gap >= 1800) this.reset()
    this.presses.push(now)
    this.presses = this.presses.filter((t) => now - t <= 1000).slice(-4)
    this.slowIntervals = gap > 540 ? this.slowIntervals + 1 : 0
    if (this.presses.length === 4) this.flowing = true
    if (this.slowIntervals >= 2) this.flowing = false
    return this.flowing
  }
  reset() {
    this.presses = []
    this.slowIntervals = 0
    this.flowing = false
  }
}

export function noteAt(notes: readonly Slice[], sec: number) {
  let lo = 0,
    hi = notes.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (notes[mid].offset <= sec) lo = mid + 1
    else hi = mid
  }
  return Math.max(0, lo - 1)
}

/** Detune the recorded release, leaving the attack and the music clock
 * untouched. Values are cents (100 cents = 1 semitone). */
export function bendRelease(
  param: AudioParam,
  start: number,
  length: number,
  amount: number,
  soft: boolean,
) {
  const depth = clamp(amount, 0, 1) * (soft ? 45 : 62)
  if (!depth) return
  param.setValueAtTime(0, start)
  param.setValueAtTime(0, start + length * 0.23)
  param.linearRampToValueAtTime(depth * 0.09, start + length * 0.39)
  param.linearRampToValueAtTime(-depth * 0.13, start + length * 0.52)
  param.linearRampToValueAtTime(-depth * 0.78, start + length * 0.7)
  param.linearRampToValueAtTime(-depth, start + length * 0.82)
  param.linearRampToValueAtTime(-depth * 0.7, start + length)
}

/** A compact stereo room for the existing recordings. Only delayed and
 * filtered copies of the incoming audio enter these signal paths. */
export function room(ctx: AudioContext, mix: GainNode) {
  const bus = ctx.createGain()
  bus.connect(mix)
  const taps: AudioNode[] = []
  for (const [time, side, amount] of [
    [0.026, -0.64, 0.118],
    [0.039, 0.66, 0.112],
    [0.057, -0.42, 0.095],
    [0.077, 0.39, 0.082],
  ]) {
    const delay = ctx.createDelay(0.14)
    delay.delayTime.value = time
    const shade = ctx.createBiquadFilter()
    shade.type = 'lowpass'
    shade.frequency.value = 4700
    shade.Q.value = 0.42
    const level = ctx.createGain()
    level.gain.value = amount
    const pan = ctx.createStereoPanner()
    pan.pan.value = side
    const feedback = ctx.createGain()
    feedback.gain.value = 0.47
    bus.connect(delay)
    delay.connect(shade)
    shade.connect(feedback)
    feedback.connect(delay)
    shade.connect(level)
    level.connect(pan)
    pan.connect(mix)
    taps.push(delay, shade, level, pan, feedback)
  }
  return {
    bus,
    dispose() {
      bus.disconnect()
      taps.forEach((tap) => tap.disconnect())
    },
  }
}
