import { extendNote } from './sustain.ts'
import { articulate, chimeAccent, chimeRate, nextPitch, tonesFor } from './chime.ts'
import { Cadence, noteAt, bendRelease, room, sustainPhrase } from './phrasing.ts'
import { Tempo, normalRelease } from './tempo.ts'
import { AudioStart, maxHitAge } from '../audio.ts'
import { Transport } from './transport.ts'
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

type Recording = { encoded: Blob; buffer: AudioBuffer; notes: Slice[]; scale: number }
type Active = { source: AudioBufferSourceNode; volume: GainNode }
const loader = new Map<Song, Promise<Recording>>()
async function loadChime() {
  const response = await fetch(asset('music/chime.wav'))
  if (!response.ok) throw Error('Chime unavailable')
  return new OfflineAudioContext(1, 1, 32000).decodeAudioData(await response.arrayBuffer())
}
async function decode(encoded: Blob, marks?: readonly number[]): Promise<Recording> {
  // Decode before the first keystroke. The actual output context is only
  // opened in response to an input gesture, as required by mobile browsers.
  const decoder = new OfflineAudioContext(1, 1, 32000)
  const buffer = await decoder.decodeAudioData(await encoded.arrayBuffer())
  if (buffer.duration > 600) throw Error('请选择 10 分钟以内的音频')
  const samples = buffer.getChannelData(0)
  const points = marks ?? detectAttacks(samples, buffer.sampleRate)
  const notes = measureNotes(samples, buffer.sampleRate, points)
  if (notes.length < 2) throw Error('没找到清晰的起音，请换一首钢琴曲或八音盒乐曲')
  const levels = notes.map((n) => n.level).sort((a, b) => a - b)
  return { encoded, buffer, notes, scale: clamp(levels[Math.floor(levels.length * 0.45)], 0.35, 1.85) }
}
async function load(id: Song) {
  if (!loader.has(id)) {
    if (id === 'local') throw Error('请先选择本地乐曲')
    const pending = fetch(asset('music/' + id + '.mp3'))
      .then((r) => {
        if (!r.ok) throw Error('乐曲读取失败')
        return r.blob()
      })
      .then((blob) => decode(blob, markers[id]))
    loader.set(id, pending)
    pending.catch(() => loader.delete(id))
  }
  return loader.get(id)!
}

