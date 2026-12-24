import { useEffect, useRef, useState } from 'react'
import { Session, defaults, rehearsal, type Result, type Config } from './session.ts'
import { useStore } from '../store.ts'

export function useSession(strict: boolean) {
  const [config, saveConfig] = useStore('lesson', defaults)
  const [results, setResults] = useStore<Result[]>('results', [])
  const counter = useRef(0)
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
    s.type(text, t, strict)
    if (!s.next) record(t)
    else tick(t)
  }
  function reset(settings: Partial<Config> = {}, next = false) {
    const returning = s.config.rehearsing && !!settings.lesson
    const merged = { ...(returning ? config : s.config), ...settings }
    if (settings.lesson) delete merged.rehearsing
    if (next) counter.current++
    setDone(undefined)
    if (!merged.rehearsing) saveConfig(merged)
    setSession(new Session(merged, counter.current))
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
      else reset(s.config.lesson === 'custom' ? { lesson: 'words', duration: 30 } : {}, true)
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
