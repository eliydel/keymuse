import { layouts } from './layouts.ts'
import { colorOf, groupColor, mix, getSwitch, type Design, type View } from './design.ts'
import { printKey } from './printing.ts'
import { drawDisplay } from './accessories.ts'
import type { createRenderer } from './renderer.ts'

/** Software canvas fallback for clients that disable hardware acceleration. */
export function createFallback(
  canvas: HTMLCanvasElement,
  d: Design,
  bare: boolean,
  view: View,
): ReturnType<typeof createRenderer> {
  const ctx = canvas.getContext('2d')!
  const display = document.createElement('canvas')
  display.width = 450
  display.height = 280
  const pressed = new Map<string, number>()
  let hovered: string | undefined, expected: string | undefined
  let speed = 0,
    picture: HTMLImageElement | undefined
  let muted = false
  let layout = layouts[d.board]
  let transform = new DOMMatrix()
  let raf = 0
  function rect(x: number, y: number, w: number, h: number, r: number, c: string) {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fill()
  }
  function draw() {
    raf = 0
    const { w, h, margin: m, corner: r } = layout
    const shell = groupColor(d, 'shell')
    const scale = Math.min(canvas.width / (w + 2 * m), canvas.height / (h + 2 * m + 0.4)) * view.zoom
    ctx.resetTransform()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.translate(canvas.width * (0.5 + (view.panX ?? 0)), canvas.height * (0.5 + (view.panY ?? 0)))
    ctx.scale(scale, scale)
    ctx.translate(-w / 2, -h / 2)
    transform = ctx.getTransform()
    rect(-m, -m + 0.18, w + 2 * m, h + 2 * m, r, mix(shell, '#343349', 0.33))
    rect(-m, -m, w + 2 * m, h + 2 * m, r, shell)
    for (const k of layout.keys) {
      const { w, h, x, y, code } = k
      const down = pressed.has(code)
      const radius = d.board === 'dot' ? 0.5 : d.profile === 'round' ? 0.275 : 0.125
      const offset = down ? 0.045 : d.profile === 'flat' ? 0.12 : 0.21
      let c = colorOf(d, k)
      if (down || hovered === code || expected === code) c = mix(c, '#f766a5', down ? 0.72 : 0.38)
      rect(x + 0.013, y + 0.02, w - 0.026, h - 0.02, radius, mix(c, '#382846', 0.58))
      if (bare) {
        rect(x + w / 2 - 0.24, y + h / 2 - 0.25, 0.48, 0.5, 0.05, getSwitch(d).color)
        rect(x + w / 2 - 0.15, y + h / 2 - 0.05, 0.3, 0.1, 0.01, '#ffffff')
        rect(x + w / 2 - 0.05, y + h / 2 - 0.15, 0.1, 0.3, 0.01, '#ffffff')
        continue
      }
      rect(x + 0.04, y + 0.02 - offset, w - 0.08, h - 0.08, radius, c)
      ctx.save()
      ctx.translate(x + 0.084, y + 0.06 - offset)
      printKey(ctx, k, d, w - 0.168, h - 0.155)
      ctx.restore()
    }
    if (layout.knob) {
      const { x, y } = layout.knob
      rect(x - 0.47, y - 0.55, 0.94, 0.94, 0.47, muted ? '#ef7788' : '#878087')
      rect(x - 0.4, y - 0.515, 0.8, 0.8, 0.4, '#f3f1f2')
    }
    if (d.board === 'luna') {
      drawDisplay(display.getContext('2d')!, d.screen, {
        speed,
        image: picture,
        silver: d.theme === 'pearl',
      })
      ctx.drawImage(display, 15.43, 1.45, 2.84, 1.89)
    }
  }
  const request = () => {
    if (!raf) raf = requestAnimationFrame(draw)
  }
  const observer = new ResizeObserver(() => {
    canvas.width = canvas.clientWidth * 2
    canvas.height = canvas.clientHeight * 2
    request()
  })
  observer.observe(canvas)
  return {
    update(next, b) {
      d = next
      bare = b
      layout = layouts[next.board]
      request()
    },
    hit(x, y) {
      const box = canvas.getBoundingClientRect()
      const q = new DOMPoint((x - box.left) * 2, (y - box.top) * 2).matrixTransform(transform.inverse())
      if (layout.knob && Math.hypot(layout.knob.x - q.x, layout.knob.y - q.y) < 0.5) return 'Dial'
      if (d.board === 'luna' && q.x > 15.4 && q.y > 1.4 && q.y < 3.3) return 'Screen'
      return layout.keys.find(
        (k) => q.x > k.x && q.x < k.x + k.w && q.y > k.y - 0.1 && q.y < k.y + k.h - 0.1,
      )?.code
    },
    display(v, p) {
      speed = v
      picture = p
      request()
    },
    volume(_volume, mute) {
      muted = mute
      request()
    },
    onHover(code) {
      hovered = code
      request()
    },
    hint(code) {
      expected = code
      request()
    },
    locate(code: string) {
      const k = layout.keys.find((k) => k.code === code)
      if (!k) return
      const pt = new DOMPoint(k.x + k.w / 2, k.y + k.h / 2 - 0.17).matrixTransform(transform)
      return { x: pt.x / 2, y: pt.y / 2 }
    },
    position(p) {
      view = p
      request()
    },
    view() {
      return view
    },
    spin() {},
    press(code) {
      pressed.set(code, performance.now())
      request()
    },
    release(code) {
      for (const [key, start] of pressed)
        if (!code || code === key) {
          window.setTimeout(
            () => {
              if (pressed.get(key) === start) {
                pressed.delete(key)
                request()
              }
            },
            Math.max(0, start + 100 - performance.now()),
          )
        }
    },
    capture() {
      const copy = document.createElement('canvas')
      copy.width = canvas.width
      copy.height = canvas.height
      copy.getContext('2d')!.drawImage(canvas, 0, 0)
      return copy
    },
    dispose() {
      observer.disconnect()
      cancelAnimationFrame(raf)
    },
  }
}
