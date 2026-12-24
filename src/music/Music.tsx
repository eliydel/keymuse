import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Music2,
  Piano,
  AudioLines,
  Play,
  Square,
  FolderOpen,
  RotateCcw,
  FileAudio,
  Repeat2,
  Sparkles,
  SlidersHorizontal,
  ChevronRight,
} from 'lucide-react'
import { Dialog, Switcher, IconButton } from '../ui/controls.tsx'
import { useStore } from '../store.ts'
import { MusicPlayer } from './player.ts'
import { TempoMeter } from './TempoMeter.tsx'
import { profileFor } from './tempo.ts'
import { TempoPanel } from './TempoPanel.tsx'
import type { TempoProfile } from './tracks.ts'
import { tracks, musicDefaults, openingTrack, sourceURL, type MusicPrefs, type Song } from './tracks.ts'
import type { KeySound } from '../keyboard/sound.ts'
import './music.css'

export function useMusic(audio: KeySound, muted: boolean, unmute: () => void, notify: (s: string) => void) {
  const [settings, set] = useStore<MusicPrefs>('music', musicDefaults, (saved) => {
    // Switch only the untouched stock settings from the first preview.
    if (
      saved.glide === undefined &&
      saved.track === 'music-box' &&
      saved.enabled &&
      saved.mode === 'keys' &&
      saved.volume === 0.46 &&
      saved.motion
    )
      return musicDefaults
    const { ceiling, ...rest } = saved as MusicPrefs & { ceiling?: number }
    const migrated = ceiling === 1 ? { base: 1, slope: 0, ceiling: 1 } : { ceiling }
    return { ...rest, track: openingTrack(rest.track), tempo: profileFor(rest.tempo ?? migrated) }
  })
  const [trial, setTrial] = useState<TempoProfile>()
  const [custom, setCustom] = useState<{ name: string; count: number; selected: boolean }>()
  const [previewing, setPreviewing] = useState(false)
  const [rate, setRate] = useState(0)
  const [engine] = useState(() => new MusicPlayer(() => audio.init(), notify, setPreviewing, setRate))
  const track: Song = custom?.selected ? 'local' : settings.track
  const music = { ...settings, track, tempo: trial ?? settings.tempo }
  const enabled = music.enabled && music.volume > 0 && !muted
  useEffect(() => {
    engine.configure({ ...music, enabled })
  }, [engine, settings, track, enabled, custom, trial])
  useEffect(() => {
    const unlock = () => engine.unlock()
    const visibility = () => engine.hide(document.hidden)
    const hide = () => engine.hide(true)
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', visibility)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', visibility)
      document.removeEventListener('visibilitychange', visibility)
      engine.dispose()
    }
  }, [engine])
  function apply(next: Partial<MusicPrefs>) {
    const { track: id, ...prefs } = next
    if (id) setCustom((item) => item && { ...item, selected: id === 'local' })
    if (next.enabled || next.mode || id || next.volume) {
      if (muted) unmute()
      engine.unlock(true)
      prefs.enabled = true
      if (!settings.volume && next.volume === undefined) prefs.volume = musicDefaults.volume
    }
    set((old) => ({ ...old, ...prefs, ...(id && id !== 'local' ? { track: id } : {}) }))
  }
  return {
    music,
    apply,
    nextSong() {
      const list: { id: Song; name: string }[] = [...tracks]
      if (custom) list.push({ id: 'local', name: custom.name })
      const current = list.findIndex((item) => item.id === track)
      const next = list[(current + 1) % list.length]
      apply({ track: next.id })
      notify('已切换到「' + next.name + '」')
    },
    flowing: rate > 0,
    rate,
    setTrial,
    trial,
    saved: settings.tempo,
    saveTempo: (tempo: TempoProfile) => {
      set((old) => ({ ...old, tempo }))
      setTrial(undefined)
    },
    enabled,
    engine,
    previewing,
    custom,
    async importFile(file: File) {
      const count = await engine.importSong(file)
      setCustom({ name: file.name.replace(/\.[^.]+$/, ''), count, selected: true })
      apply({ track: 'local', mode: 'keys' })
    },
  }
}

