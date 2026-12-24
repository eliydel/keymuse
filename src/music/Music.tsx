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
} from 'lucide-react'
import { Dialog, Switcher, IconButton } from '../ui/controls.tsx'
import { useStore } from '../store.ts'
import { MusicPlayer } from './player.ts'
import { tracks, musicDefaults, sourceURL, type MusicPrefs, type Song } from './tracks.ts'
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
    return saved
  })
  const [custom, setCustom] = useState<{ name: string; count: number; selected: boolean }>()
  const [previewing, setPreviewing] = useState(false)
  const [flowing, setFlowing] = useState(false)
  const [engine] = useState(() => new MusicPlayer(() => audio.init(), notify, setPreviewing, setFlowing))
  const track: Song = custom?.selected ? 'local' : settings.track
  const music = { ...settings, track }
  const enabled = music.enabled && music.volume > 0 && !muted
  useEffect(() => {
    engine.configure({ ...music, enabled })
  }, [engine, settings, track, enabled, custom])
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
    flowing,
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
  const file = useRef<HTMLInputElement>(null)
  const follow = music.mode === 'keys'
  const current = tracks.find((t) => t.id === music.track)
  useEffect(() => {
    engine.beginAudition()
    return () => engine.endAudition()
  }, [engine])
  useEffect(() => {
    if (!enabled || !follow || busy) return
    const play = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.isComposing || !/^Key[A-Z]$/.test(e.code))
        return
      e.preventDefault()
      setReset(false)
      engine.strike()
    }
    window.addEventListener('keydown', play)
    return () => window.removeEventListener('keydown', play)
  }, [engine, enabled, follow, busy])
  const choose = (id: Song) => {
    setError('')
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
        <p className="music-help">
          {follow
            ? '慢打时逐音跟弹，1 秒内按 4 键接入整首原曲。停手后渐弱。'
            : '完整循环播放录音，切到其他标签页时暂停。'}
        </p>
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
                  engine.strike()
                }}
              >
                <Piano />
                试弹
              </button>
              <IconButton
                title="从第一个音重来"
                onClick={() => {
                  engine.reset()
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
        <div className="music-footnote" role="status">
          {error ||
            (reset
              ? '下次按键将从第一个音开始。'
              : c.flowing
                ? '原曲连奏中 · 停手后渐弱'
                : follow && enabled && !custom
                  ? '按字母键或点击「试弹」听效果，不计入练习。'
                  : '本地乐曲仅本次有效，不会上传。')}
        </div>
        <div className="music-mix">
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
            原录音转为单声道、调整音量并转码。跟弹时按曲序分段、添加尾音滑音和空间效果。
            {current && (
              <a href={sourceURL(current.id)} target="_blank" rel="noreferrer">
                查看这首原曲
              </a>
            )}
          </p>
        </details>
      </div>
    </Dialog>
  )
}
