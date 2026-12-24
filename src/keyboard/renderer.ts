import * as T from 'three'
import { buildBoard, type BoardModel } from './model.ts'
import { colorOf, groupColor, getSwitch, type Design, type View } from './design.ts'
import { pigment } from './material.ts'
import { printKey } from './printing.ts'

type State = { down: boolean; time: number; amount: number; wrong: boolean }
const rad = Math.PI / 180
const ease = (n: number) => 1 - Math.pow(1 - n, 3)

export function createRenderer(canvas: HTMLCanvasElement, design: Design, bare: boolean, view: View) {
  const scene = new T.Scene()
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
    premultipliedAlpha: true,
  })
  if (!context) throw new Error('WebGL2 unavailable')
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  const camera = new T.PerspectiveCamera(29, 1, 1, 120)
  const raycaster = new T.Raycaster()
  raycaster.layers.enableAll()
  camera.layers.enable(1)
  const bufferSize = new T.Vector2()
  let plate: T.WebGLRenderTarget | undefined
  const barrier = new T.Box3()
  const inverse = new T.Matrix4()
  const localRay = new T.Ray()
  const point = new T.Vector3()
  let model: BoardModel
  let pendingDispose: BoardModel | undefined
  let width = 0,
    height = 0,
    raf = 0,
    disposed = false
  let hint: string | undefined
  let hover: string | undefined
  const states = new Map<string, State>()
  let volume = 0.6,
    muted = false
  let pitch = view.pitch,
    yaw = view.yaw,
    zoom = view.zoom,
    panX = view.panX ?? 0,
    panY = view.panY ?? 0
  let time = 0
  let speed = 0
  let image: HTMLImageElement | undefined
  let swing = -1e6
  let animation: { start: number; from: View; to: View } | null = null
  let spinning = false
  let spinTime = 0
  let entrance: { start: number; dir: number } | null = null
  let lastRain = 0
  let reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  function frameBoard(entry = 0) {
    if (!width || !height) return
    const dist = 46
    const { obj, width: w, depth: h, thickness, low } = model
    camera.aspect = width / height
    camera.position.set(0, dist * Math.cos(pitch * rad), dist * Math.sin(pitch * rad))
    camera.up.set(0, Math.sin(pitch * rad), -Math.cos(pitch * rad))
    camera.lookAt(0, 0, 0)
    camera.zoom = 1
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    obj.rotation.x = 0.27 * entry * entry
    obj.rotation.y = yaw * rad + (entrance?.dir || 0) * 0.53 * entry * entry
    obj.updateMatrixWorld(true)
    const box = new T.Box2()
    const vec = new T.Vector3()
    const project = (x: number, y: number, z: number) => {
      vec.set(x, y, z).applyMatrix4(obj.matrixWorld).project(camera)
      box.expandByPoint(new T.Vector2(vec.x, vec.y))
    }
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        project((w / 2) * side, -thickness - 0.095, (h / 2) * end)
        project((w / 2) * side, 0, (h / 2) * end)
        project((w / 2 - 0.23) * side, (low ? 0.32 : 0.63) + 0.74 * entry, (h / 2 - 0.23) * end)
      }
    if (design.board === 'jet') {
      project(-w / 2 - 1.99, -0.15, -h / 2 + 1.25)
      project(-w / 2 - 1.81, -0.15, -h / 2 + 1.71)
    }
    if (model.charm) {
      project(w / 2 + 1.94, -0.22, -h * 0.26 + 2.7)
      project(w / 2 + 1.94, 0.22, -h * 0.26)
      project(-w / 2 - 1.94, 0, h * 0.26 - 2.7)
      project(-w / 2 - 1.94, 0, h * 0.26)
    }
    const size = box.getSize(new T.Vector2())
    const center = box.getCenter(new T.Vector2())
    // Bound the automatic framing: when viewing a short end there is
    // no sudden jump towards the plate as the silhouette narrows.
    const maxScale = (2.22 * dist * Math.tan((camera.fov * rad) / 2) * camera.aspect) / w
    const scale = Math.min(1.98 / size.x, 1.94 / size.y, maxScale)
    camera.zoom = scale * zoom * (1 - 0.055 * entry)
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[8] = center.x * camera.zoom - 2 * panX
    camera.projectionMatrix.elements[9] = center.y * camera.zoom + 2 * panY
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
  // Capture the plate without keycaps first. Sampling this pass from the
  // lens shader keeps the real underlying stems in place at any orbit angle.
  function render() {
    if (model.glass) {
      renderer.getDrawingBufferSize(bufferSize)
      if (!plate) plate = new T.WebGLRenderTarget(bufferSize.x, bufferSize.y)
      plate.setSize(bufferSize.x, bufferSize.y)
      camera.layers.disable(1)
      renderer.setRenderTarget(plate)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      camera.layers.enable(1)
      for (const { mesh } of model.caps) {
        mesh.material.uniforms.viewport.value.copy(bufferSize)
        mesh.material.uniforms.plate.value = plate.texture
      }
    }
    renderer.render(scene, camera)
    // Keep shared GPU programs alive until the replacement has been drawn.
    pendingDispose?.dispose()
    pendingDispose = undefined
  }
  function invalidate() {
    if (!raf && !disposed) raf = requestAnimationFrame(draw)
  }
  function draw(t: number) {
    raf = 0
    if (disposed || !width || !height) return
    if (spinning) {
      if (spinTime) yaw += Math.min(52, t - spinTime) * 0.03
      spinTime = t
      frameBoard()
      invalidate()
    }
    let rise = 0
    if (entrance) {
      const progress = Math.min(1, Math.max(0, (t - entrance.start) / 650))
      rise = 1 - progress
      frameBoard(rise)
      if (progress >= 1) entrance = null
      else invalidate()
    }
    if (animation) {
      const part = Math.min(1, Math.max(0, (t - animation.start) / 350))
      const { from, to } = animation
      pitch = from.pitch + (to.pitch - from.pitch) * ease(part)
      yaw = from.yaw + (to.yaw - from.yaw) * ease(part)
      zoom = from.zoom + (to.zoom - from.zoom) * ease(part)
      panX = (from.panX ?? 0) + ((to.panX ?? 0) - (from.panX ?? 0)) * ease(part)
      panY = (from.panY ?? 0) + ((to.panY ?? 0) - (from.panY ?? 0)) * ease(part)
      if (part >= 1) animation = null
      else invalidate()
      frameBoard()
    }
    if (model.charm && t - swing < 2100 && !reduced) {
      const sec = Math.max(0, (t - swing) / 1000)
      model.charm.rotation.y = 0.13 * Math.sin(sec * 11) * Math.exp(-sec * 2.3)
      invalidate()
    }
    const rainbow = design.light === 'rainbow'
    if (rainbow && !reduced && !document.hidden) invalidate()
    if (rainbow && !entrance && !spinning && !animation && t - lastRain < 32 && !states.size && !hover)
      return
    lastRain = t
    const moved = Math.max(1, Math.min(50, t - time))
    time = t
    for (const [code, state] of states) {
      const held = state.down || t - state.time < 76
      state.amount = held ? Math.min(1, state.amount + moved / 37) : Math.max(0, state.amount - moved / 106)
      if (!state.down && state.amount === 0) states.delete(code)
      else if (!state.down || state.amount < 1) invalidate()
    }
    const stroke = getSwitch(design).travel * (model.low ? 0.54 : model.bare ? 0.84 : 1)
    for (const { key, mesh, glow, movers } of model.caps) {
      const state = states.get(key.code)
      const p = state ? ease(state.amount) : 0
      const across = entrance?.dir === -1 ? 1 - key.x / model.width : key.x / model.width
      const cascade = entrance ? Math.min(1, Math.max(0, (rise - 0.4 * (1 - across)) * 1.53)) : 0
      mesh.position.y = -p * stroke + (bare ? 0 : cascade * cascade * 0.8)
      for (const part of movers) part.position.y = -p * stroke
      const uniforms = mesh.material.uniforms
      const active = hint === key.code,
        over = hover === key.code
      if (!bare) {
        uniforms.emphasis.value = active ? 0.94 : over ? 0.65 : 0
        uniforms.tint.value =
          p > 0 ? pigment(state?.wrong ? '#ff454d' : '#ff80b2') : pigment(active ? '#ed498a' : '#e595b1')
        uniforms.lit.value = p * 0.8
        if (entrance && !state) {
          const sweep = 1 - Math.min(1, Math.abs(across - (1.85 * (1 - rise) - 0.68)) * 6)
          uniforms.tint.value.set(1, 0.97, 0.98)
          uniforms.lit.value = sweep * sweep * 0.41
        }
      }
      if (glow) {
        if (rainbow)
          glow.material.color.setHSL(
            ((reduced ? 0 : t * 0.00012) + key.x / 18 + key.y / 26) % 1,
            0.93,
            0.55,
          )
        glow.material.opacity = design.light === 'reactive' ? p * 0.79 : 0.21
        if (!entrance && !bare && p === 0 && !over && !active) {
          const c = glow.material.color.clone().convertLinearToSRGB()
          uniforms.tint.value.set(c.r, c.g, c.b)
          uniforms.lit.value = glow.material.opacity * 0.22
        }
      }
    }
    render()
  }
  function repaint(next: Design, expose: boolean) {
    if (!model || expose !== bare || design === next) return false
    if (
      design.board !== next.board ||
      design.theme !== next.theme ||
      design.profile !== next.profile ||
      design.finish !== next.finish ||
      design.charm !== next.charm ||
      design.screen !== next.screen ||
      groupColor(design, 'shell') !== groupColor(next, 'shell') ||
      (design.board === 'jet' && groupColor(design, 'accent') !== groupColor(next, 'accent')) ||
      ((bare || model.glass) && design.switchId !== next.switchId) ||
      (design.light === 'off') !== (next.light === 'off')
    )
      return false
    for (const { key, mesh, glow } of model.caps) {
      if (glow) glow.material.color.set(next.lightColor)
      if (bare) continue
      const color = colorOf(next, key)
      if (color === colorOf(design, key) && next.legend === design.legend && next.art === design.art)
        continue
      const u = mesh.material.uniforms
      u.base.value.copy(pigment(color))
      const tex = u.label.value as T.CanvasTexture<HTMLCanvasElement>
      const { width: w, height: h } = tex.image
      const ctx = tex.image.getContext('2d')!
      ctx.clearRect(0, 0, w, h)
      printKey(ctx, key, next, w, h)
      tex.needsUpdate = true
    }
    design = next
    invalidate()
    return true
  }
  function update(next: Design, expose: boolean, dir = 0) {
    if (repaint(next, expose)) return
    entrance = dir && !reduced ? { start: performance.now() + 20, dir } : null
    design = next
    bare = expose
    if (model) {
      scene.remove(model.obj)
      pendingDispose?.dispose()
      pendingDispose = model
    }
    model = buildBoard(next, bare)
    hover = undefined
    if (!model.glass && plate) {
      plate.dispose()
      plate = undefined
    }
    const hw = model.width / 2 - 0.075,
      hd = model.depth / 2 - 0.075
    barrier.min.set(-hw, -model.thickness, -hd)
    barrier.max.set(hw, 0, hd)
    model.knobVolume(volume, muted)
    model.display?.draw({ speed, image })
    scene.add(model.obj)
    frameBoard()
    invalidate()
  }
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (width > 0 && height > 0) {
      renderer.setPixelRatio(Math.min(2.35, Math.max(1.8, window.devicePixelRatio)))
      renderer.setSize(width, height, false)
      frameBoard()
      invalidate()
    }
  }
  update(design, bare)
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  const fontsReady = () => {
    if (!disposed) update(design, bare)
  }
  document.fonts.ready.then(fontsReady)
  function hit(x: number, y: number) {
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    raycaster.setFromCamera(
      new T.Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2),
      camera,
    )
    const hit = raycaster.intersectObjects(model.hitTargets, false)[0]
    if (!hit) return
    inverse.copy(model.obj.matrixWorld).invert()
    localRay.copy(raycaster.ray).applyMatrix4(inverse)
    if (
      localRay.intersectBox(barrier, point) &&
      point.applyMatrix4(model.obj.matrixWorld).distanceTo(camera.position) < hit.distance
    )
      return
    const data = hit.object.userData
    return (hit.instanceId === undefined ? data.code : data.instanceCodes[hit.instanceId]) as
      string | undefined
  }
  return {
    update,
    hit,
    locate(code: string) {
      const cell = model.caps.find((c) => c.key.code === code)
      if (!cell || Math.cos(pitch * rad) < 0.04) return
      const p = cell.mesh.position.clone()
      p.y += model.low ? 0.32 : 0.55
      p.applyMatrix4(model.obj.matrixWorld).project(camera)
      if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return
      return { x: (1 + p.x) * width * 0.5, y: (1 - p.y) * height * 0.5 }
    },
    view(): View {
      return { pitch, yaw, zoom, panX, panY }
    },
    spin(on: boolean) {
      spinning = on
      if (on) {
        animation = null
        spinTime = 0
      }
      invalidate()
    },
    display(value: number, pic?: HTMLImageElement) {
      speed = value
      image = pic
      model.display?.draw({ speed, image })
      invalidate()
    },
    onHover(code?: string) {
      if (hover !== code) {
        hover = code
        invalidate()
      }
    },
    hint(code?: string) {
      hint = code
      invalidate()
    },
    volume(value: number, mute: boolean) {
      volume = value
      muted = mute
      model.knobVolume(value, mute)
      invalidate()
    },
    position(next: View, animate: boolean) {
      reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      spinning = false
      if (entrance) {
        model.obj.rotation.x = 0
        model.obj.scale.setScalar(1)
        entrance = null
      }
      const closest = (target: number, current: number) =>
        target + 360 * Math.round((current - target) / 360)
      if (animate) next = { ...next, pitch: closest(next.pitch, pitch), yaw: closest(next.yaw, yaw) }
      if (animate && !reduced)
        animation = { from: { pitch, yaw, zoom, panX, panY }, to: next, start: performance.now() }
      else {
        animation = null
        pitch = next.pitch
        yaw = next.yaw
        zoom = next.zoom
        panX = next.panX ?? 0
        panY = next.panY ?? 0
        frameBoard()
      }
      invalidate()
    },
    press(code: string, wrong = false) {
      if (performance.now() - swing > 420) swing = performance.now()
      const prior = states.get(code)
      states.set(code, { time: performance.now(), down: true, amount: prior?.amount ?? 0, wrong })
      invalidate()
    },
    release(code?: string) {
      for (const [held, s] of states) if (!code || held === code) s.down = false
      invalidate()
    },
    capture(hiRes = true) {
      const ratio = renderer.getPixelRatio()
      if (hiRes) renderer.setPixelRatio(Math.min(4, Math.max(2.4, 2750 / width)))
      render()
      const copy = document.createElement('canvas')
      copy.width = canvas.width
      copy.height = canvas.height
      copy.getContext('2d')!.drawImage(canvas, 0, 0)
      if (hiRes) renderer.setPixelRatio(ratio)
      invalidate()
      return copy
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      observer.disconnect()
      model.dispose()
      pendingDispose?.dispose()
      plate?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
