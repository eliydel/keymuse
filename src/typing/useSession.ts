import { useEffect, useState } from 'react'
import {
  Session,
  defaults,
  rehearsal,
  nextLesson,
  pendingPinyin,
  type Result,
  type Config,
} from './session.ts'
import { readingsFor } from './readings.ts'
import { useStore } from '../store.ts'

export function useSession(strict: boolean, notify: (message: string) => void, onMistake: () => void) {
  const [config, saveConfig] = useStore('lesson', defaults)
  const [results, setResults] = useStore<Result[]>('results', [])
  const [s, setSession] = useState(() => new Session(config))
  const [done, setDone] = useState<Result>()
  const [now, tick] = useState(performance.now())
  const record = (t: number, completedSong = false) => {
    const item = s.finish(t)
    if (item) {
      if (completedSong) item.completedSong = true
      setResults((r) => [item, ...r].slice(0, 500))
      setDone(item)
      tick(t)
    }
  }
  function pause() {
    const t = performance.now()
    if (s.state === 'running') {
      if (s.expired(t)) record(t)
      else {
        s.pause(t)
        tick(t)
      }
    }
  }
  useEffect(() => {
    if (s.state !== 'running') return
    const timer = window.setInterval(() => {
      const t = performance.now()
      if (s.expired(t)) record(t)
      else tick(t)
    }, 100)
    const hide = () => {
      if (document.hidden) pause()
    }
    window.addEventListener('blur', pause)
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearInterval(timer)
      window.removeEventListener('blur', pause)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [s, s.state])
  function commit(text: string) {
    const t = performance.now()
    if (!text || s.state === 'finished' || s.state === 'paused') return
    if (s.expired(t)) {
      record(t)
      return
    }
    if (pendingPinyin(s, text)) {
      notify('正在练习中文，请切回中文输入法后继续')
      return
    }
    if (s.config.lesson === 'zhPhrases' && text === ' ' && s.phraseEnd(s.typed.length - 1)) return
    // Judge the committed text, never the raw pinyin or the candidate key.
    // A multi-character IME commit produces at most one missed-note slide.
    const errors = s.attempts - s.hits
    s.type(text, t, strict)
    if (s.attempts - s.hits > errors) onMistake()
    if (!s.next) record(t)
    else tick(t)
  }
  function reset(settings: Partial<Config> = {}, next = false) {
    const returning = s.config.rehearsing && !!settings.lesson
    const merged = { ...(returning ? config : s.config), ...settings }
    if (settings.lesson) delete merged.rehearsing
    const library = readingsFor(merged.lesson)
    if (settings.article === undefined && !returning) {
      const samePiece = library[s.article]?.title === readingsFor(s.config.lesson)[s.article]?.title
      if (settings.lesson && merged.lesson !== s.config.lesson) merged.article = samePiece ? s.article : 0
      else if (next) merged.article = library.length ? (s.article + 1) % library.length : s.article + 1
    }
    setDone(undefined)
    if (!merged.rehearsing) saveConfig(merged)
    setSession(new Session(merged))
    tick(performance.now())
  }
  function repeat(item: Result) {
    const custom = rehearsal(item)
    setDone(undefined)
    setSession(new Session({ custom, duration: 0, lesson: 'custom', rehearsing: true }))
    tick(performance.now())
  }
  return {
    s,
    stats: s.stats(now),
    done,
    results,
    commit,
    pause,
    reset,
    repeat,
    savedText: config.custom,
    nextSet() {
      if (s.config.rehearsing) reset(config)
      else reset(nextLesson(s.config, s.unit), true)
    },
    resume() {
      const t = performance.now()
      s.resume(t)
      tick(t)
    },
    erase() {
      s.backspace()
      tick(performance.now())
    },
    finish() {
      record(performance.now())
    },
    finishSong() {
      if (s.config.duration === 'song' && s.state === 'running') record(performance.now(), true)
    },
  }
}
export type LessonState = ReturnType<typeof useSession>
