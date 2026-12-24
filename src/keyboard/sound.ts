import type { Switch } from './design.ts'

/** Impact, stem click, case resonance and slightly irregular spring return.
 * Decay times and frequencies are sound-design parameters, not measurements. */
export function impact(s: Switch, rate: number, release: boolean, wide: number, seed = 3107) {
  const length = Math.ceil(rate * (s.tail * (release ? 1.6 : 2.4) + 0.022))
  const signal = new Float32Array(length)
  let value = seed | 0
  const random = () => {
    value = (Math.imul(1664525, value) + 1013904223) | 0
    return value / 2147483648
  }
  const basis = s.profile.map(
    (f) =>
      f *
      Math.PI *
      2 *
      (1 + random() * 0.027) *
      (release ? 1.33 : 1) *
      (wide === 2 ? 0.7 : wide ? 0.85 : 1),
  )
  const damp = s.tail * (release ? 0.46 : 1) * (1 + 0.15 * wide)
  const click = s.id === 'blue' || s.id === 'brown'
  let prev = 0,
    filt = 0,
    sub = 0
  for (let i = 0; i < length; i++) {
    const t = i / rate
    const x = random()
    const hp = x - prev
    prev = x
    filt += 0.37 * (x - filt)
    sub += 0.1 * (filt - sub)
    const noise = filt * 0.8 + hp * 0.11 + sub * 0.75
    const r = t - (click ? (release ? 0.004 : 0.011) : 0.0018)
    let amp = 0
    if (click)
      amp = (Math.sin(17300 * t) * 0.36 + hp * 0.42) * Math.exp(-t * 610) * (s.id === 'brown' ? 0.28 : 1)
    if (r >= 0) {
      const envelope = 1 - Math.exp(-r * 6200)
      const body =
        0.39 * Math.sin(r * basis[0] + 0.9) * Math.exp(-r * 33) +
        0.27 * Math.sin(r * basis[1]) * Math.exp(-r * 66) +
        0.19 * Math.sin(r * basis[2] + 0.48) * Math.exp(-r * 112) +
        0.113 * Math.sin(r * basis[3]) * Math.exp(-r * 185)
      amp +=
        envelope *
        (body * 0.73 + noise * s.noise * (0.47 + 1.46 * Math.exp(-r * 238))) *
        Math.exp((-r * 1.9) / damp)
      if (wide) amp += 0.18 * noise * Math.exp(-Math.abs(r - 0.005) * 360)
    } else amp += noise * 0.113
    if (s.id === 'silent') amp = amp * 0.79 + 0.07 * sub * Math.exp(-t * 150)
    signal[i] = Math.tanh(amp * s.gain) * (release ? 0.48 : 0.92) * Math.min(1, (length - i) / 90, i / 9)
  }
  return signal
}

export class KeySound {
  private ctx?: AudioContext
  private out?: GainNode
  private cache = new Map<string, AudioBuffer>()
  private nextSeed = 0
  private pending: number[] = []
  private active = new Set<AudioBufferSourceNode>()
  private volume = 0.55
  private muted = false
  setVolume(volume: number, muted: boolean) {
    this.volume = volume
    this.muted = muted
    if (this.ctx && this.out) this.out.gain.setTargetAtTime(muted ? 0 : volume, this.ctx.currentTime, 0.008)
  }
  init() {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext({ latencyHint: 'interactive' })
        this.out = this.ctx.createGain()
        this.out.gain.value = this.muted ? 0 : this.volume
        this.out.connect(this.ctx.destination)
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return this.ctx
    } catch {
      return undefined
    }
  }
  play(s: Switch, code: string, release = false) {
    if (this.muted || this.volume <= 0) return
    const c = this.init()
    if (!c) return
    const width = code === 'Space' ? 2 : /Shift|Backspace|Enter|Tab|CapsLock/.test(code) ? 1 : 0
    this.nextSeed = (this.nextSeed + 1) % 5
    const key = [s.id, release, width, this.nextSeed].join('_')
    let buf = this.cache.get(key)
    if (!buf) {
      const samples = impact(s, c.sampleRate, release, width, this.nextSeed * 373 + 138)
      buf = c.createBuffer(1, samples.length, c.sampleRate)
      buf.getChannelData(0).set(samples)
      this.cache.set(key, buf)
    }
    const node = c.createBufferSource()
    node.buffer = buf
    node.playbackRate.value =
      0.967 + (code.charCodeAt(code.length - 1) % 10) * 0.006 + Math.random() * 0.018
    node.connect(this.out!)
    this.active.add(node)
    node.onended = () => {
      node.disconnect()
      this.active.delete(node)
    }
    node.start()
  }
  preview(s: Switch) {
    this.cancel()
    this.init()
    ;['KeyK', 'KeyM', 'Space', 'Enter'].forEach((code, i) => {
      this.pending.push(window.setTimeout(() => this.play(s, code), i * 143))
      this.pending.push(window.setTimeout(() => this.play(s, code, true), i * 143 + 76))
    })
  }
  cancel() {
    for (const t of this.pending) clearTimeout(t)
    this.pending = []
  }
  close() {
    this.cancel()
    this.active.forEach((node) => node.stop())
    if (this.ctx) void this.ctx.close()
    this.cache.clear()
  }
}
