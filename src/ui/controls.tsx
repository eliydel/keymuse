import { asset } from '../assets.ts'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type ButtonHTMLAttributes,
} from 'react'
import {
  Music2,
  SkipForward,
  Maximize,
  Minimize,
  Settings2,
  Volume2,
  VolumeX,
  X,
  Check,
  ChevronDown,
  Rotate3d,
  RotateCcw,
  Minus,
  Plus,
  Box,
  Pause,
  ScanLine,
} from 'lucide-react'
import { views, type View } from '../keyboard/design.ts'

export type Page = 'gallery' | 'workshop' | 'practice' | 'records'
const pages: Record<Page, string> = {
  gallery: '键盘展厅',
  workshop: '装扮工坊',
  practice: '打字练习',
  records: '练习记录',
}
export const pagesList = Object.keys(pages) as Page[]
export function IconButton({
  title,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { title: string }) {
  return (
    <button type="button" className={'icon-btn ' + className} aria-label={title} title={title} {...props}>
      {children}
    </button>
  )
}
export function Header({
  page,
  open,
  mute,
  toggle,
  settings,
  notify,
  musicOn,
  flowing,
  rate,
  music,
  nextSong,
}: {
  musicOn: boolean
  flowing: boolean
  rate: number
  music: () => void
  nextSong?: () => void
  page: Page
  open: (p: Page) => void
  mute: boolean
  toggle: () => void
  settings: () => void
  notify: (text: string) => void
}) {
  const [full, setFull] = useState(!!document.fullscreenElement)
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])
  async function fullscreen() {
    try {
      if (full) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      notify('当前浏览器不支持全屏')
    }
  }
  return (
    <header className="topbar">
      <button className="brand" onClick={() => open('gallery')} title="KeyMuse 键盘展厅">
        <img src={asset('wing.svg')} alt="" />
        <span>KeyMuse</span>
      </button>
      <nav className="main-nav" aria-label="主导航">
        {pagesList.map((p) => (
          <button key={p} onClick={() => open(p)} aria-current={p === page ? 'page' : undefined}>
            {pages[p]}
          </button>
        ))}
      </nav>
      <div className="utilities">
        <IconButton
          title="按键音乐"
          aria-pressed={musicOn}
          onClick={music}
          className={musicOn ? 'music-enabled' : ''}
        >
          {flowing ? (
            <span
              role="status"
              aria-label="原曲连奏中"
              className="music-levels"
              style={{ '--pulse': 0.49 / rate + 's' } as React.CSSProperties}
            >
              {[0, 1, 2, 3, 4].map((i) => (
                <i key={i} />
              ))}
              {page !== 'practice' && (
                <span className="level-rate" aria-hidden>
                  {rate.toFixed(2)}×
                </span>
              )}
            </span>
          ) : (
            <Music2 />
          )}
        </IconButton>
        {nextSong && (
          <IconButton
            title="下一首"
            className="music-next"
            onMouseDown={(e) => e.preventDefault()}
            onClick={nextSong}
          >
            <SkipForward />
          </IconButton>
        )}
        <IconButton title={mute ? '开启声音' : '静音'} onClick={toggle}>
          {mute ? <VolumeX /> : <Volume2 />}
        </IconButton>
        {document.fullscreenEnabled && (
          <IconButton className="full-btn" title={full ? '退出全屏' : '全屏'} onClick={fullscreen}>
            {full ? <Minimize /> : <Maximize />}
          </IconButton>
        )}
        <IconButton title="设置" onClick={settings}>
          <Settings2 />
        </IconButton>
      </div>
    </header>
  )
}

