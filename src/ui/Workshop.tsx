import { useState, useRef, type ReactNode } from 'react'
import {
  ArrowRight,
  Undo2,
  Redo2,
  Camera,
  BookmarkPlus,
  Bookmark,
  Heart,
  Palette,
  Paintbrush,
  AudioLines,
  Lightbulb,
  Gem,
  Shapes,
  Upload,
  Trash2,
  Check,
  Eye,
  EyeOff,
  Download,
  Keyboard,
} from 'lucide-react'
import {
  themes,
  setTheme,
  initialDesign,
  artworks,
  scenes,
  switches,
  getSwitch,
  groupColor,
  swatches,
  getTheme,
  selectBoard,
  type Design,
  type ColorGroup,
  type Switch,
} from '../keyboard/design.ts'
import { boards, type BoardId } from '../keyboard/layouts.ts'
import { type BoardControls, type Saved, useStore, readPhoto, type Prefs } from '../store.ts'
import {
  OrbitControls,
  type ViewControls,
  Dialog,
  IconButton,
  MenuOption,
  Pop,
  Switcher,
} from './controls.tsx'
import { finishes } from './Gallery.tsx'
import { MiniColors } from './Practice.tsx'

const tabs = [
  ['theme', '键帽套装', Palette],
  ['paint', '自由上色', Paintbrush],
  ['profile', '材质与印花', Shapes],
  ['sound', '轴体与声音', AudioLines],
  ['charm', '挂饰与屏幕', Gem],
  ['lights', '灯效与背景', Lightbulb],
  ['saved', '我的搭配', Bookmark],
] as const
export type StudioTab = (typeof tabs)[number][0]
export type Brush = { zone: ColorGroup | 'single'; color: string; erase: boolean }
const shortTabs = {
  theme: '套装',
  paint: '上色',
  profile: '材质',
  sound: '轴音',
  charm: '挂饰',
  lights: '背景',
  saved: '搭配',
}
const parts = {
  base: '主键',
  mod: '功能键',
  accent: '强调键',
  space: '空格',
  shell: '外壳',
  single: '单键涂色',
}
const modes = { off: '关闭', steady: '常亮', reactive: '按键触发', rainbow: '彩虹流动' }
const screenModes = { orbit: '星球', cat: '像素猫', time: '时钟', speed: '打字速度' }
export function Choices<T extends string>({
  items,
  value,
  select,
  title,
}: {
  items: Record<T, string>
  value: string
  select: (v: T) => void
  title?: string
}) {
  return (
    <div className="choices" role="group" aria-label={title}>
      {(Object.keys(items) as T[]).map((key) => (
        <button key={key} aria-pressed={value === key} onClick={() => select(key)}>
          {items[key]}
        </button>
      ))}
    </div>
  )
}
function ColorSelector({ value, set }: { value: string; set: (color: string) => void }) {
  return (
    <div className="swatch-row">
      {swatches.map((c) => (
        <button
          key={c}
          aria-label={'颜色 ' + c}
          title={c}
          aria-pressed={c === value}
          style={{ backgroundColor: c }}
          onClick={() => set(c)}
        />
      ))}
      <label className="color-picker">
        <input type="color" value={value} aria-label="自选颜色" onChange={(e) => set(e.target.value)} />
        {value.toUpperCase()}
      </label>
    </div>
  )
}
function SwitchArt({ tone }: { tone: string }) {
  return (
    <svg viewBox="0 0 64 62" className="switch-art" fill="none" strokeLinejoin="round" aria-hidden>
      <path d="M21 43V59M43 43V59" stroke="#bba07a" strokeWidth="3" />
      <path d="M5 30V44L32 56L59 44V30" fill="#a6a8b0" />
      <path d="M5 30V44L32 56V42" fill="#c6c7cb" />
      <path d="M5 33L32 45L59 33L54 14L32 5L10 14Z" fill="#f3f3f7" stroke="#b6b6c1" />
      <path d="M10 14L32 23V45L5 33Z" fill="#d8dae4" />
      <path d="M54 14L32 23V45L59 33Z" fill="#b5bbc9" />
      <path d="M18 15L32 9L46 15V22L32 29L18 22Z" fill={tone} />
      <path d="M20 6L30 2L44 8L33 13Z" fill={tone} />
      <path d="M20 8L26 5L44 12V17L38 20L20 13Z" fill={tone} />
      <path d="M22 17V12L39 4L45 7V13L28 20Z" fill={tone} />
      <path
        d="M20 8L26 5L32 7L39 4L45 7L38 10L44 12L38 15L32 13L27 16L22 13L26 11Z"
        fill="#fff"
        opacity=".5"
      />
      <path d="M16 23L25 27V36L16 32Z" fill="#979da9" />
      <path d="M48 23L39 27V36L48 32Z" fill="#828796" />
      <path d="M5 34L32 46L59 34" stroke="#f8f7fc" strokeWidth="2" />
    </svg>
  )
}
type Props = {
  ctrl: BoardControls
  viewProps: ViewControls
  tab: StudioTab
  setTab: (t: StudioTab) => void
  bare: boolean
  setBare: (b: boolean) => void
  brush: Brush
  setBrush: (b: Brush) => void
  prefs: Prefs
  setPrefs: (p: Partial<Prefs>) => void
  pick: (b: BoardId) => void
  preview: (s: Switch, single?: boolean) => void
  notify: (m: string) => void
  practice: () => void
  download: () => void
}
export function Workshop(p: Props) {
  const { design: d, change, history, canUndo, canRedo } = p.ctrl
  const { prefs, setPrefs, tab, setTab, bare, setBare, brush, setBrush, notify } = p
  const [saved, setSaved] = useStore<Saved[]>('favourites', [])
  const [saveDialog, showSave] = useState(false)
  const [title, setTitle] = useState('')
  const [removed, setRemoved] = useState<Saved>()
  const file = useRef<HTMLInputElement>(null)
  const model = boards.find((b) => b.id === d.board)!
  function save() {
    if (!title.trim()) return
    const x = {
      id: String(Date.now()),
      design: d,
      name: title.trim(),
      pic: d.screen === 'photo' ? prefs.artPic : '',
    }
    setSaved((prev) => [x, ...prev])
    setTab('saved')
    showSave(false)
    notify('搭配已保存到此浏览器')
  }
  function modify(c: string) {
    if (brush.zone === 'single') setBrush({ ...brush, color: c, erase: false })
    else change({ colors: { ...d.colors, [brush.zone]: c } }, 'color-' + brush.zone)
  }
  function group(label: string, content: ReactNode) {
    return (
      <div className="setting-group">
        <span>{label}</span>
        {content}
      </div>
    )
  }
  return (
    <>
      <section className="studio-head">
        <Pop
          title="选择键盘"
          triggerClass="studio-model"
          label={
            <>
              <Keyboard />
              {model.name}
            </>
          }
        >
          {(close) =>
            boards.map((b) => (
              <MenuOption
                key={b.id}
                onClick={() => {
                  p.pick(b.id)
                  close()
                }}
                active={d.board === b.id}
              >
                {b.name}
              </MenuOption>
            ))
          }
        </Pop>
        <div className="studio-actions">
          <IconButton title="撤销" disabled={!canUndo} onClick={() => history(true)}>
            <Undo2 />
          </IconButton>
          <IconButton title="重做" disabled={!canRedo} onClick={() => history(false)}>
            <Redo2 />
          </IconButton>
          <i />
          <IconButton title="导出键盘 PNG" onClick={p.download}>
            <Camera />
          </IconButton>
          <button
            className="button secondary"
            title="保存搭配"
            onClick={() => {
              setTitle(getTheme(d).name + ' · ' + model.name)
              showSave(true)
            }}
          >
            <BookmarkPlus />
            <span>保存搭配</span>
          </button>
          <button className="button primary" onClick={p.practice}>
            开始练习
            <ArrowRight />
          </button>
        </div>
      </section>
      <div className="studio-orbit">
        <OrbitControls {...p.viewProps} />
        {tab === 'paint' && brush.zone === 'single' && (
          <small>点按键帽{brush.erase ? '擦除颜色' : '上色'}</small>
        )}
      </div>
      <section className="studio-panel">
        <div className="studio-tabs">
          {tabs.map(([code, name, I]) => (
            <button
              key={code}
              aria-label={name}
              title={name}
              aria-pressed={tab === code}
              onClick={(e) => {
                setTab(code)
                e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' })
              }}
            >
              <I />
              <span>{name}</span>
              <span className="short-tab">{shortTabs[code]}</span>
            </button>
          ))}
        </div>
        <div className={'studio-options tab-' + tab} key={tab}>
          {tab === 'theme' && (
            <div className="theme-grid">
              {themes.map((t) => (
                <button
                  className="theme-option"
                  key={t.id}
                  aria-pressed={d.theme === t.id}
                  onClick={() => change(setTheme(t))}
                >
                  <span className="palette-caps">
                    {[t.mod, t.base, t.accent].map((c, i) => (
                      <span key={i} style={{ backgroundColor: c }} />
                    ))}
                  </span>
                  {t.name}
                  {d.theme === t.id && <Check size={14} />}
                </button>
              ))}
            </div>
          )}
          {tab === 'paint' && (
            <div className="paint-options">
              <Choices
                title="上色区域"
                items={parts}
                value={brush.zone}
                select={(zone) => setBrush({ ...brush, zone, erase: false })}
              />
              <div className="color-line">
                <ColorSelector
                  value={brush.zone === 'single' ? brush.color : groupColor(d, brush.zone)}
                  set={modify}
                />
                {brush.zone === 'single' && (
                  <button
                    className="small-link"
                    aria-pressed={brush.erase}
                    onClick={() => setBrush({ ...brush, erase: !brush.erase })}
                  >
                    {brush.erase ? '退出橡皮擦' : '橡皮擦'}
                  </button>
                )}
                <button className="small-link" onClick={() => change({ paint: {}, colors: {} })}>
                  还原配色
                </button>
              </div>
            </div>
          )}
          {tab === 'profile' && (
            <div className="option-columns">
              {group(
                '键帽材质',
                <Choices items={finishes} value={d.finish} select={(finish) => change({ finish })} />,
              )}
              {group(
                '键帽高度',
                <Choices
                  items={{ classic: '标准', round: '高球帽', flat: '低矮' }}
                  value={d.profile}
                  select={(profile) => change({ profile })}
                />,
              )}
              {group(
                '字标',
                <Choices
                  items={{ center: '居中', corner: '角标', off: '无刻' }}
                  value={d.legend}
                  select={(legend) => change({ legend })}
                />,
              )}
              {group(
                '主题印花',
                <Choices
                  items={Object.fromEntries(artworks) as Record<Design['art'], string>}
                  value={d.art}
                  select={(art) => change({ art })}
                />,
              )}
            </div>
          )}
          {tab === 'sound' && (
            <>
              <div className="switch-grid">
                {switches.map((s) => (
                  <button
                    key={s.id}
                    className="switch-option"
                    title={'试听实录 · ' + s.recording}
                    aria-pressed={d.switchId === s.id}
                    onClick={() => {
                      change({ switchId: s.id })
                      p.preview(s)
                    }}
                  >
                    <SwitchArt tone={s.color} />
                    <span>
                      <b>
                        {s.name} <AudioLines size={15} />
                      </b>
                      <small>{s.feel}</small>
                    </span>
                  </button>
                ))}
              </div>
              <div className="sound-tools">
                <button className="small-link" onClick={() => setBare(!bare)}>
                  {bare ? <EyeOff /> : <Eye />}
                  {bare ? '装回键帽' : '查看轴体'}
                </button>
                <label>
                  音量{' '}
                  <input
                    type="range"
                    min="0"
                    max="100"
                    aria-label="键音音量"
                    value={prefs.muted ? 0 : Math.round(prefs.volume * 100)}
                    onChange={(e) => setPrefs({ volume: +e.target.value / 100, muted: false })}
                    onPointerUp={() => {
                      if (prefs.volume && !prefs.muted) p.preview(getSwitch(d), true)
                    }}
                  />
                  {prefs.muted ? 0 : Math.round(prefs.volume * 100)}%
                </label>
                <small aria-live="polite">实录 · {getSwitch(d).recording}　敲键试音</small>
              </div>
            </>
          )}
          {tab === 'charm' && (
            <div className="option-columns">
              {group(
                '侧边挂饰',
                <Choices
                  items={{ star: '银星', heart: '爱心', moon: '月牙', none: '无挂饰' }}
                  value={d.charm}
                  select={(charm) => change({ charm })}
                />,
              )}
              {d.board === 'luna' ? (
                <>
                  {group(
                    '键盘小屏',
                    <Choices
                      items={screenModes}
                      value={d.screen}
                      select={(screen) => change({ screen })}
                    />,
                  )}
                  {group(
                    '自定义画面',
                    <div className="photo-line">
                      {prefs.artPic && (
                        <button title="使用已上传照片" onClick={() => change({ screen: 'photo' })}>
                          <img src={prefs.artPic} alt="小屏照片" />
                        </button>
                      )}
                      <button className="button secondary" onClick={() => file.current?.click()}>
                        <Upload />
                        选择图片
                      </button>
                      <input
                        hidden
                        ref={file}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
                        onChange={async (e) => {
                          const f = e.target.files?.[0]
                          e.target.value = ''
                          if (!f) return
                          try {
                            const data = await readPhoto(f)
                            setPrefs({ artPic: data })
                            change({ screen: 'photo' })
                          } catch (err) {
                            notify(err instanceof Error ? err.message : '无法读取图片')
                          }
                        }}
                      />
                    </div>,
                  )}
                </>
              ) : (
                group(
                  '小屏',
                  <button className="small-link" onClick={() => p.pick('luna')}>
                    切至星轨 80 使用小屏 <ArrowRight />
                  </button>,
                )
              )}
            </div>
          )}
          {tab === 'lights' && (
            <div className="option-columns">
              {group(
                '键盘灯效',
                <div className="light-line">
                  <Choices items={modes} value={d.light} select={(light) => change({ light })} />
                  <input
                    type="color"
                    title="灯光颜色"
                    aria-label="灯光颜色"
                    value={d.lightColor}
                    onChange={(e) =>
                      change(
                        {
                          lightColor: e.target.value,
                          light: d.light === 'reactive' ? 'reactive' : 'steady',
                        },
                        'light',
                      )
                    }
                  />
                </div>,
              )}
              {group(
                '背景颜色',
                <div className="scene-options">
                  {scenes.map((s) => (
                    <button
                      aria-label={s.name}
                      key={s.id}
                      aria-pressed={d.scene === s.id}
                      title={s.name}
                      style={{ backgroundColor: s.color }}
                      onClick={() => change({ scene: s.id })}
                    />
                  ))}
                </div>,
              )}
              {group(
                '波点背景',
                <Switcher label="细波点背景" value={d.dots} onChange={(dots) => change({ dots })} />,
              )}
            </div>
          )}
          {tab === 'saved' && (
            <>
              {!saved.length && (
                <div className="saved-empty">
                  <Heart />
                  <span>把喜欢的键盘保存成搭配，随时切换。</span>
                  <button
                    className="button secondary"
                    onClick={() => {
                      setTitle(model.name)
                      showSave(true)
                    }}
                  >
                    保存当前搭配
                  </button>
                </div>
              )}
              <div className="saved-list">
                {saved.map((item) => (
                  <div key={item.id}>
                    <button
                      className="saved-choice"
                      onClick={() => {
                        change({ ...initialDesign, ...item.design })
                        if (item.pic) setPrefs({ artPic: item.pic })
                        notify('已应用「' + item.name + '」')
                      }}
                    >
                      <MiniColors d={item.design} />
                      <span>{item.name}</span>
                    </button>
                    <IconButton title="删除搭配" onClick={() => setRemoved(item)}>
                      <Trash2 />
                    </IconButton>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="studio-foot">
          <span>
            {model.reference} · {model.detail}
          </span>
          <button
            onClick={() =>
              change({ ...initialDesign, ...selectBoard(d.board), dots: d.dots, scene: d.scene })
            }
          >
            恢复此款默认装扮
          </button>
        </div>
      </section>
      {saveDialog && (
        <Dialog title="保存搭配" close={() => showSave(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              save()
            }}
          >
            <label className="field-label">
              搭配名称
              <input
                className="field"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                autoFocus
                maxLength={28}
                onFocus={(e) => e.target.select()}
              />
            </label>
            <p className="muted">配色、键帽、轴体、挂饰和背景将保存在当前浏览器。</p>
            <div className="action-row">
              <button type="button" className="button secondary" onClick={() => showSave(false)}>
                取消
              </button>
              <button className="button primary" disabled={!title.trim()}>
                <Download />
                保存
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {removed && (
        <Dialog title="删除这套搭配？" close={() => setRemoved(undefined)}>
          <p>将从当前浏览器移除「{removed.name}」。</p>
          <div className="action-row">
            <button className="button secondary" onClick={() => setRemoved(undefined)}>
              取消
            </button>
            <button
              className="button primary"
              onClick={() => {
                setSaved((items) => items.filter((i) => i.id !== removed.id))
                setRemoved(undefined)
              }}
            >
              确认删除
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
