import {
  memo,
  useLayoutEffect,
  useState,
  useRef,
  useEffect,
  useMemo,
  type RefObject,
  type CSSProperties,
} from 'react'
import {
  Timer,
  Music2,
  Gauge,
  Crosshair,
  Languages,
  RotateCcw,
  Shuffle,
  Pause,
  Play,
  Keyboard,
  Paintbrush,
  Square,
  PencilLine,
  Check,
  ArrowRight,
  Volume2,
  BookOpen,
} from 'lucide-react'
import {
  cleanText,
  customLimit,
  lessons,
  mistakes,
  durationLabel,
  type Result,
  type Session,
} from '../typing/session.ts'
import { readingsFor } from '../typing/readings.ts'
import type { LessonState } from '../typing/useSession.ts'
import { TempoMeter } from '../music/TempoMeter.tsx'
import { boards, type BoardId } from '../keyboard/layouts.ts'
import {
  type Design,
  getTheme,
  getSwitch,
  switches,
  themes,
  type Switch,
  setTheme,
  groupColor,
} from '../keyboard/design.ts'
import type { Prefs } from '../store.ts'
import { Dialog, MenuOption, Pop, IconButton, ViewMenu, type ViewControls } from './controls.tsx'

const TextTrack = memo(function TextTrack({
  s,
  field,
  index,
  rejected,
  fontsize,
}: {
  s: Session
  field: RefObject<HTMLTextAreaElement | null>
  index: number
  rejected: boolean
  fontsize: number
}) {
  const focus = () => field.current?.focus({ preventScroll: true })
  const track = useRef<HTMLDivElement>(null)
  const cursor = useRef<HTMLSpanElement>(null)
  const [start, setStart] = useState(0)
  useLayoutEffect(() => setStart(0), [s])
  const first = index < start ? 0 : start
  const chars = s.text.slice(first, Math.max(first + 650, index + 370))
  const blocks: { text: string; pos: number }[][] = []
  let word: { text: string; pos: number }[] = []
  chars.forEach((text, i) => {
    word.push({ text, pos: first + i })
    const punctuation = /^[，。！？、）》」】]$/u.test(chars[i + 1] ?? '')
    if (text === ' ' || (s.unit === '字/分' && !punctuation) || word.length >= 16) {
      blocks.push(word)
      word = []
    }
  })
  if (word.length) blocks.push(word)
  useLayoutEffect(() => {
    const area = track.current
    const measure = () => {
      if (!area || !cursor.current) return
      const lineHeight = parseFloat(getComputedStyle(area).lineHeight)
      const line = Math.floor((cursor.current.offsetTop + lineHeight * 0.15) / lineHeight)
      area.style.transform = 'translateY(-' + Math.max(0, line - 1) * lineHeight + 'px)'
      if (line > 7) {
        const nodes = [...area.querySelectorAll<HTMLElement>('.word')]
        const target = nodes.find((n) => n.offsetTop >= (line - 3) * lineHeight - 0.5)
        const pos = Number(target?.dataset.pos)
        if (pos > first && pos < index) setStart(pos)
      } else if (line < 1 && first > 0) setStart(Math.max(0, first - 300))
    }
    measure()
    if (!area) return
    const o = new ResizeObserver(measure)
    o.observe(area)
    return () => o.disconnect()
  }, [s, index, first, fontsize])
  return (
    <div
      className={'text-track' + (s.unit === '字/分' ? ' han' : '')}
      style={{ '--font-px': fontsize + 'px' } as CSSProperties}
      onClick={focus}
    >
      <div className="words" ref={track}>
        {blocks.map((block) => (
          <span className="word" key={block[0].pos} data-pos={block[0].pos}>
            {block.map(({ text, pos }) => {
              const cur = pos === index
              const error = pos < index && text !== s.typed[pos]
              return (
                <span
                  key={pos}
                  ref={cur ? cursor : undefined}
                  data-phrase-end={s.phraseEnd(pos) || undefined}
                  className={
                    cur
                      ? rejected
                        ? 'current wrong'
                        : 'current'
                      : error
                        ? 'wrong'
                        : pos < index
                          ? 'correct'
                          : ''
                  }
                >
                  {error && text === ' ' ? '␣' : text}
                </span>
              )
            })}
          </span>
        ))}
      </div>
    </div>
  )
})

