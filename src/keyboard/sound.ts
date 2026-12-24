import type { Switch } from './design.ts'
import { AudioStart, maxHitAge } from '../audio.ts'
import bank from './samples.json' with { type: 'json' }

/** Emergency fallback while offline samples are unavailable.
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

type Stroke = {
  sw: Switch
  code: string
  take: number
  speed: number
  samples?: AudioBuffer
  started?: boolean
}

const tryKeys = [
  ['KeyK', 0, 0.093],
  ['KeyM', 0.19, 0.079],
  ['KeyF', 0.32, 0.072],
  ['Space', 0.48, 0.094],
  ['Enter', 0.7, 0.098],
] as const

const wide = (code: string) => /Shift|Backspace|Enter|Tab|CapsLock/.test(code)
const aliases: Record<string, string> = {
  NumpadEnter: 'Enter',
  KeyL: 'KeyK', // Shared recordings in the original packs
  KeyV: 'KeyC',
  KeyZ: 'KeyX',
}

/** Each take has two contiguous slices, measured in frames of the source WAV. */
export function chooseSample(id: Switch['id'], code: string, take: number) {
  const keys: Record<string, number[][]> = bank.voices[id]
  const group =
    keys[code] ??
    keys[aliases[code]] ??
    (wide(code) ? (keys.wide ?? keys.Enter) : (keys.normal ?? keys.KeyF))
  const [start, up, end] = group[take % group.length]
  return { start, up, end }
}

export class KeySound {
  private startup = new AudioStart()
  private ctx?: AudioContext
  private out?: GainNode
  private typing?: GainNode
  private samples?: AudioBuffer
  private cache = new Map<string, AudioBuffer>()
  private take = 0
  private held = new Map<string, Stroke>()
  private active = new Set<AudioBufferSourceNode>()
  private audition = new Set<AudioBufferSourceNode>()
  private volume = 0.55
  private mix = 1
  private muted = false

  // Decode in advance, without opening the output device or waiting for a
  // keypress. Never replay old input when loading finishes.
  async prepare(url: string) {
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error('Switch samples unavailable')
      const decoder = new OfflineAudioContext(1, 1, bank.sampleRate)
      this.samples = await decoder.decodeAudioData(await res.arrayBuffer())
    } catch (error) {
      console.warn('Using fallback key sounds', error)
    }
  }

  setVolume(volume: number, muted: boolean, mix = 1) {
    if (muted || !volume) this.cancel()
    this.volume = volume
    this.mix = mix
    this.muted = muted
    if (this.ctx && this.out && this.typing) {
      const now = this.ctx.currentTime
      const level = muted ? 0 : volume
      if (this.active.size || this.audition.size) this.out.gain.setTargetAtTime(level, now, 0.006)
      else this.out.gain.setValueAtTime(level, now)
      this.typing.gain.setTargetAtTime(mix, now, 0.012)
    }
  }
  init() {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext({ latencyHint: 'interactive' })
        this.out = this.ctx.createGain()
        this.out.gain.value = this.muted ? 0 : this.volume
        this.out.connect(this.ctx.destination)
        this.typing = this.ctx.createGain()
        this.typing.gain.value = this.mix
        this.typing.connect(this.out)
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return this.ctx
    } catch {
      return undefined
    }
  }

  private strike(sw: Switch, code: string): Stroke {
    // Small changes in strike speed. Both halves use the same take and speed.
    return { sw, code, take: this.take++, speed: 0.992 + Math.random() * 0.016, samples: this.samples }
  }
  private fallback(c: AudioContext, { sw, code, take }: Stroke, release: boolean) {
    const width = code === 'Space' ? 2 : wide(code) ? 1 : 0
    const key = [sw.id, release, width, take % 5].join('_')
    let buf = this.cache.get(key)
    if (!buf) {
      const values = impact(sw, c.sampleRate, release, width, (take % 5) * 373 + 138)
      buf = c.createBuffer(1, values.length, c.sampleRate)
      buf.getChannelData(0).set(values)
      this.cache.set(key, buf)
    }
    return buf
  }

  private emit(c: AudioContext, hit: Stroke, release: boolean, when: number, preview = false) {
    const node = c.createBufferSource()
    const { sw, code, take, speed, samples } = hit
    node.buffer = samples ?? this.fallback(c, hit, release)
    node.playbackRate.value = speed
    node.connect(preview ? this.out! : this.typing!)
    const set = preview ? this.audition : this.active
    set.add(node)
    node.onended = () => {
      node.disconnect()
      set.delete(node)
    }
    if (!samples) {
      node.start(when)
      return
    }
    const { start, up, end } = chooseSample(sw.id, code, take)
    const from = release ? up : start
    const to = release ? end : up
    node.start(when, from / bank.sampleRate, (to - from) / bank.sampleRate)
  }

  play(sw: Switch, code: string, release = false, at = performance.now()) {
    if (this.muted || this.volume <= 0) return
    if (!release) this.stopPreview()
    const c = this.init()
    if (!c) return
    if (release) {
      const hit = this.held.get(code)
      this.held.delete(code)
      if (hit?.started && c.state === 'running' && performance.now() - at <= maxHitAge)
        this.emit(c, hit, true, c.currentTime)
      return
    }
    const hit = this.strike(sw, code)
    this.held.set(code, hit)
    const attack = () => {
      const now = c.currentTime
      hit.started = true
      this.emit(c, hit, false, now)
      // A fast first tap can end before the audio device finishes unlocking.
      if (this.held.get(code) !== hit) this.emit(c, hit, true, now + 0.06)
    }
    if (this.startup.ready(c, at, attack)) attack()
  }

  /** A tap on the model or mobile keyboard has no hardware keyup event. */
  tap(sw: Switch, code: string, at = performance.now()) {
    if (this.muted || this.volume <= 0) return
    this.stopPreview()
    const c = this.init()
    if (!c || !this.startup.ready(c, at, () => this.tap(sw, code, at))) return
    const hit = this.strike(sw, code)
    const now = c.currentTime
    this.emit(c, hit, false, now)
    this.emit(c, hit, true, now + 0.085)
  }

  preview(sw: Switch, single = false, at = performance.now()) {
    this.cancel()
    if (this.muted || this.volume <= 0) return
    const c = this.init()
    if (!c || !this.startup.ready(c, at, () => this.preview(sw, single, at))) return
    const now = c.currentTime
    for (const [code, offset, hold] of tryKeys) {
      const hit = this.strike(sw, code)
      this.emit(c, hit, false, now + offset, true)
      this.emit(c, hit, true, now + offset + hold, true)
      if (single) break
    }
  }
  private stopPreview() {
    this.audition.forEach((node) => node.stop())
    this.audition.clear()
  }
  cancel() {
    this.startup.clear()
    this.held.clear()
    this.stopPreview()
    this.active.forEach((node) => node.stop())
    this.active.clear()
  }
  close() {
    this.cancel()
    if (this.ctx) void this.ctx.close()
    this.cache.clear()
  }
}
