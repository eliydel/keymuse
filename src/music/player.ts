import { extendNote } from './sustain.ts'
import { Cadence, noteAt, bendRelease, room } from './phrasing.ts'
import { asset } from '../assets.ts'
import { markers } from './markers.ts'
import {
  type MusicPrefs,
  type Song,
  type Slice,
  musicDefaults,
  detectAttacks,
  energyFor,
  measureNotes,
  clamp,
} from './tracks.ts'

type Recording = { buffer: AudioBuffer; notes: Slice[]; scale: number }
type Active = { source: AudioBufferSourceNode; volume: GainNode }
const loader = new Map<Song, Promise<Recording>>()
async function decode(data: ArrayBuffer, marks?: readonly number[]): Promise<Recording> {
  // Decode before the first keystroke. The actual output context is only
  // opened in response to an input gesture, as required by mobile browsers.
  const decoder = new OfflineAudioContext(1, 1, 32000)
  const buffer = await decoder.decodeAudioData(data)
  if (buffer.duration > 600) throw Error('请选择 10 分钟以内的音频')
  const samples = buffer.getChannelData(0)
  const points = marks ?? detectAttacks(samples, buffer.sampleRate)
  const notes = measureNotes(samples, buffer.sampleRate, points)
  if (notes.length < 2) throw Error('没找到清晰的起音，请换一首钢琴曲或八音盒乐曲')
  const levels = notes.map((n) => n.level).sort((a, b) => a - b)
  return { buffer, notes, scale: clamp(levels[Math.floor(levels.length * 0.45)], 0.35, 1.85) }
}
async function load(id: Song) {
  if (!loader.has(id)) {
    if (id === 'local') throw Error('请先选择本地乐曲')
    const pending = fetch(asset('music/' + id + '.mp3'))
      .then((r) => {
        if (!r.ok) throw Error('乐曲读取失败')
        return r.arrayBuffer()
      })
      .then((bytes) => decode(bytes, markers[id]))
    loader.set(id, pending)
    pending.catch(() => loader.delete(id))
  }
  return loader.get(id)!
}