export function Mistakes({ item }: { item: Result }) {
  const errors = mistakes(item)
  if (!errors.length) return <p className="muted center">全程没有错字</p>
  return (
    <div className="missed">
      <span>容易打错</span>
      {errors.slice(0, 9).map(([key, n]) => (
        <span className="miss" key={key}>
          <b>{key === ' ' ? '空格' : key}</b> × {n}
        </span>
      ))}
    </div>
  )
}
export function Summary({
  item,
  retry,
  repeat,
  next,
}: {
  item: Result
  retry: () => void
  repeat: () => void
  next: () => void
}) {
  return (
    <Dialog title={item.completedSong ? '一曲完成' : '练习完成'} close={retry} focusTitle>
      <div className="result-head">
        <strong>{item.pace}</strong> {item.unit}
        {item.peakTempo && (
          <div className="result-tempo">
            <Music2 />
            最高曲速 <b>{item.peakTempo.toFixed(2)}×</b>
          </div>
        )}
      </div>
      <div className="result-lines">
        <div>
          <b>{item.accuracy}%</b>
          <span>准确率</span>
        </div>
        <div>
          <b>{item.correct}</b>
          <span>正确字符</span>
        </div>
        <div>
          <b>{durationLabel(item.seconds)} s</b>
          <span>用时</span>
        </div>
        <div>
          <b>{item.bestStreak}</b>
          <span>最长连对</span>
        </div>
      </div>
      <Mistakes item={item} />
      <div className="action-row">
        {item.hits < item.attempts && (
          <button className="button ghost" onClick={repeat}>
            练习错字
          </button>
        )}
        <button className="button secondary" onClick={retry}>
          再来一次
        </button>
        <button className="button primary" onClick={next}>
          {item.rehearsing ? '返回原练习' : '下一组'}
          <ArrowRight />
        </button>
      </div>
    </Dialog>
  )
}

