export const lessons = {
  words: '英文单词',
  sentences: '英文短文',
  chinese: '中文短文',
  keys: '键位训练',
  custom: '自定义文本',
} as const
export type Lesson = keyof typeof lessons
export type Duration = number | 'song'
export type Config = { lesson: Lesson; duration: Duration; custom: string; rehearsing?: boolean }
export const defaults: Config = { lesson: 'words', duration: 30, custom: '' }
const first =
  'light sound dream music little star soft night open window feel the rhythm dance through space when every letter finds a place among the stars let your fingers follow every quiet note and take a breath before the next line'
const more =
  'moon lovely sky read bird free sand warm brown clear paper home sing water stand word road bright letter play easy kind share join sea time blue modern close summer mind make move today smile gentle think walk remember small cloud white flower golden green day arrive clean happy young bring book smile seek type silver black stone line right shine morning people slow world wide fast journey laugh river rain jump quickly voice small street piano travel color spring around after before each little under still which again beautiful they you one will with new hold sun fresh mountain glass draw speak true between first beyond circle find night rose friend shadow quiet turn evening moment rain dance next only wind spark fall sweet question exactly voice zero time key sound simple better keep listen every start over can once write count hand after shine heart know love song each where while cool give sea story sleep moon near want name favorite waiting across first magic right left soft read few there picture always full remember from build morning look think feel deep something gentle slow paper forest make winter'
const stories = [
  'When the rain stops, a little light slips through the blinds. I put the kettle on and open a book at the page where a blue paper bird has been waiting.',
  'Somewhere on this street, a pianist is playing the same four bars again and again. Each time, the music changes just enough to make me stop and listen.',
  'On the last train home, the city moves past us in ribbons of light. My friend draws a tiny star on the window and watches it float above the rooftops.',
  'The old camera has room for a single photo. We spend the whole afternoon looking for a perfect view, then take a picture of our muddy shoes.',
  'Before the shop opens, someone lines up the fresh bread by the window. A cyclist stops, breathes in the warm air, and takes the long way to work.',
]
const zh = [
  '傍晚的风吹动白色窗帘，桌上的笔记本翻过一页。远处的灯一盏一盏亮起来，我在纸上写下今天听过的歌名。',
  '雨后的街道像一面镜子。走过路口时，抬头能看见淡蓝色的天空，低头还能遇见另一片晚霞。',
  '老书店门口有一只橘猫，总在阳光最好的时候打盹。有人轻轻推开玻璃门，它懒洋洋地睁开了一只眼睛。',
  '周末去海边坐了一会儿。潮水退去之后，沙滩上露出许多细小的纹路，像是海浪写给岸边的一封信。',
  '厨房传来水壶的声音，我刚好打完最后一个字。泡一杯热茶，把这段安静的时间再留长一点。',
]
export function cleanText(text: string) {
  return Array.from(
    text
      .replace(/[\u200B-\u200F\uFEFF]/g, '')
      .replace(/\s+/gu, ' ')
      .trim()
      .normalize('NFC'),
  )
    .slice(0, 1800)
    .join('')
}
export function makeText(config: Config, index = 0) {
  const { lesson, custom } = config
  if (lesson === 'custom') return cleanText(custom) || first
  const onePass = !config.duration
  if (lesson === 'chinese' || lesson === 'sentences') {
    const list = lesson === 'chinese' ? zh : stories
    return Array.from({ length: onePass ? 1 : 20 }, (_, i) => list[(index + i) % list.length]).join(
      lesson === 'chinese' ? '' : ' ',
    )
  }
  const data =
    lesson === 'words'
      ? more.split(' ')
      : [
          'asdf',
          'jkl;',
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
          'dad',
          'sad',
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
        ]
  const result = index === 0 ? (lesson === 'words' ? first.split(' ') : data.slice(0, 10)) : []
  let seed = index * 1009 + 37
  for (let i = 0; i < (onePass ? 36 : 850); i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const next = data[seed % data.length]
    if (next !== result.at(-1)) result.push(next)
  }
  return result.slice(0, onePass ? 36 : 820).join(' ')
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
export class Session {
  config: Config
  text: string[]
  private continuation: string[] = []
  unit: Unit
  typed: string[] = []
  rejected = false
  attempts = 0
  hits = 0
  correct = 0
  streak = 0
  bestStreak = 0
  missed: Record<string, number> = {}
  state: 'ready' | 'running' | 'paused' | 'finished' = 'ready'
  start = 0
  spent = 0
  constructor(config: Config, index = 0) {
    this.config = { ...config }
    const source = makeText(config, index)
    this.text = Array.from(source)
    this.unit = unitFor(source)
    if (config.duration === 'song') {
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
