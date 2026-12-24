import { useState, useEffect, useRef, useCallback, type CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeftRight, Keyboard as KeyboardIcon, Volume2, VolumeX } from 'lucide-react'
import { useMusic, MusicDialog } from './music/Music.tsx'
import { tracks } from './music/tracks.ts'
import { KeySound } from './keyboard/sound.ts'
import { asset } from './assets.ts'
import { Keyboard, type Viewer } from './keyboard/Keyboard.tsx'
import { allKeys, boards, findCode, type BoardId } from './keyboard/layouts.ts'
import { defaultView, galleryView, getScene, getSwitch, type View, type Switch } from './keyboard/design.ts'
import { Header, Dialog, Switcher, type Page, IconButton, type ViewControls } from './ui/controls.tsx'
import { Gallery } from './ui/Gallery.tsx'
import { Practice } from './ui/Practice.tsx'
import { Records } from './ui/Records.tsx'
import { Workshop, type StudioTab, type Brush, Choices } from './ui/Workshop.tsx'
import { useBoard, useStore, prefs, exportImage, type Prefs } from './store.ts'
import { useSession } from './typing/useSession.ts'
import './style.css'

function App() {
  const [page, setPage] = useState<Page>('gallery')
  const [preferences, savePrefs] = useStore('preferences', prefs)
  const [settings, showSettings] = useState(false)
  const [musicOpen, showMusic] = useState(false)
  const [modal, setModal] = useState(false)
  const [toast, setToast] = useState('')
  const clear = useRef<number>(0)
  const [fallback, setFallback] = useState(false)
  const [photo, setPhoto] = useState<HTMLImageElement>()
  const [view, onView] = useState<View>(galleryView)
  const [spin, setSpin] = useState(false)
  const [tab, setTab] = useState<StudioTab>('theme')
  const [bare, setBare] = useState(false)
  const [brush, setBrush] = useState<Brush>({ zone: 'base', color: '#ff5a90', erase: false })
  const [shift, setShift] = useState(false)
  const [caps, setCaps] = useState(false)
  const keys = useRef<Viewer>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const [audio] = useState(() => new KeySound())
  useEffect(() => {
    void audio.prepare(asset('switches/keys.wav'))
  }, [audio])
  const control = useBoard()
  const { design: d, change } = control
  const { volume, muted, strict, hint, artPic } = preferences
  const notify = useCallback((v: string) => {
    window.clearTimeout(clear.current)
    setToast(v)
    clear.current = window.setTimeout(() => setToast(''), 2300)
  }, [])
  const studio = page === 'workshop',
    gallery = page === 'gallery',
    practice = page === 'practice'
  const painting = studio && tab === 'paint' && brush.zone === 'single'
  const testingSwitches = studio && tab === 'sound'
  const setting = (next: Partial<Prefs>) => savePrefs((p) => ({ ...p, ...next }))
  const musicControl = useMusic(audio, muted, () => setting({ muted: false }), notify)
  const { engine: music, music: musicPrefs, enabled: musicEnabled } = musicControl
  const l = useSession(strict, notify, () => music.mistake())
  useEffect(() => {
    if (testingSwitches) music.stop()
    return () => audio.cancel()
  }, [testingSwitches, audio, music])
  const songSession = practice && l.s.config.duration === 'song' && !l.done ? l.s : undefined
  const songProgress = music.progress
  const follow = musicEnabled && musicPrefs.mode === 'keys'
  const followSong = () => musicControl.apply({ mode: 'keys' })
  useEffect(() => {
    if (practice && !musicOpen) l.s.noteTempo(musicControl.rate)
  }, [practice, musicOpen, l.s, l.s.state, musicControl.rate])
  useEffect(() => {
    if (!songSession) return
    music.enterSong(songSession)
    return () => music.leaveSong()
  }, [music, songSession])
  useEffect(() => {
    if (practice && l.s.state !== 'running') music.pausePractice()
  }, [practice, l.s, l.s.state, music])
  useEffect(() => {
    if (songSession?.state === 'running' && songProgress >= 1) l.finishSong()
  }, [music, songSession, songSession?.state, songProgress])
  const lastHardwareKey = useRef(-Infinity)
  function ring(code: string, at?: number) {
    if (testingSwitches) return
    if (practice && (l.s.state === 'paused' || l.done)) return
    const energy = music.strike(at)
    if (musicPrefs.motion && energy !== undefined && musicPrefs.mode === 'keys')
      keys.current?.chime(code, energy)
  }
  function mobileKey(text: string) {
    if (performance.now() - lastHardwareKey.current < 90 || !text) return
    const code = findCode(Array.from(text)[0]) || 'Space'
    ring(code)
    keys.current?.press(code)
    audio.tap(getSwitch(d), code)
    window.setTimeout(() => keys.current?.release(code), 90)
  }
  const pick = (id: BoardId) => {
    if (d.board !== id) {
      audio.cancel()
      control.pick(id)
      setBare(false)
    }
  }
  function step(n: number) {
    const i = boards.findIndex((b) => b.id === d.board)
    pick(boards[(i + boards.length + n) % boards.length].id)
  }
  function navigate(to: Page) {
    if (to === page) return
    audio.cancel()
    if (practice) music.pausePractice()
    l.pause()
    setSpin(false)
    setShift(false)
    setCaps(false)
    setPage(to)
    setBare(false)
    setModal(false)
    keys.current?.release()
    if (to !== 'records') {
      const camera = to === 'gallery' ? galleryView : defaultView
      if (keys.current) keys.current.move(camera)
      else onView(camera)
    }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  function focus() {
    if (practice && matchMedia('(pointer:fine)').matches) field.current?.focus({ preventScroll: true })
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }
  function preview(sw: Switch, single = false) {
    music.stop()
    if (muted || volume === 0) {
      audio.setVolume(volume || 0.55, false)
      setting({ volume: volume || 0.55, muted: false })
      notify('已开启键音')
    }
    audio.preview(sw, single)
  }
  function mute() {
    const next = !muted && (volume > 0 || musicEnabled)
    setting({
      muted: next,
      volume: volume || (musicPrefs.enabled && musicPrefs.volume > 0) ? volume : 0.42,
    })
    notify(next ? '声音已关闭' : '声音已开启')
  }
  function volumeChange(v: number) {
    setting({ volume: v, muted: v === 0 })
    notify('音量 ' + Math.round(v * 100) + '%')
  }
  const viewProps: ViewControls = {
    view,
    spin,
    fallback,
    setSpin,
    setView: (pos) => keys.current?.move(pos),
    adjust: (by) => keys.current?.zoom(by),
    reset: () => keys.current?.move(gallery ? galleryView : defaultView),
  }
  function download() {
    const canvas = keys.current?.capture()
    if (canvas) exportImage(canvas, d.board)
    else notify('模型尚未加载，请稍后再试')
  }
  function inputKey(code: string, value?: string) {
    if (!practice || modal || settings || musicOpen || l.done) return
    if (code === 'Backspace') l.erase()
    else if (value) l.commit(value)
  }
  function tap(code: string) {
    if (code === 'Dial') {
      mute()
      return
    }
    if (code === 'Screen') {
      const modes = ['orbit', 'cat', 'speed', 'time', ...(artPic ? ['photo' as const] : [])] as const
      change({ screen: modes[(modes.indexOf(d.screen) + 1) % modes.length] })
      return
    }
    if (painting) {
      const paint = { ...d.paint }
      if (brush.erase) delete paint[code]
      else paint[code] = brush.color
      change({ paint })
      return
    }
    const key = allKeys.get(code)
    if (!key) return
    const useUpper = code.startsWith('Key') ? shift !== caps : shift
    const value = useUpper && key.shift ? key.shift : key.char
    if (code === 'CapsLock') setCaps(!caps)
    else if (code.startsWith('Shift')) setShift(!shift)
    else if (value && shift) setShift(false)
    const wrong = practice && !!value && l.s.next !== value
    keys.current?.press(code, wrong)
    ring(code)
    audio.tap(getSwitch(d), code)
    window.setTimeout(() => keys.current?.release(code), 85)
    inputKey(code, value)
  }
  useEffect(() => {
    if (!artPic) {
      setPhoto(undefined)
      return
    }
    const img = new Image()
    img.onload = () => setPhoto(img)
    img.src = artPic
    return () => {
      img.onload = null
    }
  }, [artPic])
  useEffect(() => {
    const mix = musicEnabled && !testingSwitches ? (musicControl.flowing ? 0.4 : 0.6) : 1
    audio.setVolume(volume, muted, mix)
  }, [audio, muted, volume, musicEnabled, musicControl.flowing, testingSwitches])
  useEffect(() => {
    const failed = () => notify('浏览器未能保存，当前更改仅在本次打开时有效')
    addEventListener('save-failed', failed)
    return () => {
      removeEventListener('save-failed', failed)
      audio.close()
      clearTimeout(clear.current)
    }
  }, [audio, notify])
  const held = useRef(new Map<string, Switch>())
  useEffect(() => {
    function down(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      if (document.querySelector('dialog[open]') || !target || page === 'records') return
      if (target !== field.current && (target.matches('input,textarea,select') || target.isContentEditable))
        return
      if (e.metaKey || e.ctrlKey || e.altKey) {
        if (studio && (e.metaKey || e.ctrlKey) && e.code === 'KeyZ') {
          e.preventDefault()
          control.history(!e.shiftKey)
        }
        return
      }
      const composing = e.isComposing || e.keyCode === 229 || target.dataset?.composing === 'true'
      if (!composing && e.key === 'Tab') {
        if (!e.repeat && !practice) ring('Tab', e.timeStamp)
        return
      }
      if (!composing && e.key === 'Escape') {
        if (l.s.state === 'running') l.pause()
        else if (spin) setSpin(false)
        else if (studio && bare) setBare(false)
        return
      }
      // Once someone begins playing or typing, a later space belongs to the
      // board and must not re-open the last menu or trigger its button.
      if (target.closest('button') && e.key.length === 1 && e.key !== ' ') target.closest('button')?.blur()
      if (
        target.closest('button') &&
        (e.key === ' ' || e.key === 'Enter') &&
        target.matches(':focus-visible') &&
        !target.matches('.board-thumb,.gallery-arrows button')
      )
        return
      if (gallery && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault()
        step(e.key === 'ArrowLeft' ? -1 : 1)
        return
      }
      if (e.key === 'Enter' && practice && l.s.state === 'paused') {
        e.preventDefault()
        l.resume()
        return
      }
      if (
        e.key === 'Enter' &&
        gallery &&
        (!target.closest('button') || target.matches('.board-thumb,.gallery-arrows button'))
      ) {
        e.preventDefault()
        navigate('practice')
        return
      }
      const value = !composing && Array.from(e.key).length === 1 ? e.key : undefined
      const code = e.code || findCode(e.key) || ''
      if (!e.repeat && allKeys.has(code)) {
        lastHardwareKey.current = performance.now()
        if (!practice || l.s.state !== 'paused') ring(code, e.timeStamp)
        const sw = getSwitch(d)
        const wrong = practice && !!value && value !== l.s.next
        keys.current?.press(code, wrong)
        audio.play(sw, code, false, e.timeStamp)
        held.current.set(code, sw)
      }
      if (composing) return
      if (practice && (value || e.key === 'Backspace')) {
        // Leave printable input to the native text field for Chinese.
        // The first keydown can precede compositionstart on Windows.
        if (target === field.current && l.s.unit === '字/分' && value) return
        e.preventDefault()
        inputKey(e.key === 'Backspace' ? 'Backspace' : code, value)
        if (!e.repeat && target !== field.current && matchMedia('(pointer:fine)').matches) focus()
      } else if ((studio || gallery) && (e.key === ' ' || e.key === 'Backspace')) {
        e.preventDefault()
      }
    }
    function up(e: KeyboardEvent) {
      const code = e.code || findCode(e.key) || ''
      const sw = held.current.get(code)
      if (sw) {
        keys.current?.release(code)
        audio.play(sw, code, true, e.timeStamp)
        held.current.delete(code)
      }
    }
    function reset() {
      audio.cancel()
      keys.current?.release()
      held.current.clear()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', reset)
    }
  })
  return (
    <div
      className={'app' + (d.dots ? ' dotted' : '') + (d.scene === 'night' ? ' dark' : '')}
      style={{ '--back': getScene(d).color } as CSSProperties}
    >
      <Header
        page={page}
        open={navigate}
        musicOn={musicEnabled}
        flowing={musicControl.flowing}
        rate={musicControl.rate}
        nextSong={
          practice && musicEnabled && !l.done
            ? () => {
                musicControl.nextSong()
                // Clicking next should not dismiss an active pinyin candidate.
                if (l.s.state !== 'paused' && document.activeElement !== field.current) focus()
              }
            : undefined
        }
        music={() => {
          l.pause()
          showMusic(true)
        }}
        mute={muted || (!volume && !musicEnabled)}
        toggle={mute}
        settings={() => {
          l.pause()
          showSettings(true)
        }}
        notify={notify}
      />
      <main className={'page ' + page}>
        {page !== 'records' && (
          <Keyboard
            ref={keys}
            design={d}
            gallery={gallery}
            bare={studio && tab === 'sound' && bare}
            orientation={view}
            spinning={spin}
            onSpin={setSpin}
            onView={onView}
            onFocus={focus}
            onClickKey={tap}
            muted={muted}
            volume={volume}
            onDial={volumeChange}
            onFallback={() => setFallback(true)}
            paintMode={painting}
            hint={
              shift
                ? 'ShiftLeft'
                : caps
                  ? 'CapsLock'
                  : practice && hint && l.s.state !== 'paused'
                    ? findCode(l.s.next)
                    : undefined
            }
            speed={l.stats.pace}
            pic={photo}
          />
        )}
        {gallery && (
          <Gallery
            design={d}
            select={pick}
            step={step}
            preview={() => preview(getSwitch(d))}
            customize={() => navigate('workshop')}
            practice={() => navigate('practice')}
            viewProps={viewProps}
          />
        )}
        {studio && (
          <Workshop
            ctrl={control}
            viewProps={viewProps}
            tab={tab}
            setTab={(t) => {
              setTab(t)
              setBare(false)
            }}
            bare={bare}
            setBare={setBare}
            brush={brush}
            setBrush={setBrush}
            prefs={preferences}
            setPrefs={setting}
            pick={pick}
            notify={notify}
            preview={preview}
            download={download}
            practice={() => navigate('practice')}
          />
        )}
        {practice && (
          <Practice
            panelOpen={musicOpen || settings}
            song={{
              progress: songProgress,
              rate: musicControl.rate,
              ceiling: musicPrefs.tempo.ceiling,
              active: follow,
              name:
                tracks.find((t) => t.id === musicPrefs.track)?.name ??
                musicControl.custom?.name ??
                '本地乐曲',
              follow: followSong,
            }}
            mobileKey={mobileKey}
            lesson={l}
            field={field}
            prefs={preferences}
            d={d}
            change={change}
            pick={pick}
            preview={preview}
            controls={viewProps}
            customize={() => navigate('workshop')}
            setModal={setModal}
          />
        )}
        {page === 'records' && (
          <Records
            items={l.results}
            practice={(unit) => {
              if (l.s.unit !== unit) l.reset({ lesson: unit === 'WPM' ? 'words' : 'chinese' })
              navigate('practice')
            }}
            repeat={(item) => {
              l.repeat(item)
              navigate('practice')
            }}
          />
        )}
      </main>
      {musicOpen && (
        <MusicDialog
          control={musicControl}
          close={() => showMusic(false)}
          volume={muted ? 0 : volume}
          setVolume={(v) => setting({ volume: v, muted: false })}
        />
      )}
      {settings && (
        <Dialog title="设置" close={() => showSettings(false)}>
          <div className="settings-list">
            <label>
              <span>键盘音量</span>
              <div className="volume-edit">
                <IconButton
                  title={muted || !volume ? '开启键音' : '关闭键音'}
                  onClick={() => setting({ volume: muted || !volume ? 0.35 : 0, muted: false })}
                >
                  {muted || !volume ? <VolumeX /> : <Volume2 />}
                </IconButton>
                <input
                  aria-label="音量"
                  type="range"
                  min="0"
                  max="100"
                  value={muted ? 0 : Math.round(volume * 100)}
                  onChange={(e) => setting({ volume: +e.target.value / 100, muted: false })}
                  onPointerUp={() => audio.preview(getSwitch(d), true)}
                />
                <small>{muted ? 0 : Math.round(volume * 100)}%</small>
              </div>
            </label>
            <div>
              <span>细波点背景</span>
              <Switcher label="细波点背景" value={d.dots} onChange={(dots) => change({ dots })} />
            </div>
            <div>
              <span>下一键提示</span>
              <Switcher label="下一键提示" value={hint} onChange={(hint) => setting({ hint })} />
            </div>
            <div>
              <span>
                严格模式<small>打错时光标停在原处</small>
              </span>
              <Switcher label="严格模式" value={strict} onChange={(strict) => setting({ strict })} />
            </div>
            <div>
              <span>练习字号</span>
              <Choices
                items={{ '22': '小', '26': '中', '30': '大' }}
                value={String(preferences.fontSize)}
                select={(fontSize) => setting({ fontSize: +fontSize })}
              />
            </div>
          </div>
          <div className="shortcuts">
            <p>
              <KeyboardIcon /> 点击顶部音符，选择按键跟弹或原曲循环。
            </p>
            <p>
              <ArrowLeftRight /> 在展厅按方向键切换键盘，按 Enter 练习。
            </p>
            <p>
              <KeyboardIcon /> 打字时按 Esc 暂停，按 Enter 继续。
            </p>
          </div>
        </Dialog>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