type PracticeProps = {
  song: {
    progress: number
    active: boolean
    name: string
    follow: () => void
    rate: number
    ceiling: number
  }
  panelOpen: boolean
  mobileKey: (text: string) => void
  lesson: LessonState
  field: RefObject<HTMLTextAreaElement | null>
  prefs: Prefs
  d: Design
  change: (d: Partial<Design>) => void
  pick: (b: BoardId) => void
  preview: (s: Switch) => void
  controls: ViewControls
  customize: () => void
  setModal: (x: boolean) => void
}
export function Practice({
  song,
  panelOpen,
  mobileKey,
  lesson: l,
  field,
  prefs,
  d,
  change,
  pick,
  preview,
  controls,
  customize,
  setModal,
}: PracticeProps) {
  const { s, stats } = l
  const resumeButton = useRef<HTMLButtonElement>(null)
  const [custom, setCustom] = useState(false)
  const [source, setSource] = useState(s.config.custom)
  const [composing, compose] = useState('')
  const composingRef = useRef(false)
  const lastComposition = useRef({ value: '', time: -500 })
  // Some mobile keyboards send only beforeinput for backspace. A zero-width
  // prefix at the end of each edit lets the native text control delete again.
  const prefix = '\u200b'
  const onDelete = useRef(l.erase)
  onDelete.current = l.erase
  useEffect(() => {
    const el = field.current!
    el.value = prefix
    delete el.dataset.composing
    composingRef.current = false
    lastComposition.current = { value: '', time: -500 }
    compose('')
    const before = (e: InputEvent) => {
      if (e.isComposing || composingRef.current) return
      if (e.inputType === 'deleteContentBackward' && e.cancelable) {
        e.preventDefault()
        onDelete.current()
      }
    }
    el.addEventListener('beforeinput', before)
    return () => el.removeEventListener('beforeinput', before)
  }, [s, field, panelOpen, custom])
  const valid = useMemo(() => cleanText(source), [source])
  const library = readingsFor(s.config.lesson)
  const current = library[s.article]
  function focus() {
    field.current?.focus({ preventScroll: true })
  }
  function close() {
    setCustom(false)
    setModal(false)
  }
  function edit() {
    l.pause()
    setSource(l.savedText)
    setCustom(true)
    setModal(true)
  }
  const limit = s.config.duration
  const oneSong = limit === 'song'
  const seconds =
    !oneSong && limit ? Math.max(0, Math.ceil(limit - stats.seconds)) : Math.floor(stats.seconds)
  const startSong = () => {
    if (!song.active) song.follow()
    l.reset({ duration: 'song' })
  }
  // A modal returns focus to the toolbar. Restore the text field for
  // the next IME composition or the resume button if practice paused.
  useLayoutEffect(() => {
    if (panelOpen || custom || l.done || document.querySelector('.pop-button[aria-expanded="true"]')) return
    if (s.state === 'paused') {
      resumeButton.current?.focus({ preventScroll: true })
    } else if (matchMedia('(pointer:fine)').matches) focus()
  }, [s, s.state, custom, l.done, panelOpen])
  return (
    <>
      <section className="practice-panel" aria-label="打字练习">
        <div className="practice-top">
          <div className="metrics">
            <Pop
              title="练习时长"
              onOpen={l.pause}
              label={
                <>
                  {oneSong ? <Music2 /> : <Timer />}
                  <strong>{oneSong ? Math.floor(song.progress * 100) : seconds}</strong>
                  <small>{oneSong ? '%' : 's'}</small>
                </>
              }
            >
              {(close) =>
                ([15, 30, 60, 120, 0, 'song'] as const).map((duration) => (
                  <MenuOption
                    active={s.config.duration === duration}
                    key={duration}
                    onClick={() => {
                      if (duration === 'song') startSong()
                      else l.reset({ duration })
                      close()
                    }}
                  >
                    {duration === 'song' ? '一曲练习' : duration ? duration + ' 秒' : '整篇练习'}
                  </MenuOption>
                ))
              }
            </Pop>
            <i />
            <div className="metric" title="输入速度">
              <Gauge />
              <strong>{stats.pace}</strong>
              <small>{stats.unit}</small>
            </div>
            <i />
            <div className="metric" title="准确率">
              <Crosshair />
              <strong>{stats.accuracy}</strong>
              <small>%</small>
            </div>
          </div>
          <div className="lesson-controls">
            {current && (
              <Pop
                title="选择篇目"
                right
                onOpen={l.pause}
                triggerClass="reading-button"
                menuClass="reading-list"
                label={
                  <>
                    <BookOpen />
                    <span>{current.title}</span>
                  </>
                }
              >
                {(close) =>
                  library.map((item, article) => (
                    <MenuOption
                      key={item.title}
                      active={article === s.article}
                      onClick={() => {
                        close()
                        if (s.article !== article) l.reset({ article })
                        else if (s.state === 'ready') focus()
                      }}
                    >
                      <span>{item.title}</span>
                      <small>{item.count}</small>
                    </MenuOption>
                  ))
                }
              </Pop>
            )}
            <Pop
              title="练习内容"
              right
              onOpen={l.pause}
              label={
                <>
                  <Languages />
                  {s.config.rehearsing ? '错字练习' : lessons[s.config.lesson]}
                </>
              }
            >
              {(close) =>
                Object.entries(lessons).map(([k, v]) => (
                  <MenuOption
                    key={k}
                    active={k === s.config.lesson}
                    onClick={() => {
                      close()
                      if (k === 'custom') edit()
                      else l.reset({ lesson: k as keyof typeof lessons, duration: s.config.duration })
                    }}
                  >
                    {v}
                  </MenuOption>
                ))
              }
            </Pop>
            <i />
            <IconButton
              title={
                s.config.rehearsing ? '返回原练习' : s.config.lesson === 'custom' ? '编辑文本' : '换一组'
              }
              onClick={() =>
                s.config.rehearsing
                  ? l.nextSet()
                  : s.config.lesson === 'custom'
                    ? edit()
                    : l.reset({}, true)
              }
            >
              {s.config.lesson === 'custom' && !s.config.rehearsing ? <PencilLine /> : <Shuffle />}
            </IconButton>
            <IconButton title="重新开始" onClick={() => l.reset()}>
              <RotateCcw />
            </IconButton>
            {s.state === 'running' && (
              <IconButton title="暂停练习" onClick={l.pause}>
                <Pause />
              </IconButton>
            )}
          </div>
        </div>
        <div className="prompt">
          <textarea
            aria-label="练习输入框"
            lang={s.unit === '字/分' ? 'zh-CN' : 'en'}
            inputMode="text"
            spellCheck="false"
            ref={field}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            onPaste={(e) => e.preventDefault()}
            onDrop={(e) => e.preventDefault()}
            onCompositionStart={(e) => {
              e.currentTarget.dataset.composing = 'true'
              composingRef.current = true
            }}
            onCompositionUpdate={(e) => compose(e.data)}
            onCompositionEnd={(e) => {
              delete e.currentTarget.dataset.composing
              const active =
                composingRef.current && !panelOpen && !custom && !l.done && s.state !== 'paused'
              composingRef.current = false
              const value = (e.data || '').replaceAll(prefix, '')
              lastComposition.current = { value, time: performance.now() }
              if (active && value) {
                if (!/^[\p{Script=Han}]+$/u.test(value)) mobileKey(value)
                l.commit(value)
              }
              e.currentTarget.value = prefix
              compose('')
            }}
            onInput={(e) => {
              if (composingRef.current || (e.nativeEvent as InputEvent).isComposing) return
              const el = e.currentTarget
              const event = e.nativeEvent as InputEvent
              const value = el.value.replaceAll(prefix, '')
              const previous = lastComposition.current
              const repeated =
                (/composition/i.test(event.inputType) || event.inputType === 'insertText') &&
                value === previous.value &&
                performance.now() - previous.time < 100
              if (repeated) previous.time = -500
              if (!panelOpen && !custom && !l.done && !repeated && value) {
                mobileKey(value)
                l.commit(value.replace(/\n/g, ' '))
              } else if (event.inputType === 'deleteContentBackward') l.erase()
              el.value = prefix
            }}
          />
          <TextTrack
            key={s.text.slice(0, 30).join('')}
            s={s}
            index={s.typed.length}
            rejected={s.rejected}
            field={field}
            fontsize={prefs.fontSize}
          />
          {composing && <span className="ime">{composing}</span>}
          {s.state === 'paused' && (
            <div className="paused">
              <button
                ref={resumeButton}
                className="button primary"
                onClick={() => {
                  l.resume()
                  focus()
                }}
              >
                <Play />
                继续练习
              </button>
              <button className="button secondary" onClick={l.finish}>
                <Square />
                结束并结算
              </button>
            </div>
          )}
        </div>
        {oneSong && (
          <div
            className="song-progress"
            role="progressbar"
            aria-label="歌曲进度"
            aria-valuenow={Math.floor(song.progress * 100)}
          >
            <i style={{ transform: 'scaleX(' + song.progress + ')' }} />
          </div>
        )}
        <div className="track-info">
          {oneSong ? (
            song.active ? (
              <button className="song-info" onClick={focus} title={song.name}>
                <Music2 />
                <span>{song.name}</span>
                {s.state === 'ready'
                  ? '打字开始，曲终结算'
                  : seconds + ' 秒 · ' + stats.correct + ' 个正确字符'}
              </button>
            ) : (
              <button className="song-start" onClick={song.follow}>
                <Music2 />
                点击开启跟弹，继续这一曲
              </button>
            )
          ) : s.state === 'ready' ? (
            <button onClick={focus}>
              <Keyboard />{' '}
              {s.config.lesson === 'zhPhrases'
                ? '只打汉字，词组间不用按空格'
                : s.unit === '字/分'
                  ? '切换到中文输入法，输入首字开始'
                  : '直接打字开始练习'}
            </button>
          ) : (
            <span>
              {s.config.duration ? stats.correct + ' 个正确字符' : s.typed.length + ' / ' + s.text.length}
            </span>
          )}
          {s.state === 'running' && song.rate > 0 && <TempoMeter rate={song.rate} ceiling={song.ceiling} />}
          {s.state === 'running' && (
            <button onClick={l.finish}>
              <Square />
              结束练习
            </button>
          )}
          {s.config.duration === 0 && s.state === 'ready' && <span>{s.text.length} 字符</span>}
          {s.state === 'ready' && !s.config.rehearsing && !oneSong && !!limit && song.active && (
            <button className="song-start" onClick={startSong}>
              <Music2 />
              一曲练习
            </button>
          )}
        </div>
      </section>
      <div className="practice-dock">
        <Pop
          up
          label={
            <>
              <Keyboard />
              {boards.find((b) => b.id === d.board)?.name}
            </>
          }
          title="切换键盘"
        >
          {(close) =>
            boards.map((b) => (
              <MenuOption
                key={b.id}
                active={d.board === b.id}
                onClick={() => {
                  pick(b.id)
                  close()
                }}
              >
                {b.name}
              </MenuOption>
            ))
          }
        </Pop>
        <i />
        <Pop
          up
          label={
            <>
              <MiniColors d={d} />
              {getTheme(d).name}
            </>
          }
          title="键帽配色"
        >
          {(close) =>
            themes.map((t) => (
              <MenuOption
                key={t.id}
                active={d.theme === t.id}
                onClick={() => {
                  change(setTheme(t))
                  close()
                }}
              >
                <MiniColors d={{ ...d, ...setTheme(t) }} />
                {t.name}
              </MenuOption>
            ))
          }
        </Pop>
        <i />
        <Pop
          up
          title="切换轴音"
          label={
            <>
              <Volume2 />
              {getSwitch(d).name}
            </>
          }
        >
          {(close) =>
            switches.map((sw) => (
              <MenuOption
                key={sw.id}
                active={sw.id === d.switchId}
                onClick={() => {
                  change({ switchId: sw.id })
                  preview(sw)
                  close()
                }}
              >
                {sw.name}
              </MenuOption>
            ))
          }
        </Pop>
        {!controls.fallback && (
          <>
            <i />
            <ViewMenu view={controls.view} setView={controls.setView} up />
          </>
        )}
        <button className="dock-custom" title="前往装扮工坊" onClick={customize}>
          <Paintbrush />
          <span>装扮</span>
        </button>
      </div>
      {custom && (
        <Dialog title="自定义练习" close={close}>
          <textarea
            className="custom-edit"
            autoFocus
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="粘贴喜欢的段落，支持中英文和标点。"
          />
          <div className="custom-count">
            合并连续空白，保留前 {customLimit.toLocaleString('en-US')} 个字符 · {Array.from(valid).length} /{' '}
            {customLimit.toLocaleString('en-US')}
          </div>
          <div className="action-row">
            <button className="button secondary" onClick={close}>
              取消
            </button>
            <button
              className="button primary"
              disabled={!valid}
              onClick={() => {
                l.reset({ lesson: 'custom', custom: valid, duration: oneSong ? 'song' : 0 })
                close()
              }}
            >
              <Check />
              使用这段文字
            </button>
          </div>
        </Dialog>
      )}
      {l.done && (
        <Summary item={l.done} retry={() => l.reset()} next={l.nextSet} repeat={() => l.repeat(l.done!)} />
      )}
    </>
  )
}
export function MiniColors({ d }: { d: Design }) {
  return (
    <span className="mini-colors" aria-hidden>
      {(['mod', 'base', 'accent'] as const).map((k) => (
        <span key={k} style={{ background: groupColor(d, k) }} />
      ))}
    </span>
  )
}