export class MusicPlayer {
  private open: () => AudioContext | undefined
  private options = { ...musicDefaults }
  private recording?: Recording
  private waiting?: Promise<Recording>
  private sequence = 0
  private practiceSequence?: number
  private phrase = 0
  private take?: object
  private bookmark?: { take: object; track: Song; at: number }
  private lastRelease = 0
  private tone?: GainNode
  private voices: Active[] = []
  private acoustics?: ReturnType<typeof room>
  private cadence = new Cadence()
  private tails = new Map<Slice, ReturnType<typeof extendNote>>()
  private flow?: Active & { start: number; from: number; level: number }
  private ending = 0
  private onFlow: (state: boolean) => void
  private backing?: Active
  private previousTime = -Infinity
  private energy = 0
  private version = 0
  private hidden = false
  private previewing = false
  private unlocked = false
  private complain: (reason: string) => void
  private onPreview: (value: boolean) => void
  constructor(
    open: () => AudioContext | undefined,
    fail: (reason: string) => void,
    preview: (playing: boolean) => void,
    onFlow: (state: boolean) => void,
  ) {
    this.onFlow = onFlow
    this.open = open
    this.complain = fail
    this.onPreview = preview
  }
  async importSong(file: File) {
    if (!file.size || file.size > 36 * 1024 * 1024) throw Error('请选择 36 MB 以内的音频文件')
    const song = await decode(await file.arrayBuffer())
    loader.set('local', Promise.resolve(song))
    if (this.options.track === 'local') {
      this.stop()
      this.version++
      this.tails.clear()
      this.rewind()
      this.recording = undefined
      this.waiting = undefined
    }
    return song.notes.length
  }
  private prepare() {
    if (this.waiting || this.recording) return
    const id = this.options.track
    const version = ++this.version
    this.waiting = load(id)
    this.waiting
      .then((song) => {
        if (version !== this.version) return
        this.recording = song
        this.waiting = undefined
        if (this.shouldLoop || this.previewing) this.startTrack()
      })
      .catch(() => {
        if (version !== this.version) return
        this.waiting = undefined
        this.stop()
        this.complain('音乐加载失败，请重新选择乐曲')
      })
  }
  private get audible() {
    return this.options.enabled && this.options.volume > 0 && !this.hidden
  }
  private get shouldLoop() {
    return this.unlocked && this.audible && this.options.mode === 'loop'
  }
  private get singlePass() {
    return !!this.take && this.practiceSequence === undefined
  }
  /** A one-song exercise follows the recording's clock, not a wall timer.
   * Store its note when switching pages so playing in the gallery is independent. */
  enterSong(take: object) {
    this.stopNotes()
    this.take = take
    const saved = this.bookmark
    this.sequence = saved?.take === take && saved.track === this.options.track ? saved.at : 0
    this.lastRelease = 0
    this.bookmark = undefined
  }
  leaveSong() {
    if (!this.take) return
    this.stopNotes()
    this.bookmark = {
      take: this.take,
      track: this.options.track,
      at: this.practiceSequence ?? this.sequence,
    }
    this.take = undefined
    this.rewind()
  }
  pauseSong() {
    if (this.singlePass) this.stopNotes()
  }
  get progress() {
    const song = this.recording
    if (!song || !this.take) return 0
    if (this.singlePass && this.flow) return this.playhead(song) / song.buffer.duration
    const index = this.practiceSequence ?? this.sequence
    if (index >= song.notes.length)
      return (this.tone?.context.currentTime ?? 0) >= this.lastRelease ? 1 : 0.999
    return index === 0 ? 0 : song.notes[index].offset / song.buffer.duration
  }
  private output() {
    const ctx = this.open()
    if (!ctx) return
    if (!this.tone) {
      this.tone = ctx.createGain()
      this.tone.gain.value = this.options.volume
      this.tone.connect(ctx.destination)
      this.acoustics = room(ctx, this.tone)
    }
    return { ctx, tone: this.tone }
  }
  unlock(force = false) {
    if (this.unlocked || (!this.options.enabled && !force)) return
    this.unlocked = !!this.open()
    if (this.shouldLoop) this.startTrack()
  }
  configure(o: MusicPrefs) {
    const changed = o.track !== this.options.track
    if (changed || o.mode !== this.options.mode || !o.enabled || !o.volume) this.stop()
    if (changed) {
      this.version++
      this.tails.clear()
      this.waiting = undefined
      this.recording = undefined
      this.rewind()
    }
    this.options = { ...o }
    if (this.tone)
      this.tone.gain.setTargetAtTime(this.audible ? o.volume : 0, this.tone.context.currentTime, 0.015)
    if (this.audible) this.prepare()
    if (this.shouldLoop) this.startTrack()
  }
  private fadeOut(voice: Active, time = 0.06) {
    const when = voice.source.context.currentTime
    const gain = voice.volume.gain
    if (typeof gain.cancelAndHoldAtTime === 'function') gain.cancelAndHoldAtTime(when)
    else {
      const current = gain.value
      gain.cancelScheduledValues(when)
      gain.setValueAtTime(current, when)
    }
    gain.linearRampToValueAtTime(0, when + time)
    voice.source.stop(when + time + 0.002)
  }
  private stopTrack() {
    if (this.backing) {
      this.fadeOut(this.backing, 0.1)
      this.backing = undefined
    }
    if (this.previewing) {
      this.previewing = false
      this.onPreview(false)
    }
  }
  private startTrack() {
    if (this.backing || !this.audible) return
    if (!this.recording) {
      this.prepare()
      return
    }
    const out = this.output()
    if (!out) return
    const { ctx, tone } = out
    const source = ctx.createBufferSource(),
      volume = ctx.createGain()
    source.buffer = this.recording.buffer
    source.loop = this.options.mode === 'loop'
    volume.gain.setValueAtTime(0, ctx.currentTime)
    volume.gain.linearRampToValueAtTime(
      this.recording.scale * (source.loop ? 0.65 : 0.88),
      ctx.currentTime + 0.03,
    )
    source.connect(volume)
    volume.connect(tone)
    source.onended = () => {
      source.disconnect()
      volume.disconnect()
      if (this.backing?.source === source) {
        this.backing = undefined
        this.previewing = false
        this.onPreview(false)
      }
    }
    this.backing = { source, volume }
    source.start()
  }
  preview(on: boolean) {
    if (!on && !this.previewing) return
    this.stopTrack()
    if (!on) return
    this.unlock()
    if (!this.audible || this.shouldLoop) return
    this.stopNotes()
    this.previewing = true
    this.onPreview(true)
    this.startTrack()
  }
  /** Audition the selected arrangement without moving the practice cursor. */
  beginAudition() {
    this.stopNotes()
    this.practiceSequence = this.sequence
    this.sequence = 0
  }
  endAudition() {
    this.preview(false)
    this.stopNotes()
    this.sequence = this.practiceSequence ?? this.sequence
    this.practiceSequence = undefined
  }
  hearGlide() {
    if (!this.audible || this.options.mode !== 'keys' || this.practiceSequence === undefined) return
    this.unlock()
    this.stopTrack()
    this.stopNotes()
    // Replay one attack so the release can be compared across slider values.
    if (this.recording) this.playNote(this.recording, this.recording.notes[0], false)
  }
  private rewind() {
    this.sequence = 0
    this.lastRelease = 0
    if (this.practiceSequence !== undefined) this.practiceSequence = 0
  }
  reset() {
    this.preview(false)
    this.stopNotes()
    this.rewind()
  }
  private stopNotes() {
    this.phrase++
    this.finishFlow(0.12)
    this.cadence.reset()
    while (this.voices.length) this.fadeOut(this.voices.shift()!)
    this.energy = 0
    this.previousTime = -Infinity
  }
  stop() {
    this.stopNotes()
    this.stopTrack()
  }
  hide(hidden: boolean) {
    this.hidden = hidden
    if (this.tone)
      this.tone.gain.setTargetAtTime(
        this.audible ? this.options.volume : 0,
        this.tone.context.currentTime,
        0.012,
      )
    if (hidden) this.stop()
    else if (this.shouldLoop) this.startTrack()
  }
  strike() {
    if (!this.audible) return
    this.unlock()
    const t = performance.now()
    this.energy = energyFor(this.previousTime, t, this.energy)
    this.previousTime = t
    if (this.options.mode !== 'keys') return this.energy
    if (this.previewing) this.stopTrack()
    const legato = this.cadence.hit(t)
    if (this.recording) this.perform(this.recording, legato)
    else {
      this.prepare()
      const token = this.version
      const phrase = this.phrase
      this.waiting
        ?.then((song) => {
          if (
            this.version === token &&
            this.phrase === phrase &&
            this.audible &&
            this.options.mode === 'keys' &&
            performance.now() - t < 650
          )
            this.perform(song, legato)
        })
        .catch(() => {})
    }
    return this.energy
  }
  private playhead(song: Recording) {
    const f = this.flow!
    const time = f.from + Math.max(0, f.source.context.currentTime - f.start)
    return f.source.loop ? time % song.buffer.duration : Math.min(time, song.buffer.duration)
  }
  private finishFlow(decay = 0.17) {
    window.clearTimeout(this.ending)
    if (!this.flow) return
    const song = this.recording
    if (song) {
      const pos = this.playhead(song)
      const index = noteAt(song.notes, pos)
      const next = pos < song.notes[0].offset ? 0 : index + 1
      this.sequence = this.singlePass ? next : next % song.notes.length
    }
    this.fadeOut(this.flow, decay)
    this.flow = undefined
    this.onFlow(false)
  }
  /** In legato the complete recording owns the musical timeline. New key
   * presses never seek, re-trigger or change the speed of this source. */
  private startFlow(song: Recording, index: number) {
    const output = this.output()
    if (!output) return
    const { ctx, tone } = output
    const source = ctx.createBufferSource()
    const volume = ctx.createGain()
    const from = song.notes[index % song.notes.length].offset
    const start = ctx.currentTime + 0.003
    const level = clamp(song.scale * 0.97, 0.54, 1.58)
    source.buffer = song.buffer
    source.loop = !this.singlePass
    source.connect(volume)
    volume.connect(tone)
    volume.gain.setValueAtTime(0, start)
    volume.gain.linearRampToValueAtTime(level, start + 0.016)
    source.onended = () => {
      source.disconnect()
      volume.disconnect()
    }
    this.flow = { source, volume, start, from, level }
    this.onFlow(true)
    source.start(start, from)
  }
  private sustain() {
    const f = this.flow!
    const now = f.source.context.currentTime
    const gain = f.volume.gain
    if (typeof gain.cancelAndHoldAtTime === 'function') gain.cancelAndHoldAtTime(now)
    else {
      const v = gain.value
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(v, now)
    }
    gain.linearRampToValueAtTime(f.level, now + 0.038)
    gain.setValueAtTime(f.level, now + 1.12)
    gain.linearRampToValueAtTime(0, now + 1.8)
    window.clearTimeout(this.ending)
    this.ending = window.setTimeout(() => {
      this.finishFlow(0.015)
      this.cadence.reset()
    }, 1800)
  }
  private perform(song: Recording, legato: boolean) {
    if (this.singlePass && (this.progress >= 1 || this.sequence >= song.notes.length)) return
    if (!legato) {
      this.finishFlow()
      if (this.singlePass && this.sequence >= song.notes.length) return
      const note = song.notes[this.sequence % song.notes.length]
      this.sequence = this.singlePass ? this.sequence + 1 : (this.sequence + 1) % song.notes.length
      this.playNote(song, note, false)
      return
    }
    if (!this.flow) this.startFlow(song, this.sequence)
    if (!this.flow) return
    const pos = this.playhead(song)
    const current = song.notes[noteAt(song.notes, pos)]
    this.sustain()
    // A quiet touch on the sounding pitch adds the physical response of
    // each keystroke. Respect written rests in the recorded performance.
    if (pos - current.offset < 0.87) this.playNote(song, current, true)
  }
  private playNote(song: Recording, note: Slice, underlay: boolean) {
    const output = this.output()
    if (!output) return
    const { ctx } = output
    const now = ctx.currentTime + 0.002
    const limit = underlay ? 3 : 4
    while (this.voices.length >= limit) this.fadeOut(this.voices.shift()!, 0.075)
    const source = ctx.createBufferSource(),
      volume = ctx.createGain()
    const skip = underlay ? Math.min(note.duration * 0.14, 0.032) : 0
    let duration = Math.min(note.duration - skip, underlay ? 0.29 : 0.63)
    const peak = note.level * (underlay ? 0.156 - this.energy * 0.05 : 0.94 - this.energy * 0.11)
    let buffer = song.buffer
    let offset = note.offset + skip
    if (!underlay) {
      if (!this.tails.has(note)) {
        if (this.tails.size >= 40) this.tails.delete(this.tails.keys().next().value!)
        this.tails.set(note, extendNote(ctx, song.buffer, note))
      }
      const tail = this.tails.get(note)
      if (tail) {
        buffer = tail.buffer
        source.loop = true
        source.loopStart = tail.loopStart
        source.loopEnd = tail.loopEnd
        offset = 0
        duration = clamp(tail.loopEnd * 2.6 + 0.24, 0.65, 1.17)
      }
    }
    source.buffer = buffer
    volume.gain.setValueAtTime(0, now)
    volume.gain.linearRampToValueAtTime(peak, now + (underlay ? 0.019 : 0.005))
    if (source.loop) {
      volume.gain.setValueAtTime(peak, now + source.loopEnd * 0.66)
      volume.gain.linearRampToValueAtTime(peak * 0.66, now + source.loopEnd)
      volume.gain.exponentialRampToValueAtTime(peak * 0.042, now + duration * 0.86)
      volume.gain.linearRampToValueAtTime(0, now + duration)
    } else {
      volume.gain.setValueAtTime(peak, now + duration * 0.42)
      volume.gain.linearRampToValueAtTime(peak * 0.38, now + duration * 0.82)
      volume.gain.linearRampToValueAtTime(0, now + duration)
    }
    bendRelease(
      source.detune,
      now,
      source.loop ? Math.min(0.56, duration * 0.64) : duration,
      this.options.glide,
      underlay,
    )
    const voice = { source, volume }
    if (!underlay && this.singlePass && this.sequence === song.notes.length)
      this.lastRelease = now + duration
    this.voices.push(voice)
    source.connect(volume)
    volume.connect(this.acoustics!.bus)
    source.onended = () => {
      source.disconnect()
      volume.disconnect()
      const n = this.voices.indexOf(voice)
      if (n !== -1) this.voices.splice(n, 1)
    }
    source.start(now, offset, duration)
  }
  dispose() {
    this.version++
    this.stop()
    this.acoustics?.dispose()
    this.tone?.disconnect()
  }
}
