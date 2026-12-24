import {
  useRef,
  useLayoutEffect,
  useEffect,
  useState,
  useImperativeHandle,
  type Ref,
  type PointerEvent,
} from 'react'
import { createRenderer } from './renderer.ts'
import { createFallback } from './fallback.ts'
import { defaultView, galleryView, type Design, type View } from './design.ts'
import { boards } from './layouts.ts'

export type Viewer = {
  move: (pos: View, smooth?: boolean) => void
  spin: (go: boolean) => void
  zoom: (by: number) => void
  press: (code: string, wrong?: boolean) => void
  chime: (code: string, intensity: number) => void
  release: (code?: string) => void
  capture: () => HTMLCanvasElement | undefined
}
type Props = {
  ref: Ref<Viewer>
  design: Design
  bare: boolean
  gallery: boolean
  orientation: View
  spinning: boolean
  muted: boolean
  volume: number
  hint?: string
  speed: number
  pic?: HTMLImageElement
  paintMode: boolean
  onView: (pos: View) => void
  onFocus: () => void
  onClickKey: (code: string) => void
  onSpin: (on: boolean) => void
  onDial: (volume: number) => void
  onFallback: () => void
}
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
const norm = (n: number) => (((n % 360) + 540) % 360) - 180

export function Keyboard(props: Props) {
  const { design, bare, gallery, orientation, spinning, volume, muted, hint, pic, speed } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const viewer = useRef<ReturnType<typeof createRenderer> | null>(null)
  const config = useRef({ design, bare, gallery })
  const latest = useRef(props)
  latest.current = props
  const drag = useRef<{
    x: number
    y: number
    origin: View
    key?: string
    dragged: boolean
    pinch?: number
    pan: boolean
    id: number
  } | null>(null)
  const contacts = useRef(new Map<number, { x: number; y: number }>())
  const [cursor, setCursor] = useState('grab')
  const resetView = gallery ? galleryView : defaultView
  function move(next: View, smooth = true) {
    const zoom = clamp(next.zoom, 0.55, 2.25)
    const limit = Math.max(0, (zoom - 1) / 2)
    const pos = {
      pitch: norm(next.pitch),
      yaw: norm(next.yaw),
      zoom,
      panX: clamp(next.panX ?? 0, -limit, limit),
      panY: clamp(next.panY ?? 0, -limit, limit),
    }
    wasSpinning.current = false
    viewer.current?.position(pos, smooth)
    latest.current.onView(pos)
    if (latest.current.spinning) latest.current.onSpin(false)
  }
  function zoom(by: number, x = 0, y = 0) {
    const cur = viewer.current?.view() ?? orientation
    const next = clamp(cur.zoom + by, 0.55, 2.25)
    const gain = next / cur.zoom
    move(
      {
        ...cur,
        zoom: next,
        panX: (cur.panX ?? 0) * gain + x * (1 - gain),
        panY: (cur.panY ?? 0) * gain + y * (1 - gain),
      },
      false,
    )
  }
  const toneCount = useRef(0)
  function chime(code: string, energy: number) {
    const box = wrap.current
    const at = viewer.current?.locate(code)
    if (!box || !at || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const step = toneCount.current++
    const note = document.createElement('span')
    note.className = 'music-spark' + (step % 3 === 2 ? ' accent' : '')
    note.setAttribute('aria-hidden', 'true')
    note.textContent = step % 3 === 1 ? '♫' : '♪'
    const size = clamp(box.clientWidth * 0.021, 16, 25) + energy * 4
    note.style.left = at.x + 'px'
    note.style.top = at.y + 'px'
    note.style.fontSize = size + 'px'
    const dx = (step % 2 === 0 ? 1 : -1) * (8 + energy * 13)
    const h = Math.min(box.clientHeight * 0.35, size * (2.35 + energy * 1.55))
    const pose = (x: number, y: number, s: number, a: number) =>
      'translate(-50%,-50%) translate(' + x + 'px,' + y + 'px) rotate(' + a + 'deg) scale(' + s + ')'
    const prior = box.querySelectorAll('.music-spark')
    if (prior.length >= 5) prior[0].remove()
    box.append(note)
    const animation = note.animate(
      [
        { transform: pose(0, 0, 0.36, 0), opacity: 0 },
        { transform: pose(-dx * 0.28, -h * 0.54, 1.12, -dx * 0.6), opacity: 1, offset: 0.28 },
        { transform: pose(dx * 0.55, -h * 0.93, 0.97, dx * 0.53), opacity: 0.9, offset: 0.64 },
        { transform: pose(dx, -h, 0.62, dx), opacity: 0 },
      ],
      { easing: 'cubic-bezier(.24,.63,.55,1)', duration: 550 + energy * 110 },
    )
    animation.finished.then(() => note.remove()).catch(() => note.remove())
  }
  useImperativeHandle(props.ref, () => ({
    move,
    zoom,
    chime,
    press: (c, w) => viewer.current?.press(c, w),
    release: (c) => viewer.current?.release(c),
    spin: (b) => viewer.current?.spin(b),
    capture: () => viewer.current?.capture(),
  }))
  useLayoutEffect(() => {
    const el = canvas.current!
    let engine: ReturnType<typeof createRenderer>
    if (
      el.getContext('webgl2', {
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
        premultipliedAlpha: true,
      })
    ) {
      engine = createRenderer(el, design, bare, orientation)
    } else {
      engine = createFallback(el, design, bare, orientation)
      props.onFallback()
    }
    viewer.current = engine
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || e.metaKey) return
      if (engine.hit(e.clientX, e.clientY) === 'Dial') {
        e.preventDefault()
        latest.current.onDial(clamp(latest.current.volume - Math.sign(e.deltaY) * 0.05, 0, 1))
      } else if (latest.current.gallery || e.shiftKey) {
        e.preventDefault()
        const b = el.getBoundingClientRect()
        zoom(
          -Math.sign(e.deltaY) * 0.065,
          (e.clientX - b.left) / b.width - 0.5,
          (e.clientY - b.top) / b.height - 0.5,
        )
      }
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('wheel', wheel)
      engine.dispose()
      viewer.current = null
    }
  }, [])
  useLayoutEffect(() => {
    const old = config.current
    const current = viewer.current!
    const changed = old.design.board !== design.board
    if (old.gallery !== gallery || changed) move(resetView, !changed)
    if (old.design !== design || old.bare !== bare) {
      let dir = 0
      if (changed && gallery && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const diff =
          boards.findIndex((b) => b.id === design.board) -
          boards.findIndex((b) => b.id === old.design.board)
        dir = Math.sign(diff) * (Math.abs(diff) > boards.length / 2 ? -1 : 1)
        const copy = current.capture(false)
        copy.className = 'outgoing-board'
        copy.setAttribute('aria-hidden', 'true')
        wrap.current!.querySelector('.outgoing-board')?.remove()
        wrap.current!.append(copy)
        const outgoing = copy.animate(
          [
            { opacity: 0.94, transform: 'translate3d(0,0,0) scale(1)' },
            {
              opacity: 0,
              transform: 'translate3d(' + -dir * 32 + '%, 6%, 0) scale(.78) rotate(' + -dir * 7 + 'deg)',
              filter: 'blur(8px)',
            },
          ],
          { duration: 365, easing: 'cubic-bezier(.45,0,.5,1)', fill: 'forwards' },
        )
        outgoing.finished.then(() => copy.remove()).catch(() => copy.remove())
        const el = canvas.current!
        el.getAnimations().forEach((a) => a.cancel())
        el.animate(
          [
            {
              opacity: 0,
              transform: 'translate3d(' + dir * 34 + '%, -3%, 0) scale(.86)',
              filter: 'blur(5px)',
            },
            { opacity: 1, transform: 'translate3d(0,0,0) scale(1)', filter: 'blur(0px)' },
          ],
          { duration: 570, delay: 65, fill: 'backwards', easing: 'cubic-bezier(.18,.8,.18,1)' },
        )
      }
      current.update(design, bare, dir)
    }
    config.current = { design, bare, gallery }
  }, [design, bare, gallery])
  useEffect(() => {
    viewer.current?.hint(hint)
  }, [hint])
  useEffect(() => {
    viewer.current?.volume(volume, muted)
  }, [volume, muted])
  const wasSpinning = useRef(false)
  useEffect(() => {
    const current = viewer.current
    current?.spin(spinning)
    if (wasSpinning.current && !spinning && current) {
      const v = current.view()
      latest.current.onView({ ...v, pitch: norm(v.pitch), yaw: norm(v.yaw) })
    }
    wasSpinning.current = spinning
  }, [spinning])
  useEffect(() => {
    const paint = () => viewer.current?.display(speed, pic)
    paint()
    if (design.screen === 'time') {
      const timer = setInterval(paint, 5000)
      return () => clearInterval(timer)
    }
  }, [pic, speed, design.screen])
  function distance() {
    const [a, b] = contacts.current.values()
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
  }
  function midpoint() {
    const [a, b] = contacts.current.values()
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (e.button !== 0 || !viewer.current) return
    props.onFocus()
    viewer.current.spin(false)
    props.onSpin(false)
    e.currentTarget.setPointerCapture(e.pointerId)
    const key = viewer.current.hit(e.clientX, e.clientY)
    const origin = viewer.current.view()
    contacts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pinch = contacts.current.size === 2 ? distance() : undefined
    const pan = e.shiftKey && origin.zoom > 1
    const xy = pinch ? midpoint() : { x: e.clientX, y: e.clientY }
    drag.current = { ...xy, origin, key, dragged: !!pinch, pan, pinch, id: e.pointerId }
    viewer.current.onHover()
    setCursor('grabbing')
  }
  function change(e: PointerEvent<HTMLCanvasElement>) {
    const action = drag.current
    if (!action) {
      if (e.pointerType === 'touch') return
      const hit = viewer.current?.hit(e.clientX, e.clientY)
      viewer.current?.onHover(hit)
      setCursor(hit ? (props.paintMode ? 'crosshair' : 'pointer') : 'grab')
      return
    }
    contacts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (contacts.current.size === 2 && action.pinch) {
      const b = e.currentTarget.getBoundingClientRect()
      const center = midpoint()
      const origin = action.origin
      const next = clamp((origin.zoom * distance()) / action.pinch, 0.55, 2.25)
      const gain = next / origin.zoom
      const panX =
        (origin.panX ?? 0) * gain +
        ((action.x - b.left - b.width / 2) * (1 - gain)) / b.width +
        (center.x - action.x) / b.width
      const panY =
        (origin.panY ?? 0) * gain +
        ((action.y - b.top - b.height / 2) * (1 - gain)) / b.height +
        (center.y - action.y) / b.height
      move({ ...origin, zoom: next, panX, panY }, false)
      return
    }
    if (action.pinch || action.id !== e.pointerId) return
    const dx = e.clientX - action.x,
      dy = e.clientY - action.y
    if (Math.hypot(dx, dy) > 4) action.dragged = true
    if (!action.dragged) return
    if (action.pan) {
      const b = e.currentTarget.getBoundingClientRect()
      move(
        {
          ...action.origin,
          panX: (action.origin.panX ?? 0) + dx / b.width,
          panY: (action.origin.panY ?? 0) + dy / b.height,
        },
        false,
      )
    } else if (action.key === 'Dial') {
      props.onDial(clamp(volume + (dx - dy) * 0.009, 0, 1))
      action.x = e.clientX
      action.y = e.clientY
    } else {
      const gain = e.pointerType === 'touch' ? 0.53 : 0.285
      move(
        {
          ...action.origin,
          yaw: action.origin.yaw + dx * gain,
          pitch: action.origin.pitch - dy * gain * 1.22,
          zoom: action.origin.zoom,
        },
        false,
      )
    }
  }
  function end(e: PointerEvent<HTMLCanvasElement>) {
    const action = drag.current
    contacts.current.delete(e.pointerId)
    if (!action) return
    if (!action.dragged && action.key && e.type === 'pointerup') props.onClickKey(action.key)
    if (contacts.current.size === 0) {
      drag.current = null
      setCursor('grab')
      viewer.current?.onHover()
    }
  }
  const board = boards.find((b) => b.id === design.board)!
  return (
    <div ref={wrap} className="viewer">
      <canvas
        ref={canvas}
        style={{ cursor }}
        aria-label={board.name + ' 3D 键盘，拖动旋转，轻点试按，双击空白复位，放大后按住 Shift 拖动可平移'}
        onPointerDown={start}
        onPointerMove={change}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onPointerLeave={() => viewer.current?.onHover()}
        onDoubleClick={(e) => {
          if (!viewer.current?.hit(e.clientX, e.clientY)) move(resetView)
        }}
      />
    </div>
  )
}
