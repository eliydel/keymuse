import { readingsFor, readingText } from './readings.ts'

export const lessons = {
  words: '英文词组',
  sentences: '英文短文',
  zhPhrases: '中文词组',
  chinese: '中文短文',
  keys: '键位训练',
  custom: '自定义文本',
} as const
export type Lesson = keyof typeof lessons
export type Duration = number | 'song'
export type Config = {
  lesson: Lesson
  duration: Duration
  custom: string
  article?: number
  rehearsing?: boolean
}
export const defaults: Config = { lesson: 'words', duration: 30, custom: '' }
export const customLimit = 12000
export function cleanText(text: string) {
  return Array.from(
    text
      .replace(/[\u200B-\u200F\uFEFF]/g, '')
      .replace(/\s+/gu, ' ')
      .trim()
      .normalize('NFC'),
  )
    .slice(0, customLimit)
    .join('')
}
function exerciseFor(config: Config, index: number) {
  const reading = readingText(config, index)
  if (reading) return { reading, text: reading.text }
  if (config.lesson === 'custom') return { text: cleanText(config.custom) || readingsFor('words')[0].text }
  const data = [
    'asdf',
    'jkl;',
    'fjdk',
    'slah',
    'ghjf',
    'qwer',
    'uiop',
    'tyyu',
    'zxcv',
    'nm,.',
    'ask',
    'fall',
    'lad',
    'fast',
    'desk',
    'dash',
    'lass',
    'jump',
    'milk',
    'fill',
    'fox',
    'vibe',
    'quit',
    'elk',
    'sky',
    'bird',
    'horizon',
    'sunrise',
    'meadow',
    'willow',
  ]
  const result = index === 0 ? data.slice(0, 10) : []
  let seed = index * 1009 + 37
  const length = config.duration ? 820 : 108
  while (result.length < length) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const next = data[seed % data.length]
    if (next !== result.at(-1)) result.push(next)
  }
  return { text: result.join(' ') }
}

export function makeText(config: Config, index = config.article ?? 0) {
  return exerciseFor(config, index).text
}

export type Unit = 'WPM' | '字/分'
export type Result = {
  id: string
  date: number
  lesson: Lesson
  unit: Unit
  seconds: number
  pace: number
  rehearsing?: boolean
  completedSong?: boolean
  peakTempo?: number
  hits: number
  attempts: number
  correct: number
  accuracy: number
  bestStreak: number
  missed: Record<string, number>
}
export function durationLabel(seconds: number) {
  return seconds > 0 && seconds < 1 ? '< 1' : String(Math.round(seconds))
}
export const getAccuracy = (hits: number, attempts: number) =>
  attempts === 0 ? 100 : Math.round((hits / attempts) * 100)
export const getPace = (correct: number, ms: number, unit: Unit) =>
  Math.round(((correct / Math.max(1, ms / 1000)) * 60) / (unit === 'WPM' ? 5 : 1))
