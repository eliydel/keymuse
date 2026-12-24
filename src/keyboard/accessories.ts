import * as T from 'three'
import type { Design } from './design.ts'
import { surface } from './material.ts'
import { slab } from './geometry.ts'

export function addCharm(board: T.Group, width: number, depth: number, style: Design['charm']) {
  if (style === 'none') return
  const chrome = surface('#fffaff', 'chrome')
  const chain = new T.Group()
  chain.position.set(width / 2 - 0.045, -0.19, -depth * 0.26)
  board.add(chain)
  const ring = (x: number, z: number, r: number, t: number, a: number, tilt = 0) => {
    const geo = new T.TorusGeometry(r, t, 12, 36)
    geo.setAttribute(
      'ambient',
      new T.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(1), 1),
    )
    const mesh = new T.Mesh(geo, chrome)
    mesh.scale.x = 1.28
    mesh.position.set(x, 0.01, z)
    mesh.rotation.order = 'YXZ'
    mesh.rotation.set(-Math.PI / 2 + tilt, -a, 0)
    chain.add(mesh)
    return mesh
  }
  ring(0.1, 0, 0.217, 0.053, 0.16)
  ring(0.46, 0.12, 0.143, 0.043, 0.51, 0.81)
  ring(0.71, 0.313, 0.149, 0.047, 0.94, -0.22)
  ring(0.89, 0.601, 0.16, 0.042, 1.23, 0.79)
  ring(1.02, 0.923, 0.167, 0.052, 1.41, -0.12)
  ring(1.065, 1.205, 0.118, 0.04, 1.41, 0.73)
  const pendant = new T.Group()
  chain.add(pendant)
  pendant.position.set(1.12, 0.05, 1.964)
  pendant.rotation.y = 0.09
  const shape = new T.Shape()
  if (style === 'heart') {
    shape.moveTo(0, 0.32)
    shape.bezierCurveTo(-0.52, 0.97, -1.05, 0.13, 0, -0.62)
    shape.bezierCurveTo(1.05, 0.13, 0.52, 0.97, 0, 0.32)
    pendant.position.z -= 0.22
  } else if (style === 'star') {
    for (let i = 0; i < 10; i++) {
      const angle = (i * Math.PI) / 5,
        r = i % 2 ? 0.301 : 0.66
      if (!i) shape.moveTo(0, r)
      else shape.lineTo(r * Math.sin(angle), r * Math.cos(angle))
    }
  } else {
    shape.moveTo(0.19, 0.61)
    shape.bezierCurveTo(-0.8, 0.68, -0.78, -0.68, 0.17, -0.57)
    shape.quadraticCurveTo(0.46, -0.52, 0.56, -0.36)
    shape.bezierCurveTo(-0.06, -0.52, -0.34, 0.31, 0.19, 0.61)
    pendant.position.x -= 0.135
  }
  shape.closePath()
  function jewel(s: number, base: number, color: string) {
    const g = new T.ExtrudeGeometry(shape, {
      depth: 0.054,
      bevelEnabled: true,
      bevelThickness: 0.064,
      bevelSize: 0.056,
      bevelSegments: 6,
      curveSegments: 25,
    })
    g.setAttribute(
      'ambient',
      new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1),
    )
    const body = new T.Mesh(g, surface(color, 'chrome'))
    body.rotation.x = -Math.PI / 2
    body.scale.setScalar(s)
    body.position.y = base
    pendant.add(body)
  }
  jewel(1, 0, '#fffbff')
  if (style !== 'moon') {
    jewel(0.84, 0.045, '#dcabbf')
    jewel(0.63, 0.089, '#fff0f9')
  }
  return chain
}

