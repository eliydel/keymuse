import { useEffect, useRef, useState } from 'react'
import { ArrowRight, AudioLines, Check, Piano, RotateCcw, Timer } from 'lucide-react'
import { Dialog } from '../ui/controls.tsx'
import { measuredRate, minTempo, maxCeiling, tempoFor } from './tempo.ts'
import { gapOptions, recommendedTempo, type TempoProfile } from './tracks.ts'
import type { MusicPlayer } from './player.ts'
import './tempo.css'

type Props = {
  value: TempoProfile
  saved: TempoProfile
  rate: number
  enabled: boolean
  enable: () => void
  engine: MusicPlayer
  change: (profile: TempoProfile) => void
  finish: (action: 'cancel' | 'use' | 'save') => void
}

export function TempoPanel({ value, saved, rate, enabled, enable, engine, change, finish }: Props) {
  const times = useRef<number[] | undefined>(undefined)
  const [left, setLeft] = useState(0)
  const [info, setInfo] = useState('')
  const [live, setLive] = useState(0)
  const current = useRef(value)
  current.current = value
  const calibrating = left > 0
  function hit(time?: number) {
    if (times.current) times.current.push(time ?? performance.now())
    if (enabled) engine.strike(time)
    setLive(engine.currentKeysPerSecond)
  }
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.metaKey || event.altKey || event.ctrlKey || event.isComposing || event.repeat) return
      if (
        !/^(?:Key[A-Z]|Digit[0-9]|Comma|Period|Semicolon|Slash|Quote|Minus|Equal)$/.test(event.code) &&
        !(event.code === 'Space' && (times.current || !(event.target instanceof HTMLButtonElement)))
      )
        return
      event.preventDefault()
      if (event.target instanceof HTMLButtonElement) event.target.blur()
      hit(event.timeStamp)
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [engine, enabled])
  useEffect(() => {
    const refresh = window.setInterval(() => {
      setLive(engine.currentKeysPerSecond)
      const taps = times.current
      if (!taps?.length) return
      const remaining = 5000 - (performance.now() - taps[0])
      if (remaining > 0) {
        setLeft(Math.ceil(remaining / 100) / 10)
        return
      }
      times.current = undefined
      setLeft(0)
      const reference = measuredRate(taps)
      if (!reference) {
        setInfo('按键太少，请重新校准。')
        return
      }
      change({ ...current.current, reference })
      setInfo('已将平常手速调到每秒 ' + reference + ' 键，可以继续试弹。')
    }, 90)
    return () => window.clearInterval(refresh)
  }, [engine, change])
  function calibrate() {
    setInfo('')
    if (times.current) {
      times.current = undefined
      setLeft(0)
    } else {
      times.current = []
      setLeft(5)
    }
  }
  function range(
    key: keyof TempoProfile,
    title: string,
    min: number,
    max: number,
    step: number,
    label: string,
  ) {
    return (
      <label className="tempo-control">
        <span>{title}</span>
        <input
          aria-label={title}
          type="range"
          min={min}
          max={max}
          step={step}
          aria-valuetext={label}
          value={value[key]}
          onChange={(e) => {
            const n = Number(e.currentTarget.value)
            const next = { ...value, [key]: n }
            if (key === 'base') next.ceiling = Math.max(n, next.ceiling)
            if (key === 'ceiling') next.base = Math.min(next.base, n)
            change(next)
            setInfo('')
          }}
        />
        <output>{label}</output>
      </label>
    )
  }
  const examples =
    value.reference === 1
      ? [1, 2, 4]
      : [Math.max(1, value.reference - 2), value.reference, value.reference + 3]
  const same = (other: TempoProfile) =>
    value.base === other.base &&
    value.slope === other.slope &&
    value.stopAfter === other.stopAfter &&
    value.reference === other.reference &&
    value.ceiling === other.ceiling
  return (
    <Dialog title="手速与曲速" close={() => finish('cancel')}>
      <div className="tempo-panel">
        <div className="tempo-audition">
          <div className="tempo-readout">
            <AudioLines aria-hidden />
            <span>
              {live ? live.toFixed(1) : '—'} <small>键/秒</small>
            </span>
            <ArrowRight />
            <span>{rate ? rate.toFixed(2) + '×' : '待机'}</span>
          </div>
          <button className="small-link tap-tempo" onClick={() => (enabled ? hit() : enable())}>
            <Piano />
            {enabled ? '试弹' : '开启音乐'}
          </button>
        </div>
        <div className="calibrate-row">
          <span role="status">
            {calibrating
              ? left === 5
                ? '按下第一个字母开始，照常打字 5 秒。'
                : '按平常速度打字，还剩 ' + left.toFixed(1) + ' 秒'
              : info || '按字母键试听，或测一下平常的打字速度。'}
          </span>
          <button className="small-link" onClick={calibrate}>
            <Timer />
            {calibrating ? '取消校准' : '校准手速'}
          </button>
        </div>
        <div className="tempo-sliders">
          {range('reference', '平常手速', 1, 15, 0.1, value.reference.toFixed(1) + ' 键/秒')}
          {range('base', '平常曲速', minTempo, 1.5, 0.05, value.base.toFixed(2) + '×')}
          {range(
            'slope',
            '加速比例',
            0,
            0.3,
            0.01,
            value.slope === 0 ? '固定' : '+' + value.slope.toFixed(2) + '×',
          )}
          {range('ceiling', '最高倍速', minTempo, maxCeiling, 0.05, value.ceiling.toFixed(2) + '×')}
        </div>
        <p className="tempo-rule">
          {value.slope > 0
            ? '每秒多打 1 键，曲速增加 ' + value.slope.toFixed(2) + ' 倍。慢打最低 0.60 倍。'
            : '已锁定在 ' + value.base.toFixed(2) + ' 倍。提高加速比例即可随手速变速。'}
        </p>
        <div className="tempo-examples" aria-label="曲速对照">
          {examples.map((keys) => (
            <div key={keys} className={value.reference === keys ? 'reference' : undefined}>
              <small>{Number(keys.toFixed(1))} 键/秒</small>
              <strong>{tempoFor(keys, value).toFixed(2)}×</strong>
            </div>
          ))}
        </div>
        <div className="gap-control">
          <div role="group" aria-label="停手收声">
            <b>停手收声</b>
            <div className="choices">
              {gapOptions.map((stopAfter) => (
                <button
                  key={stopAfter}
                  aria-pressed={value.stopAfter === stopAfter}
                  onClick={() => change({ ...value, stopAfter })}
                >
                  {stopAfter ? stopAfter.toFixed(1) + ' 秒' : '自动'}
                </button>
              ))}
            </div>
          </div>
          <p>
            {value.stopAfter
              ? '从最后一键算起，' + value.stopAfter.toFixed(1) + ' 秒后完全停下。中途接着打，旋律继续。'
              : '换词时保持连奏，停手约 0.9 秒后收声。慢打时最多等 1.2 秒。'}
          </p>
        </div>
        <div className="tempo-presets">
          <button
            className="small-link"
            disabled={same(recommendedTempo)}
            onClick={() => {
              setInfo('')
              change(recommendedTempo)
            }}
          >
            <RotateCcw />
            恢复推荐
          </button>
          <button
            className="small-link"
            disabled={same(saved)}
            onClick={() => {
              setInfo('')
              change(saved)
            }}
          >
            还原我的默认值
          </button>
        </div>
        <div className="tempo-actions">
          <button className="button secondary" disabled={calibrating} onClick={() => finish('use')}>
            仅本次使用
          </button>
          <button className="button primary" disabled={calibrating} onClick={() => finish('save')}>
            <Check />
            设为默认
          </button>
        </div>
      </div>
    </Dialog>
  )
}