export class MusicPlayer {
  private open: () => AudioContext | undefined
  private options = { ...musicDefaults }
  private recording?: Recording
  private chime?: AudioBuffer
  private lastNote?: Slice
  private pitch?: number
  private priorPitch?: number
  private waiting?: Promise<Recording>
  private sequence = 0
  private practiceSequence?: number
  private deadline = 0
  private gateEnd = 0
  private fadeAt = 0
  private gate?: GainNode
  private reported = 0
  private positionLimit = Infinity
  private loopCursor?: number
  private auditionCursor?: number
  private take?: object
  private pausedAt?: number
  private bookmark?: { take: object; track: Song; at: number; position?: number }
  private lastRelease = 0
  private tone?: GainNode
  private voices: Active[] = []
  private acoustics?: ReturnType<typeof room>
  private cadence = new Cadence()
  private tails = new Map<Slice, ReturnType<typeof extendNote>>()
  private transport?: Transport
  private tempo = new Tempo()
  private startup = new AudioStart()
  private tempoTimer = 0
  private flow?: { volume: GainNode; level: number }
  private ending = 0
  private onTempo: (rate: number) => void
  private backing = false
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
    onTempo: (rate: number) => void,
  ) {
    this.onTempo = onTempo
    this.open = open
    this.complain = fail
    this.onPreview = preview
    void loadChime()
      .then((sound) => {
        this.chime = sound
      })
      .catch(() => fail('钟琴采样加载失败，将使用原曲音符'))
  }
  async importSong(file: File) {
    if (!file.size || file.size > 36 * 1024 * 1024) throw Error('请选择 36 MB 以内的音频文件')
    const song = await decode(file)
    loader.set('local', Promise.resolve(song))
    if (this.options.track === 'local') {
      this.stop()
      this.version++
      this.tails.clear()
      this.rewind()
      this.transport?.dispose()
      this.transport = undefined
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
        this.transport = new Transport(song.encoded, song.buffer, this.complain)
        this.waiting = undefined
        if (this.previewing) this.startTrack()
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
  private get singlePass() {
    return !!this.take && this.practiceSequence === undefined
  }
  private get linked() {
    return this.options.smooth || this.options.mode === 'loop'
  }
  /** A one-song exercise follows the recording's clock, not a wall timer.
   * Store its note when switching pages so playing in the gallery is independent. */
  enterSong(take: object) {
    this.stopNotes()
    this.take = take
    const saved = this.bookmark
    const resume = saved?.take === take && saved.track === this.options.track
    this.sequence = resume ? saved.at : 0
    this.pausedAt = resume ? saved.position : undefined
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
      position: this.pausedAt,
    }
    this.take = undefined
    this.rewind()
  }
  pausePractice() {
    if (this.practiceSequence === undefined) this.stopNotes()
  }
  get progress() {
    const song = this.recording
    if (!song || !this.take) return 0
    if (this.singlePass && this.flow && this.options.mode === 'keys')
      return this.playhead / song.buffer.duration
    if (this.pausedAt !== undefined) return this.pausedAt / song.buffer.duration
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
      this.gate = ctx.createGain()
      this.gate.gain.value = 0
      this.gate.connect(this.tone)
      this.acoustics = room(ctx, this.gate)
    }
    return { ctx, tone: this.tone }
  }
  unlock(force = false) {
    if (this.unlocked || (!this.options.enabled && !force)) return
    this.unlocked = !!this.open()
  }
  configure(o: MusicPrefs) {
    const changed = o.track !== this.options.track
    if (
      changed ||
      o.mode !== this.options.mode ||
      o.smooth !== this.options.smooth ||
      !o.enabled ||
      !o.volume
    )
      this.stop()
    if (changed) {
      this.version++
      this.transport?.dispose()
      this.transport = undefined
      this.tails.clear()
      this.waiting = undefined
      this.recording = undefined
      this.rewind()
    }
    this.options = { ...o }
    if (this.tone)
      this.tone.gain.setTargetAtTime(this.audible ? o.volume : 0, this.tone.context.currentTime, 0.015)
    if (this.audible) this.prepare()
    if (this.flow) this.updateRate()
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
      this.transport?.fade(0.1)
      this.backing = false
      this.stopTempo()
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
    this.backing = true
    const volume = this.transport!.start(ctx, tone, 0, false, () => this.stopTrack())
    volume.gain.setValueAtTime(0, ctx.currentTime)
    volume.gain.linearRampToValueAtTime(this.recording.scale * 0.88, ctx.currentTime + 0.03)
  }
  preview(on: boolean) {
    if (!on && !this.previewing) return
    this.stopTrack()
    if (!on) return
    this.unlock()
    if (!this.audible) return
    this.stopNotes()
    this.previewing = true
    this.onPreview(true)
    this.startTrack()
  }
  /** Audition the selected arrangement without moving the practice cursor. */
  beginAudition() {
    this.stopNotes()
    this.practiceSequence = this.sequence
    this.auditionCursor = this.loopCursor
    this.loopCursor = undefined
    this.sequence = 0
  }
  endAudition() {
    this.preview(false)
    this.stopNotes()
    this.sequence = this.practiceSequence ?? this.sequence
    this.loopCursor = this.auditionCursor
    this.practiceSequence = undefined
  }
  hearGlide(wrong = false) {
    if (!this.audible || this.options.mode !== 'keys' || this.practiceSequence === undefined) return
    this.unlock()
    this.stopTrack()
    this.stopNotes()
    // Replay one attack so the release can be compared across slider values.
    if (this.recording) {
      this.openGate(0, normalRelease)
      this.playKey(this.recording, this.recording.notes[0], wrong, true)
    }
  }
  /** Only a scored, committed mistake calls this. It adds a clash over the
   * existing pitch without consuming another key or advancing the music. */
  mistake() {
    if (!this.audible || this.options.mode !== 'keys' || !this.recording) return
    if (!this.deadline || performance.now() >= this.deadline) this.openGate()
    this.playKey(this.recording, this.lastNote ?? this.recording.notes[0], true)
  }
  private rewind() {
    this.loopCursor = undefined
    this.auditionCursor = undefined
    this.pausedAt = undefined
    this.sequence = 0
    this.lastRelease = 0
    if (this.practiceSequence !== undefined) this.practiceSequence = 0
  }
  reset() {
    this.preview(false)
    this.stopNotes()
    this.rewind()
  }
  private stopNotes(immediate = false) {
    this.startup.clear()
    // Audio output and the wall clock can slip slightly on a busy device.
    // Only disconnect instantly once the scheduled fade has actually ended.
    if (this.gate && this.gateEnd > this.gate.context.currentTime + 0.004) immediate = false
    this.gateEnd = 0
    this.fadeAt = 0
    this.lastNote = undefined
    this.pitch = this.priorPitch = undefined
    this.finishFlow(immediate)
    if (this.gate) {
      const t = this.gate.context.currentTime
      const gain = this.gate.gain
      const v = gain.value
      gain.cancelScheduledValues(t)
      gain.setValueAtTime(immediate ? 0 : v, t)
      if (!immediate) gain.linearRampToValueAtTime(0, t + 0.035)
    }
    this.stopTempo()
    this.cadence.reset()
    while (this.voices.length) this.fadeOut(this.voices.shift()!, immediate ? 0.004 : 0.033)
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
  }
  strike(eventTime?: number) {
    if (!this.audible) return
    const t = performance.now()
    const age = eventTime === undefined || eventTime > t ? 0 : t - eventTime
    if (age > maxHitAge) return
    if (this.previewing) this.stopTrack()
    if (this.deadline && t >= this.deadline) this.stopNotes(true)
    // Use the input clock for rhythm, so a delayed frame doesn't make
    // consecutive keys sound like a spurious sprint.
    const pressedAt = t - age
    const ctx = this.open()
    this.unlocked = !!ctx
    if (!ctx || !this.startup.ready(ctx, pressedAt, () => this.strike(pressedAt))) return 0
    this.energy = energyFor(this.previousTime, pressedAt, this.energy)
    this.previousTime = pressedAt
    this.tempo.hit(pressedAt, this.options.tempo.stopAfter)
    const legato = this.linked || !!this.flow || this.cadence.hit(pressedAt, this.tempo.release)
    // Decoding can be slow on phones. Never attach a play callback to an
    // earlier key: once the recording is available the next key will play it.
    if (!this.recording) {
      this.prepare()
      return this.energy
    }
    this.openGate(performance.now() - pressedAt)
    this.perform(this.recording, legato)
    return this.energy
  }
  get currentKeysPerSecond() {
    const now = performance.now()
    return this.deadline > now ? this.tempo.currentCps(now) : 0
  }
  private updateRate() {
    if (!this.transport || !this.flow) return
    const t = performance.now()
    if (t >= this.deadline) {
      this.stopNotes(true)
      return
    }
    const rate = this.transport.setRate(this.tempo.step(t, this.options.tempo))
    if (this.reported !== rate) {
      this.reported = rate
      this.onTempo(rate)
    }
    // Bound resume position even when the JS event loop stalls after a key.
    this.positionLimit = this.transport.position + ((this.deadline - t) * rate) / 1000
  }
  private stopTempo() {
    this.tempo.reset()
    window.clearTimeout(this.ending)
    this.deadline = 0
    window.clearInterval(this.tempoTimer)
    this.tempoTimer = 0
    if (this.reported) this.onTempo(0)
    this.reported = 0
  }
  private get playhead() {
    const position = this.transport!.position
    return Math.min(position, this.positionLimit)
  }
  private finishFlow(immediate: boolean) {
    if (!this.flow) return
    const song = this.recording
    if (song) {
      const pos = this.playhead
      if (this.options.mode === 'loop') this.loopCursor = pos % song.buffer.duration
      else {
        const next = pos < song.notes[0].offset ? 0 : noteAt(song.notes, pos) + 1
        this.sequence = this.singlePass ? next : next % song.notes.length
        // The next attack may be seconds away. Don't jump to it on a
        // pause or mistake the final sustained chord for the end of a song.
        if (this.singlePass) this.pausedAt = pos
        else this.loopCursor = pos % song.buffer.duration
      }
    }
    if (immediate) this.transport!.silence()
    else this.transport!.fade(0.035)
    this.flow = undefined
    this.positionLimit = Infinity
  }
  /** Independent voices may overlap, but an idle keyboard always ends the
   * entire phrase. This deadline never includes unused time from prior keys. */
  private openGate(age = 0, release = this.tempo.release) {
    const out = this.output()
    if (!out) return
    const { ctx } = out
    const now = ctx.currentTime
    const remaining = release - clamp(age, 0, maxHitAge)
    const end = now + remaining / 1000
    const fade = Math.min(this.tempo.fade, remaining - 70) / 1000
    this.fadeAt = sustainPhrase(this.gate!.gain, now, this.fadeAt, end, fade)
    this.gateEnd = end
    this.deadline = performance.now() + remaining
    window.clearTimeout(this.ending)
    this.ending = window.setTimeout(() => this.stopNotes(true), remaining)
  }
  private startFlow(song: Recording) {
    const output = this.output()
    if (!output) return
    const { ctx } = output
    const looping = this.options.mode === 'loop'
    // A new phrase continues exactly where the previous one stopped.
    const cursor = this.singlePass && !looping ? this.pausedAt : this.loopCursor
    const nextAttack = song.notes[this.sequence % song.notes.length].offset
    const from =
      this.linked || (this.singlePass && this.sequence >= song.notes.length)
        ? (cursor ?? (looping ? song.notes[0].offset : nextAttack))
        : nextAttack
    const volume = this.transport!.start(ctx, this.gate!, from, !this.singlePass)
    const level = clamp(song.scale * (looping ? 0.78 : 0.97), 0.5, 1.58)
    volume.gain.setValueAtTime(0, ctx.currentTime)
    volume.gain.linearRampToValueAtTime(level, ctx.currentTime + 0.085)
    this.flow = { volume, level }
    this.tempoTimer = window.setInterval(() => this.updateRate(), 32)
  }
  private perform(song: Recording, legato: boolean) {
    const loop = this.options.mode === 'loop'
    if (!loop && this.singlePass && this.progress >= 1) return
    const lastChord = this.singlePass && this.sequence >= song.notes.length
    if (!loop && lastChord && this.pausedAt === undefined) return
    if (!loop && !legato && !lastChord) {
      this.finishFlow(false)
      if (this.singlePass && this.sequence >= song.notes.length) return
      if (this.singlePass) this.pausedAt = undefined
      else this.loopCursor = undefined
      const note = song.notes[this.sequence % song.notes.length]
      this.sequence = this.singlePass ? this.sequence + 1 : (this.sequence + 1) % song.notes.length
      this.playNote(song, note)
      return
    }
    if (!this.flow) this.startFlow(song)
    this.updateRate()
    if (!this.flow || loop) return
    const { volume, level } = this.flow
    const intensity = clamp(this.transport!.rate - 1, 0, 1)
    volume.gain.setTargetAtTime(level * (1 + 0.11 * intensity), volume.context.currentTime + 0.019, 0.05)
    const pos = this.playhead
    const current = song.notes[noteAt(song.notes, pos)]
    this.playKey(song, current)
  }
  /** Route all key voices through the same room and final release, but
   * leave every voice's attack, pitch and decay on its own timeline. */
  private voice(ctx: AudioContext, buffer: AudioBuffer) {
    while (this.voices.length >= 12) this.fadeOut(this.voices.shift()!, 0.055)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    const volume = ctx.createGain()
    const voice = { source, volume }
    this.voices.push(voice)
    source.connect(volume)
    volume.connect(this.acoustics!.bus)
    source.onended = () => {
      source.disconnect()
      volume.disconnect()
      const index = this.voices.indexOf(voice)
      if (index >= 0) this.voices.splice(index, 1)
    }
    return voice
  }
  private playKey(song: Recording, note: Slice, wrong = false, solo = false) {
    if (!this.chime) {
      this.playNote(song, note, wrong)
      return
    }
    const out = this.output()
    if (!out) return
    const ctx = out.ctx
    const accent = this.lastNote !== note ? 1 : 0.83
    const position = this.flow ? this.playhead : note.offset
    const samples = song.buffer.getChannelData(0)
    if (!wrong || this.pitch === undefined) {
      const pitches = tonesFor(samples, song.buffer.sampleRate, position)
      const pitch = nextPitch(pitches, this.pitch, this.priorPitch)
      this.priorPitch = this.pitch
      this.pitch = pitch
    }
    this.lastNote = note
    const now = ctx.currentTime + 0.002
    const rate = chimeRate(this.pitch)
    const duration = Math.min((this.chime.duration / rate) * 0.94, wrong ? 0.39 : 0.92 - 0.17 * this.energy)
    const density = Math.sqrt(1 + 0.24 * this.voices.length)
    const balance = this.flow
      ? chimeAccent(samples, song.buffer.sampleRate, position, this.flow.level, wrong)
      : 1
    const peak = ((wrong ? 1.1 : solo ? 1 : (0.64 + 0.09 * this.energy) * accent) * balance) / density
    const { source, volume } = this.voice(ctx, this.chime)
    source.playbackRate.value = rate
    articulate(source.detune, now, duration, this.options.glide, wrong)
    volume.gain.setValueAtTime(0, now)
    volume.gain.linearRampToValueAtTime(peak, now + 0.006)
    volume.gain.setValueAtTime(peak, now + duration * 0.19)
    volume.gain.exponentialRampToValueAtTime(peak * (wrong ? 0.58 : 0.31), now + duration * 0.57)
    volume.gain.exponentialRampToValueAtTime(peak * 0.033, now + duration * 0.92)
    volume.gain.linearRampToValueAtTime(0, now + duration)
    source.start(now)
    source.stop(now + duration + 0.004)
  }
  /** Free single-note mode uses the original song attack and sustains its
   * own recorded decay until it dies away under the following notes. */
  private playNote(song: Recording, note: Slice, wrong = false) {
    const out = this.output()
    if (!out) return
    const ctx = out.ctx
    this.lastNote = note
    if (!this.tails.has(note)) {
      if (this.tails.size >= 40) this.tails.delete(this.tails.keys().next().value!)
      this.tails.set(note, extendNote(ctx, song.buffer, note))
    }
    const tail = this.tails.get(note)
    const { source, volume } = this.voice(ctx, tail?.buffer ?? song.buffer)
    const now = ctx.currentTime + 0.002
    const duration = tail ? clamp(tail.loopEnd * 2.6 + 0.24, 0.65, 1.17) : Math.min(note.duration, 0.63)
    const peak = note.level * (0.94 - this.energy * 0.11)
    volume.gain.setValueAtTime(0, now)
    volume.gain.linearRampToValueAtTime(peak, now + 0.005)
    if (tail) {
      source.loop = true
      source.loopStart = tail.loopStart
      source.loopEnd = tail.loopEnd
      volume.gain.setValueAtTime(peak, now + source.loopEnd * 0.66)
      volume.gain.linearRampToValueAtTime(peak * 0.66, now + source.loopEnd)
      volume.gain.exponentialRampToValueAtTime(peak * 0.042, now + duration * 0.86)
    } else {
      volume.gain.setValueAtTime(peak, now + duration * 0.42)
      volume.gain.linearRampToValueAtTime(peak * 0.38, now + duration * 0.82)
    }
    volume.gain.linearRampToValueAtTime(0, now + duration)
    if (wrong) articulate(source.detune, now, duration, this.options.glide, true)
    else bendRelease(source.detune, now, Math.min(0.42, duration), this.options.glide, false)
    if (this.singlePass && this.sequence === song.notes.length)
      this.lastRelease = now + Math.min(duration, this.tempo.release / 1000)
    source.start(now, tail ? 0 : note.offset, duration)
  }
  dispose() {
    this.version++
    this.stop()
    this.transport?.dispose()
    this.acoustics?.dispose()
    this.gate?.disconnect()
    this.tone?.disconnect()
  }
}