export function Dialog({
  title,
  children,
  close,
  wide = false,
  focusTitle = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
  focusTitle?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    // A result can appear mid-word. Do not let a trailing Space or Enter
    // activate the close button before the typist sees the score.
    if (focusTitle) heading.current?.focus({ preventScroll: true })
    return () => el.close()
  }, [focusTitle])
  return (
    <dialog
      className={'dialog' + (wide ? ' dialog-wide' : '')}
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-body">
        <div className="dialog-title">
          <h2 ref={heading} id={id} tabIndex={focusTitle ? -1 : undefined}>
            {title}
          </h2>
          <IconButton title="关闭" onClick={close}>
            <X />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Switcher({
  value,
  onChange,
  label,
}: {
  value: boolean
  onChange: (next: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={value}
      className="switcher"
      onClick={() => onChange(!value)}
    >
      <span />
    </button>
  )
}
type PopProps = {
  label: ReactNode
  title: string
  children: (close: () => void) => ReactNode
  up?: boolean
  right?: boolean
  menuClass?: string
  triggerClass?: string
  showArrow?: boolean
  onOpen?: () => void
}
export function Pop({
  label,
  children,
  title,
  up,
  right,
  menuClass = '',
  triggerClass = '',
  showArrow = true,
  onOpen,
}: PopProps) {
  const [opened, set] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const close = () => set(false)
  useEffect(() => {
    if (!opened) return
    const away = (e: Event) => {
      if (!wrap.current?.contains(e.target as Node)) close()
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
        btn.current?.focus()
      }
    }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('focusin', away)
    document.addEventListener('keydown', esc, true)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('focusin', away)
      document.removeEventListener('keydown', esc, true)
    }
  }, [opened])
  useLayoutEffect(() => {
    if (!opened) return
    const menu = wrap.current!.querySelector<HTMLElement>('.popover')!
    const bounds = menu.getBoundingClientRect()
    const shift = Math.min(0, innerWidth - 12 - bounds.right) + Math.max(0, 12 - bounds.left)
    if (shift) menu.style.marginInlineStart = menu.style.marginInlineEnd = '0px'
    menu.style.translate = shift + 'px 0'
    if (bounds.bottom > innerHeight - 8) menu.classList.add('above')
    if (bounds.top < 8 && up) menu.classList.remove('above')
  }, [opened, up])
  return (
    <div className="pop-wrap" ref={wrap}>
      <button
        className={'pop-button ' + triggerClass}
        ref={btn}
        aria-label={title}
        title={title}
        aria-expanded={opened}
        onClick={() => {
          if (!opened) onOpen?.()
          set(!opened)
        }}
      >
        {label}
        {showArrow && <ChevronDown className="chev" />}
      </button>
      {opened && (
        <div className={'popover ' + (up ? 'above ' : '') + (right ? 'align-right ' : '') + menuClass}>
          {children(close)}
        </div>
      )}
    </div>
  )
}
export function MenuOption({
  onClick,
  active,
  children,
}: {
  onClick: () => void
  active: boolean
  children: ReactNode
}) {
  return (
    <button className="option" aria-pressed={active} onClick={onClick}>
      <span>{children}</span>
      {active && <Check size={16} />}
    </button>
  )
}
export type ViewControls = {
  view: View
  spin: boolean
  fallback: boolean
  setSpin: (v: boolean) => void
  setView: (v: View) => void
  adjust: (by: number) => void
  reset: () => void
}
export function ViewMenu({
  view,
  setView,
  up,
  short = false,
}: {
  view: View
  setView: (v: View) => void
  up?: boolean
  short?: boolean
}) {
  return (
    <Pop
      title="切换视角"
      up={up}
      triggerClass={short ? 'compact-trigger' : ''}
      label={
        <>
          <Box />
          {!short && '3D 视角'}
        </>
      }
      showArrow={!short}
    >
      {(close) =>
        views.map((v) => (
          <MenuOption
            key={v.id}
            active={view.pitch === v.pitch && view.yaw === v.yaw}
            onClick={() => {
              setView({ ...v, zoom: 1 })
              close()
            }}
          >
            {v.name}
          </MenuOption>
        ))
      }
    </Pop>
  )
}
export function OrbitControls(p: ViewControls) {
  const { spin, setSpin, adjust, reset, view } = p
  return (
    <div className="orbit-bar" role="group" aria-label="模型操作">
      {!p.fallback && (
        <>
          <button
            className={'spin-btn' + (spin ? ' spinning' : '')}
            aria-pressed={spin}
            onClick={() => setSpin(!spin)}
            title={spin ? '暂停旋转' : '自动旋转 360°'}
          >
            {spin ? <Pause /> : <Rotate3d />}
            {spin ? '停止旋转' : '自动旋转'}
          </button>
          <i />
          <ViewMenu view={view} setView={p.setView} short up />
          <i />
        </>
      )}
      <IconButton title="缩小" onClick={() => adjust(-0.1)} disabled={view.zoom <= 0.551}>
        <Minus />
      </IconButton>
      <button className="zoom-read" title="恢复默认大小" onClick={() => p.setView({ ...view, zoom: 1 })}>
        {Math.round(view.zoom * 100)}%
      </button>
      <IconButton title="放大" onClick={() => adjust(0.1)} disabled={view.zoom >= 2.249}>
        <Plus />
      </IconButton>
      <i />
      <IconButton title="复位视角" onClick={reset}>
        {p.fallback ? <ScanLine /> : <RotateCcw />}
      </IconButton>
    </div>
  )
}
