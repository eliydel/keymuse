import * as T from 'three'
import { layouts, type Layout, type Key } from './layouts.ts'
import { addUnderside } from './underside.ts'
import { addCharm, addDisplay } from './accessories.ts'
import { keycap, slab } from './geometry.ts'
import { mountSwitches } from './switches.ts'
import { colorOf, groupColor, mix, type Design } from './design.ts'
import { makeLegend } from './printing.ts'
import { surface, pigment } from './material.ts'

type Part = T.Mesh<T.BufferGeometry, T.ShaderMaterial>
export type Cap = {
  key: Key
  mesh: Part
  movers: T.Mesh[]
  glow?: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>
}

function decal(c: HTMLCanvasElement, w: number, h: number) {
  const tex = new T.CanvasTexture(c)
  tex.anisotropy = 4
  tex.colorSpace = T.SRGBColorSpace
  const m = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  m.addEventListener('dispose', () => tex.dispose())
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), m)
  mesh.rotation.x = -Math.PI / 2
  return mesh
}
function recess(layout: Layout, color: string) {
  const w = layout.w + 0.34,
    h = layout.h + 0.34
  const c = document.createElement('canvas')
  c.width = Math.round(w * 90)
  c.height = Math.round(h * 90)
  const g = c.getContext('2d')!
  g.scale(90, 90)
  g.translate(0.17, 0.17)
  // Large soft contact shadows beneath the radiused skirt of every cap.
  g.fillStyle = mix(color, '#140e1d', 0.74)
  g.shadowBlur = 9
  g.shadowColor = '#142847bd'
  g.shadowOffsetY = 4
  layout.keys.forEach((k) => {
    g.beginPath()
    g.roundRect(k.x - 0.01, k.y - 0.016, k.w + 0.02, k.h + 0.04, layout.id === 'dot' ? 0.5 : 0.128)
    g.fill()
  })
  return decal(c, w, h)
}
function lightFalloff() {
  const c = document.createElement('canvas')
  c.width = c.height = 96
  const ctx = c.getContext('2d')!
  const grad = ctx.createRadialGradient(48, 48, 14, 48, 48, 48)
  grad.addColorStop(0, 'white')
  grad.addColorStop(0.63, 'rgba(255,255,255,.68)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 96, 96)
  return new T.CanvasTexture(c)
}

export function buildBoard(d: Design, bare = false) {
  const layout = layouts[d.board]
  const { w, h, margin, corner } = layout
  const width = w + 2 * margin,
    depth = h + 2 * margin
  const shell = groupColor(d, 'shell'),
    accent = groupColor(d, 'accent')
  const dark = mix(shell, '#203263', 0.4)
  const obj = new T.Group()
  const caps: Cap[] = []
  const hitTargets: T.Mesh[] = []
  const air = d.board === 'air'
  const low = d.profile === 'flat'
  const dotted = d.board === 'dot'
  const glass = d.finish === 'glass' || (d.theme === 'pearl' && d.finish === 'frost')
  const styled = dotted || d.board === 'luna' || d.board === 'ice'
  const finish = { satin: 0, enamel: 1, frost: 2, glass: 3 }[d.finish]
  const thickness = air ? 0.24 : d.board === 'jet' ? 0.39 : 0.54
  const capCache = new Map<string, ReturnType<typeof keycap>>()
  const part = (g: T.BufferGeometry, m: T.ShaderMaterial, x = 0, z = 0) => {
    const mesh = new T.Mesh(g, m)
    obj.add(mesh)
    mesh.position.set(x, 0, z)
    return mesh
  }
  const tile = (
    x: number,
    z: number,
    w: number,
    h: number,
    lower: number,
    upper: number,
    r: number,
    c: string,
    b = 0.035,
    metal = false,
    flutes = false,
  ) => part(slab(w, h, lower, upper, r, b, metal, flutes), surface(c, metal ? 'metal' : 'case'), x, z)
  const seam = air ? -0.14 : -thickness * 0.63
  if (styled) {
    const rim = dotted ? mix(shell, '#fff4e2', 0.31) : '#fffbff'
    const base = tile(0, 0, width, depth, -thickness, -0.047, corner, shell, 0.12)
    base.material.uniforms.kind.value = 3
    const lip = tile(0, 0, width - 0.025, depth - 0.025, -0.21, -0.017, corner - 0.013, rim, 0.083)
    lip.material.uniforms.kind.value = 3
    const gasket = tile(
      0,
      0,
      width - 0.251,
      depth - 0.251,
      -0.087,
      -0.007,
      corner - 0.137,
      mix(shell, '#16151d', 0.43),
      0.034,
    )
    if (dotted) gasket.material.uniforms.kind.value = 3
    const plate = tile(
      0,
      0,
      width - 0.315,
      depth - 0.315,
      -0.088,
      0,
      corner - 0.145,
      dotted ? mix(shell, '#330b0c', 0.84) : shell,
      0.044,
      true,
    )
    plate.material.uniforms.kind.value = dotted ? 1 : 4
  } else {
    tile(0, 0, width - 0.065, depth - 0.065, -thickness, seam, corner, dark, 0.07)
    tile(
      0,
      0,
      width - 0.055,
      depth - 0.055,
      seam - 0.022,
      seam + 0.045,
      corner,
      mix(shell, '#ffffff', 0.36),
      0.02,
    )
    tile(0, 0, width, depth, seam + 0.03, 0, corner, shell, air ? 0.045 : 0.095)
  }
  addUnderside(obj, d, width, depth, thickness)
  const charm = addCharm(obj, width, depth, d.charm)
  const display = d.board === 'luna' ? addDisplay(obj, d, 16.85 - w / 2, 2.415 - h / 2) : null
  if (display) hitTargets.push(display.bezel)
  const shade = recess(layout, shell)
  shade.position.y = 0.005
  if (glass) shade.material.opacity = 0.68
  obj.add(shade)

  let dial: Part | undefined
  let marker: Part | undefined
  let light: Part | undefined
  if (layout.knob) {
    const x = layout.knob.x - w / 2,
      z = layout.knob.y - h / 2
    const size = d.board === 'max' ? 0.86 : 1.02
    tile(x, z, size + 0.105, size + 0.105, 0.003, 0.038, 0.59, dark, 0.015, true)
    tile(x, z, size + 0.035, size + 0.035, 0.034, 0.099, 0.59, '#daeaff', 0.016, true)
    dial = tile(x, z, size, size, 0.097, 0.493, 0.58, mix(shell, '#285BA8', 0.62), 0.039, true, true)
    const ring = tile(x, z, size - 0.043, size - 0.043, 0.485, 0.527, 0.55, '#e4f0ff', 0.02, true)
    const top = tile(
      x,
      z,
      size - 0.15,
      size - 0.15,
      0.518,
      0.56,
      0.5,
      mix(shell, '#f4fcff', 0.6),
      0.021,
      true,
    )
    marker = tile(x, z, 0.06, 0.18, 0.56, 0.57, 0.03, mix(dark, '#112954', 0.42), 0.004)
    for (const p of [dial, top, ring, marker]) {
      p.userData.code = 'Dial'
      hitTargets.push(p)
    }
  }
  if (layout.light) {
    const x = layout.light.x - w / 2,
      z = layout.light.y - h / 2
    tile(x, z, 0.097, 0.78, 0.004, 0.015, 0.047, dark, 0.008)
    light = tile(x, z, 0.056, 0.725, 0.015, 0.02, 0.027, '#eaffff', 0.002)
  }
  if (d.board === 'jet') {
    // Woven pull tab with an inset stripe and a small stitched flight mark.
    const strap = new T.Group()
    const x = -width / 2,
      z = -depth / 2 + 0.56
    strap.position.set(x, 0, z)
    strap.rotation.y = 0.45
    const bar = (px: number, pz: number, w: number, h: number, y: number, c: string) => {
      const piece = tile(px, pz, w, h, y - 0.06, y, 0.04, c, 0.014)
      strap.add(piece)
    }
    bar(-0.91, 0, 2.04, 0.59, -0.15, accent)
    for (const sign of [-1, 1]) bar(-1, sign * 0.218, 1.77, 0.032, -0.142, dark)
    for (let i = 0; i < 3; i++) {
      for (const sign of [-1, 1]) {
        bar(-1.52 + 0.29 * i, 0.06 * sign, 0.066, 0.188, -0.117, dark)
        strap.children.at(-1)!.rotation.y = sign * 0.76
      }
    }
    obj.add(strap)
    tile(x, z, 0.23, 0.85, -0.24, -0.06, 0.085, dark)
  }

  const lightTex = d.light !== 'off' ? lightFalloff() : undefined
  const switches = bare || glass ? mountSwitches(obj, d, bare, low) : undefined
  if (bare && switches) hitTargets.push(...switches.targets)
  const glowGeo = new T.PlaneGeometry()
  for (const [index, k] of layout.keys.entries()) {
    const x = k.x + k.w / 2 - w / 2,
      z = k.y + k.h / 2 - h / 2
    const hardware = switches?.parts[index]
    let target: Part
    const movers = hardware ? [...hardware.supports] : []
    if (bare) {
      target = hardware!.stem
    } else {
      const cacheKey = k.w + 'x' + k.h
      let cap = capCache.get(cacheKey)
      if (!cap) {
        cap = keycap(k.w, k.h, low, d.profile === 'round', dotted)
        capCache.set(cacheKey, cap)
      }
      target = part(
        cap.geometry,
        surface(colorOf(d, k), 'key', makeLegend(k, d, cap.ratio), finish, glass),
        x,
        z,
      )
      if (glass && hardware) {
        target.layers.set(1)
        movers.push(hardware.stem)
      }
      target.userData.code = k.code
      hitTargets.push(target)
    }
    const cell: Cap = { key: k, mesh: target, movers }
    if (lightTex) {
      const m = new T.MeshBasicMaterial({
        map: lightTex,
        transparent: true,
        depthWrite: false,
        color: d.lightColor,
        blending: T.AdditiveBlending,
      })
      const glow = new T.Mesh(glowGeo, m)
      glow.rotation.x = -Math.PI / 2
      glow.scale.set(k.w + 0.415, k.h + 0.415, 1)
      glow.position.set(x, 0.044, z)
      cell.glow = glow
      obj.add(glow)
    }
    caps.push(cell)
  }
  function knobVolume(volume: number, mute: boolean) {
    if (marker && dial) {
      const theta = (volume * 1.5 - 0.75) * Math.PI
      marker.position.set(
        dial.position.x + Math.sin(theta) * 0.29,
        0,
        dial.position.z - Math.cos(theta) * 0.29,
      )
      marker.material.uniforms.base.value = pigment(mute ? '#ff6259' : '#315585')
    }
    if (light) light.material.uniforms.base.value = pigment(mute ? '#ff8b82' : '#e7ffff')
  }
  function dispose() {
    const materials = new Set<T.Material>()
    const geos = new Set<T.BufferGeometry>([glowGeo])
    capCache.forEach((cap) => geos.add(cap.geometry))
    obj.traverse((m) => {
      if (m instanceof T.InstancedMesh) m.dispose()
      if (m instanceof T.Mesh) {
        materials.add(m.material)
        geos.add(m.geometry)
      }
    })
    geos.forEach((g) => g.dispose())
    materials.forEach((m) => m.dispose())
    lightTex?.dispose()
  }
  return {
    obj,
    caps,
    charm,
    glass: glass && !bare,
    display,
    hitTargets,
    width,
    depth,
    thickness,
    low,
    bare,
    knobVolume,
    dispose,
  }
}
export type BoardModel = ReturnType<typeof buildBoard>