type MusicControl = ReturnType<typeof useMusic>
type Props = { control: MusicControl; close: () => void; volume: number; setVolume: (v: number) => void }
export function MusicDialog({ control: c, close, volume, setVolume }: Props) {
  const { music, apply, engine, custom, enabled, previewing } = c
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reset, setReset] = useState(false)
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  const before = useRef<TempoProfile | undefined>(undefined)
  const file = useRef<HTMLInputElement>(null)
  const follow = music.mode === 'keys'
  const current = tracks.find((t) => t.id === music.track)
  useEffect(() => {
    engine.beginAudition()
    return () => engine.endAudition()
  }, [engine])
  useEffect(() => {
    if (!enabled || busy || editing) return
    const play = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.isComposing || !/^Key[A-Z]$/.test(e.code))
        return
      e.preventDefault()
      setReset(false)
      setNotice('')
      engine.strike(e.timeStamp)
    }
    window.addEventListener('keydown', play)
    return () => window.removeEventListener('keydown', play)
  }, [engine, enabled, busy, editing])
  const choose = (id: Song) => {
    setError('')
    setNotice('')
    engine.preview(false)
    apply({ track: id })
    setReset(false)
  }
  function range(name: string, value: number, change: (v: number) => void, audition?: () => void) {
    return (
      <label className="music-volume">
        <span>{name}</span>
        <input
          type="range"
          aria-label={name}
          min="0"
          max="100"
          value={Math.round(value * 100)}
          onChange={(e) => change(Number(e.currentTarget.value) / 100)}
          onPointerUp={audition}
          onKeyUp={(e) => {
            if (/^(Arrow|Home|End|Page)/.test(e.key)) audition?.()
          }}
        />
        <output>{Math.round(value * 100)}%</output>
      </label>
    )
  }
  if (editing)
    return (
      <TempoPanel
        value={music.tempo}
        saved={c.saved}
        rate={c.rate}
        engine={engine}
        enabled={enabled}
        enable={() => apply({ enabled: true })}
        change={c.setTrial}
        finish={(action) => {
          engine.stop()
          if (action === 'save') {
            c.saveTempo(music.tempo)
            setNotice('已设为默认，下次打开自动使用。')
          } else if (action === 'cancel') c.setTrial(before.current)
          else setNotice('仅本次使用，默认设置不变。')
          setEditing(false)
        }}
      />
    )
  return (
    <Dialog title="按键音乐" close={close}>
      <div className="music-sheet">
        <div className="music-row">
          <div className="choices" aria-label="播放方式" role="group">
            <button aria-pressed={follow} onClick={() => apply({ mode: 'keys' })}>
              <AudioLines />
              按键跟弹
            </button>
            <button aria-pressed={!follow} onClick={() => apply({ mode: 'loop' })}>
              <Repeat2 />
              原曲循环
            </button>
          </div>
          <Switcher label="开启音乐" value={enabled} onChange={(v) => apply({ enabled: v })} />
        </div>
        {follow ? (
          <div className="music-row smooth-option">
            <div>
              <b>慢打连奏</b>
              <p className="music-help">
                {music.smooth ? '音符自然重叠，错音会跑调下滑。' : '逐音跟弹，1 秒内连按 4 键后持续连奏。'}
              </p>
            </div>
            <Switcher label="慢打连奏" value={music.smooth} onChange={(smooth) => apply({ smooth })} />
          </div>
        ) : (
          <p className="music-help">按键时播放整曲，停手暂停，继续打字从原处接上。</p>
        )}
        <div className="music-list" role="group" aria-label="选择乐曲">
          {tracks.map((item, i) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={item.id === music.track}
              onClick={() => choose(item.id)}
            >
              <span className={'track-icon track-' + i}>
                {item.id === music.track && enabled ? <AudioLines /> : <Music2 />}
              </span>
              <span>
                <b>{item.name}</b>
                <small>{item.title}</small>
              </span>
              {item.id === music.track && <Check />}
            </button>
          ))}
          {custom && (
            <button type="button" aria-pressed={music.track === 'local'} onClick={() => choose('local')}>
              <span className="track-icon track-3">
                <FileAudio />
              </span>
              <span>
                <b>{custom.name}</b>
                <small>本地音频 · {custom.count} 处起音</small>
              </span>
              {music.track === 'local' && <Check />}
            </button>
          )}
        </div>
        <div className="music-row music-tools">
          <button
            className="small-link"
            disabled={busy}
            title="本地乐曲仅本次有效，不会上传"
            onClick={() => file.current?.click()}
          >
            <FolderOpen />
            {busy ? '正在识别起音…' : '导入乐曲'}
          </button>
          <input
            type="file"
            hidden
            ref={file}
            accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac"
            aria-label="本地音乐文件"
            onChange={async (e) => {
              const f = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (!f) return
              setError('')
              setBusy(true)
              try {
                await c.importFile(f)
              } catch (err) {
                setError(
                  err instanceof Error && /[\u4e00-\u9fff]/u.test(err.message)
                    ? err.message
                    : '无法读取，建议换用 MP3 或 WAV 纯音乐。',
                )
              } finally {
                setBusy(false)
              }
            }}
          />
          {follow && (
            <div className="music-row">
              <button
                className="small-link audition"
                disabled={!enabled || busy}
                onClick={() => {
                  setReset(false)
                  setNotice('')
                  engine.strike()
                }}
              >
                <Piano />
                试弹
              </button>
              <button
                className="small-link"
                disabled={!enabled || busy}
                onClick={() => {
                  engine.hearGlide(true)
                  setReset(false)
                  setNotice('练习中打错字，会听到这个下滑音。')
                }}
              >
                试听错音
              </button>
              <IconButton
                title="从第一个音重来"
                onClick={() => {
                  engine.reset()
                  setNotice('')
                  setReset(true)
                }}
              >
                <RotateCcw />
              </IconButton>
              <button
                className="small-link"
                disabled={!enabled}
                onClick={() => engine.preview(!previewing)}
              >
                {previewing ? <Square /> : <Play />}
                {previewing ? '停止试听' : '试听原曲'}
              </button>
            </div>
          )}
        </div>
        <div className="music-footnote">
          <span role="status">
            {error ||
              notice ||
              (reset
                ? '下次按键将从第一个音开始。'
                : c.flowing
                  ? follow
                    ? '正在连奏'
                    : '正在循环播放'
                  : !enabled
                    ? '打开音乐后即可试听。'
                    : music.track === 'local'
                      ? '导入的乐曲仅本次有效，不会上传。'
                      : follow
                        ? '按字母键或点击「试弹」听效果，不计入练习。'
                        : '按字母键试听，停手时音乐会淡出。')}
          </span>
          {c.flowing && <TempoMeter rate={c.rate} ceiling={music.tempo.ceiling} />}
        </div>
        <div className="music-mix">
          <button
            className="tempo-open"
            aria-label="手速与曲速"
            disabled={busy}
            onClick={() => {
              engine.stop()
              before.current = c.trial
              setReset(false)
              setNotice('')
              setError('')
              setEditing(true)
            }}
          >
            <SlidersHorizontal />
            <b>手速与曲速</b>
            <span>
              {music.tempo.reference} 键/秒 → {music.tempo.base.toFixed(2)}×
            </span>
            <ChevronRight />
          </button>
          {range('音乐音量', enabled ? music.volume : 0, (v) => apply({ volume: v, enabled: v > 0 }))}
          {follow &&
            range(
              '尾音滑音',
              music.glide,
              (v) => apply({ glide: v }),
              () => engine.hearGlide(),
            )}
          {range('机械键音', volume, setVolume)}
          <div className="music-row note-switch">
            <span>
              <Sparkles />
              跳动音符
            </span>
            <Switcher label="跳动音符" value={music.motion} onChange={(motion) => apply({ motion })} />
          </div>
        </div>
        <details className="credits">
          <summary>音乐来源与授权</summary>
          <p>Music Box Theme、Clear Waters、Heartwarming</p>
          <p>
            Kevin MacLeod (
            <a href="https://incompetech.com/music/royalty-free/" target="_blank" rel="noreferrer">
              incompetech.com
            </a>
            ) ·{' '}
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
              CC BY 4.0
            </a>
          </p>
          <p>
            以上三首录音转为单声道、调整音量并转码。跟弹的钟琴音采自 Music Box
            Theme，经移调、滑音和混响处理。
            {current && current.isrc && (
              <a href={sourceURL(current.id)} target="_blank" rel="noreferrer">
                查看这首原曲
              </a>
            )}
          </p>
          {tracks.some((track) => track.id === 'farewell') && (
            <p>《诀别书》 · 邓垚，来自本机文件，仅限个人使用。</p>
          )}
        </details>
      </div>
    </Dialog>
  )
}