type DisplayValue = { speed: number; image?: HTMLImageElement; silver?: boolean }
export function drawDisplay(ctx: CanvasRenderingContext2D, mode: Design['screen'], data: DisplayValue) {
  const w = ctx.canvas.width,
    h = ctx.canvas.height
  ctx.save()
  ctx.scale(w / 450, h / 280)
  ctx.fillStyle = '#100f17'
  ctx.fillRect(0, 0, 450, 280)
  if (mode === 'photo' && data.image) {
    const src = data.image
    const s = Math.max(450 / src.naturalWidth, 280 / src.naturalHeight)
    ctx.drawImage(
      src,
      (450 - src.naturalWidth * s) / 2,
      (280 - src.naturalHeight * s) / 2,
      src.naturalWidth * s,
      src.naturalHeight * s,
    )
  } else if (mode === 'speed' || mode === 'time') {
    ctx.fillStyle = '#ffa7cd'
    ctx.textAlign = 'center'
    ctx.font = 'bold 110px "Manrope Variable",sans-serif'
    ctx.fillText(
      mode === 'time'
        ? new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
        : String(data.speed),
      225,
      164,
    )
    ctx.font = '600 40px "Geist Mono Variable",monospace'
    ctx.fillStyle = '#ffedf6'
    ctx.fillText(mode === 'speed' ? 'WPM' : 'LOCAL', 225, 227)
  } else {
    const drawStar = (x: number, y: number, r: number) => {
      ctx.beginPath()
      ctx.moveTo(x, y - r)
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 2) * i
        ctx.quadraticCurveTo(x, y, x + r * Math.cos(a), y + r * Math.sin(a))
      }
      ctx.fill()
    }
    ctx.fillStyle = '#ffd3e9'
    for (let i = 1; i <= 37; i++) {
      const x = (i * 37787) % 448,
        y = (i * 33331) % 276
      if (Math.abs(x - 225) > 110 || Math.abs(y - 140) > 98) ctx.fillRect(x, y, 3 + (i % 3), 3 + (i % 3))
    }
    ctx.fillStyle = '#ffbbde'
    drawStar(78, 71, 31)
    drawStar(382, 174, 18)
    drawStar(334, 211, 30)
    drawStar(309, 63, 11)
    if (mode === 'cat') {
      const rows = [
        '01100000000110',
        '01110000001110',
        '01111111111110',
        '11111111111111',
        '11111111111111',
        '11101111110111',
        '11101111110111',
        '12211111111221',
        '01111100111110',
        '00011111111000',
      ]
      rows.forEach((row, y) =>
        [...row].forEach((bit, x) => {
          if (bit !== '0') {
            ctx.fillStyle = bit === '2' ? '#ff69a9' : '#ffdbed'
            ctx.fillRect(106 + x * 17, 63 + y * 17, 17, 17)
          }
        }),
      )
    } else {
      ctx.translate(225, 140)
      ctx.rotate(-0.36)
      ctx.lineWidth = 8
      ctx.strokeStyle = '#ffd2e7'
      ctx.beginPath()
      ctx.ellipse(0, 0, 165, 37, 0, 0, 2 * Math.PI)
      ctx.stroke()
      const fill = ctx.createLinearGradient(0, -90, 0, 95)
      fill.addColorStop(0, '#fff1fa')
      fill.addColorStop(0.34, '#ffb7d9')
      fill.addColorStop(0.68, '#eb74a9')
      fill.addColorStop(1, '#a64484')
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.arc(0, 0, 84, 0, 2 * Math.PI)
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(0, 0, 165, 37, 0, 0.3, Math.PI - 0.3)
      ctx.lineWidth = 19
      ctx.strokeStyle = '#17101d'
      ctx.stroke()
      ctx.lineWidth = 8
      ctx.strokeStyle = '#fff1fb'
      ctx.stroke()
      ctx.fillStyle = '#fff'
      drawStar(62, -37, 26)
    }
    ctx.restore()
    ctx.save()
    ctx.scale(w / 450, h / 280)
    ctx.fillStyle = '#2c1b3836'
    for (let i = 0; i < 280; i += 5) ctx.fillRect(0, i, 450, 1.7)
  }
  ctx.restore()
  if (data.silver && mode !== 'photo') {
    ctx.save()
    ctx.globalCompositeOperation = 'saturation'
    ctx.fillStyle = '#b7b7b7'
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'screen'
    ctx.fillStyle = '#104060'
    ctx.fillRect(0, 0, w, h)
    ctx.restore()
  }
}
export function addDisplay(board: T.Group, d: Design, x: number, z: number) {
  const add = (w: number, h: number, y: number, c: string, dx = 0, dz = 0, r = 0.075) => {
    const p = new T.Mesh(slab(w, h, 0.008, y, r, 0.025), surface(c))
    p.position.set(x + dx, 0, z + dz)
    p.userData.code = 'Screen'
    board.add(p)
    return p
  }
  add(2.98, 2.24, 0.042, '#766e7a')
  add(2.93, 2.19, 0.066, '#e4e2e7')
  const bezel = add(2.59, 1.868, 0.093, '#28252c')
  const c = document.createElement('canvas')
  c.width = 450
  c.height = 280
  const tex = new T.CanvasTexture(c)
  const face = new T.Mesh(new T.PlaneGeometry(2.46, 1.72), new T.MeshBasicMaterial({ map: tex }))
  face.material.addEventListener('dispose', () => tex.dispose())
  face.rotation.x = -Math.PI / 2
  face.position.set(x, 0.097, z)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  board.add(face)
  add(2.26, 0.55, 0.032, '#aaa4ad', -0.36, 1.502)
  add(2.23, 0.522, 0.048, '#d8d6dc', -0.36, 1.502)
  const nameplate = document.createElement('canvas')
  nameplate.width = 512
  nameplate.height = 112
  const g = nameplate.getContext('2d')!
  g.font = 'italic 700 79px Georgia'
  g.textAlign = 'center'
  g.fillStyle = '#736e7b'
  g.fillText('KeyMuse', 256, 83)
  const plateTex = new T.CanvasTexture(nameplate)
  plateTex.colorSpace = T.SRGBColorSpace
  const plate = new T.Mesh(
    new T.PlaneGeometry(2.09, 0.46),
    new T.MeshBasicMaterial({ map: plateTex, transparent: true }),
  )
  plate.material.addEventListener('dispose', () => plateTex.dispose())
  plate.rotation.x = -Math.PI / 2
  plate.position.set(x - 0.36, 0.051, z + 1.502)
  board.add(plate)
  add(0.61, 0.55, 0.037, '#c6c2ca', 1.18, 1.5)
  add(0.299, 0.078, 0.045, '#ff659d', 1.18, 1.413, 0.038)
  add(0.299, 0.078, 0.045, '#77727d', 1.18, 1.59, 0.038)
  const draw = (data: DisplayValue) => {
    drawDisplay(c.getContext('2d')!, d.screen, { ...data, silver: d.theme === 'pearl' })
    tex.needsUpdate = true
  }
  draw({ speed: 0 })
  return { draw, bezel }
}
