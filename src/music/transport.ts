import { clamp } from './tracks.ts'

/** A preloaded, pitch-preserving transport for a complete recorded performance.
 * Reuse one decoder and one media node across bursts. The small key attacks
 * and bent releases stay on Web Audio and never pass through the stretcher. */
export class Transport {
  private element = new Audio()
  private url: string
  private node?: MediaElementAudioSourceNode
  private level?: GainNode
  private generation = 0
  private closeTimer = 0
  private rateChangedAt = -Infinity
  private live = false
  private repeat = false
  private at = 0
  private native = true
  private backup?: AudioBufferSourceNode
  private backupStart = 0
  private buffer: AudioBuffer
  private notify: (s: string) => void
  private onEnd?: () => void

  constructor(encoded: Blob, buffer: AudioBuffer, notify: (s: string) => void) {
    this.buffer = buffer
    this.notify = notify
    this.url = URL.createObjectURL(encoded)
    this.element.preload = 'auto'
    this.element.src = this.url
    this.element.preservesPitch = true
    this.element.onended = () => {
      if (this.live && !this.repeat && !this.backup && this.element.ended) this.onEnd?.()
    }
    this.element.onerror = () => {
      if (this.live && this.native) this.fallback()
    }
  }
  get position() {
    if (!this.live || !this.level) return this.at
    const duration = this.buffer.duration
    if (this.backup) {
      const time = this.at + this.level.context.currentTime - this.backupStart
      return this.repeat ? time % duration : Math.min(duration, time)
    }
    if (this.element.ended && !this.repeat) return duration
    // An encoded MP3 can contain extra padding. Wait for actual EOF in a
    // single pass. AudioContext.currentTime alone knows nothing about tempo.
    if (this.element.readyState === 0) return this.at
    return clamp(this.element.currentTime, 0, duration - 0.000001)
  }
  get rate() {
    return this.native && this.live ? this.element.playbackRate : 1
  }
  setRate(value: number) {
    // The tempo estimator can run on every stroke. Give the browser's
    // pitch-preserving stretcher time to finish its preceding audio frame.
    if (this.native && this.live && this.level) {
      const delta = Math.abs(this.rate - value)
      const now = this.level.context.currentTime
      if (delta > 0.0001 && (now - this.rateChangedAt >= 0.068 || delta > 0.2)) {
        this.element.playbackRate = value
        this.rateChangedAt = now
      }
    }
    return this.rate
  }
  start(ctx: AudioContext, output: GainNode, offset: number, loop: boolean, onEnd?: () => void) {
    this.silence()
    const current = ++this.generation
    this.repeat = loop
    this.at = offset
    this.rateChangedAt = -Infinity
    this.live = true
    this.onEnd = onEnd
    const level = ctx.createGain()
    this.level = level
    level.gain.value = 0
    level.connect(output)
    if (this.native && !this.element.error) {
      try {
        if (!this.node) this.node = ctx.createMediaElementSource(this.element)
        this.node.connect(level)
        this.element.loop = loop
        this.element.playbackRate = 1
        this.element.currentTime = offset
        this.element.play().catch(() => {
          if (this.live && this.native && this.generation === current) this.fallback()
        })
      } catch {
        this.fallback()
      }
    } else this.fallback()
    return level
  }
  // If a browser supports decodeAudioData for an imported format but not
  // media playback, preserve access to the recording at its original pitch.
  private fallback() {
    if (!this.level || this.backup || !this.live) return
    if (this.native) {
      this.native = false
      this.notify('当前浏览器无法变速播放此录音，已使用原速')
    }
    this.element.pause()
    this.node?.disconnect()
    const ctx = this.level.context
    const source = ctx.createBufferSource()
    source.buffer = this.buffer
    source.loop = this.repeat
    source.connect(this.level)
    source.onended = () => {
      if (this.live && this.backup === source && !this.repeat) this.onEnd?.()
    }
    this.backup = source
    this.backupStart = ctx.currentTime
    source.start(this.backupStart, this.at)
  }
  fade(seconds: number) {
    if (!this.level || !this.live) return
    this.generation++
    const now = this.level.context.currentTime
    const gain = this.level.gain
    if (typeof gain.cancelAndHoldAtTime === 'function') gain.cancelAndHoldAtTime(now)
    else {
      const value = gain.value
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(value, now)
    }
    gain.linearRampToValueAtTime(0, now + seconds)
    this.onEnd = undefined
    window.clearTimeout(this.closeTimer)
    this.closeTimer = window.setTimeout(() => this.silence(), Math.ceil(seconds * 1000) + 24)
  }
  silence() {
    window.clearTimeout(this.closeTimer)
    this.generation++
    this.live = false
    this.element.pause()
    this.node?.disconnect()
    if (this.backup) {
      this.backup.onended = null
      this.backup.stop()
      this.backup.disconnect()
      this.backup = undefined
    }
    this.level?.disconnect()
    this.level = undefined
    this.onEnd = undefined
  }
  dispose() {
    this.silence()
    this.element.onerror = null
    this.element.onended = null
    this.element.removeAttribute('src')
    this.element.load()
    URL.revokeObjectURL(this.url)
  }
}