export function unitFor(s: string): Unit {
  return /\p{Script=Han}/u.test(s) ? '字/分' : 'WPM'
}
// Switching focus can commit the raw letters of an unfinished pinyin
// syllable. Mixed-language prompts still accept their own Latin words.
export function pendingPinyin(s: Pick<Session, 'unit' | 'next'>, text: string) {
  return s.unit === '字/分' && !!s.next && !/[a-z]/i.test(s.next) && /^[a-zü][a-zü'’ ]*$/i.test(text)
}

export function nextLesson(config: Config, unit: Unit): Partial<Config> {
  if (config.lesson !== 'custom') return {}
  return { lesson: unit === '字/分' ? 'chinese' : 'sentences' }
}
export class Session {
  config: Config
  text: string[]
  private continuation: string[] = []
  private reading?: ReturnType<typeof readingText>
  unit: Unit
  typed: string[] = []
  rejected = false
  attempts = 0
  hits = 0
  correct = 0
  streak = 0
  bestStreak = 0
  private peakTempo = 0
  missed: Record<string, number> = {}
  state: 'ready' | 'running' | 'paused' | 'finished' = 'ready'
  start = 0
  spent = 0
  constructor(config: Config, index = config.article ?? 0) {
    this.config = { ...config, article: index }
    const exercise = exerciseFor(config, index)
    const source = exercise.text
    this.reading = exercise.reading
    this.text = Array.from(source)
    this.unit = unitFor(source)
    if (config.duration === 'song' || (config.duration && this.reading)) {
      // A song can outlast even a long lesson. Repeat at a natural boundary,
      // including very short custom exercises, without resetting the score.
      const block = (this.unit === 'WPM' ? ' ' : '') + source
      this.continuation = Array.from(block.repeat(Math.ceil(420 / block.length)))
      this.extend()
    }
  }
  private extend() {
    if (this.continuation.length && this.text.length - this.typed.length < 400)
      this.text.push(...this.continuation)
  }
  get article() {
    if (!this.reading) return this.config.article ?? 0
    const pos = this.typed.length % this.reading.period
    let index = this.reading.chapters[0].index
    for (const chapter of this.reading.chapters) {
      if (chapter.start > pos) break
      index = chapter.index
    }
    return index
  }
  phraseEnd(pos: number) {
    return this.reading && this.reading.ends.has(pos % this.reading.period)
  }
  get next() {
    return this.text[this.typed.length]
  }
  elapsed(now: number) {
    const ms = this.spent + (this.state === 'running' ? Math.max(0, now - this.start) : 0)
    const limit = this.config.duration
    return typeof limit === 'number' && limit > 0 ? Math.min(ms, limit * 1000) : ms
  }
  pause(now: number) {
    if (this.state === 'running') {
      this.spent = this.elapsed(now)
      this.state = 'paused'
    }
  }
  resume(now: number) {
    if (this.state === 'paused') {
      this.start = now
      this.state = 'running'
    }
  }
  expired(now: number) {
    const limit = this.config.duration
    return typeof limit === 'number' && limit > 0 && this.elapsed(now) >= limit * 1000
  }
  type(value: string, now: number, strict = false) {
    if (this.state === 'finished' || this.state === 'paused' || this.expired(now) || !value) return
    if (this.state === 'ready') {
      this.state = 'running'
      this.start = now
    }
    for (const c of Array.from(value.normalize('NFC'))) {
      if (this.next === undefined) break
      this.rejected = false
      this.attempts++
      if (this.next === c) {
        this.hits++
        this.correct++
        this.streak++
        this.bestStreak = Math.max(this.streak, this.bestStreak)
      } else {
        this.streak = 0
        this.missed[this.next] = (this.missed[this.next] || 0) + 1
        if (strict) {
          this.rejected = true
          continue
        }
      }
      this.typed.push(c)
      this.extend()
    }
  }
  backspace() {
    if (this.state !== 'running') return
    if (this.rejected) {
      this.rejected = false
      return
    }
    if (!this.typed.length) return
    const c = this.typed.pop()
    if (c === this.next) this.correct--
    this.streak = 0
  }
  noteTempo(rate: number) {
    if (this.state === 'running' && Number.isFinite(rate) && rate > this.peakTempo) this.peakTempo = rate
  }
  stats(now: number) {
    const ms = this.elapsed(now)
    return {
      seconds: ms / 1000,
      accuracy: getAccuracy(this.hits, this.attempts),
      pace: getPace(this.correct, ms, this.unit),
      correct: this.correct,
      hits: this.hits,
      attempts: this.attempts,
      bestStreak: this.bestStreak,
      peakTempo: this.peakTempo || undefined,
      unit: this.unit,
      missed: { ...this.missed },
      lesson: this.config.lesson,
      rehearsing: this.config.rehearsing,
    }
  }
  finish(now: number, date = Date.now()): Result | undefined {
    if (this.state === 'finished' || !this.attempts) return
    this.pause(now)
    this.state = 'finished'
    return { id: date + '-' + Math.floor(Math.random() * 1e5), date, ...this.stats(now) }
  }
}
export const mistakes = (r: Pick<Result, 'missed'>) => Object.entries(r.missed).sort((a, b) => b[1] - a[1])
export function rehearsal(r: Result) {
  const chars = mistakes(r)
    .slice(0, 32)
    .map((p) => p[0])
    .filter((c) => c !== ' ')
  if (!chars.length) return 'a s d f j k l a s d f j k l'
  return Array.from({ length: Math.ceil(48 / Math.max(2, chars.length)) }, (_, i) =>
    chars
      .slice(i % chars.length)
      .concat(chars.slice(0, i % chars.length))
      .join(''),
  ).join(' ')
}
