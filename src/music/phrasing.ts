import { clamp, type Slice } from './tracks.ts'

import { normalRelease } from './tempo.ts'

/** Four strokes within one second, with no intervening stop. */
export class Cadence {
  private presses: number[] = []
  flowing = false
  hit(now: number, release = normalRelease) {
    const gap = now - (this.presses.at(-1) ?? -Infinity)
    if (gap >= release) this.reset()
    this.presses.push(now)
    this.presses = this.presses.filter((t) => now - t <= 1000).slice(-4)
    if (this.presses.length === 4) this.flowing = true
    return this.flowing
  }
  reset() {
    this.presses = []
    this.flowing = false
  }
}

/** In an open phrase the incoming key adds a voice. Leave the audible gain
 * alone and move only the future fade. If the player comes back mid-fade,
 * recover from that exact level instead of jumping from silence to full. */
export function sustainPhrase(
  gain: AudioParam,
  now: number,
  previousFade: number,
  end: number,
  fade: number,
) {
  if (previousFade > now) {
    gain.cancelScheduledValues(previousFade)
  } else {
    if (typeof gain.cancelAndHoldAtTime === 'function') gain.cancelAndHoldAtTime(now)
    else {
      const value = gain.value
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(value, now)
    }
    gain.linearRampToValueAtTime(1, now + (previousFade ? 0.055 : 0.009))
  }
  // Half-cosine approximation. The complete fade stays inside the chosen
  // stop time, including sustain, backing track and room reflections.
  gain.setValueAtTime(1, end - fade)
  gain.linearRampToValueAtTime(0.854, end - fade * 0.75)
  gain.linearRampToValueAtTime(0.146, end - fade * 0.25)
  gain.linearRampToValueAtTime(0, end)
  return end - fade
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
