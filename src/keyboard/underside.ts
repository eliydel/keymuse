import * as T from 'three'
import { slab } from './geometry.ts'
import { surface } from './material.ts'
import { boards } from './layouts.ts'
import { groupColor, mix, type Design } from './design.ts'

/** Back weight and non-slip pads share the same datum as the bottom of the case. */
export function addUnderside(board: T.Group, d: Design, w: number, h: number, thickness: number) {
  const ground = -thickness
  const shell = groupColor(d, 'shell')
  const dark = mix(shell, '#15131d', 0.78)
  const trim = mix(shell, '#efeff3', 0.75)
  function piece(
    x: number,
    z: number,
    width: number,
    depth: number,
    thick: number,
    r: number,
    c: string,
    finish: 'case' | 'chrome' | 'metal' = 'case',
    start = 0,
  ) {
    const m = new T.Mesh(
      slab(width, depth, ground - thick - start, ground + 0.005 - start, r, 0.035),
      surface(c, finish),
    )
    m.position.set(x, 0, z)
    board.add(m)
    return m
  }
  piece(0, 0, w - 0.43, h - 0.43, 0.03, 0.26, mix(shell, '#34303c', 0.33))
  piece(0, 0, w - 0.49, h - 0.49, 0.042, 0.24, shell)
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const x = side * (w / 2 - 1.68),
        z = end * (h / 2 - 0.79)
      piece(x, z, 2.21, 0.41, 0.092, 0.198, trim, 'metal')
      piece(x, z, 2.11, 0.318, 0.112, 0.154, dark)
      const boltX = side * (w / 2 - 3.4)
      piece(boltX, z, 0.228, 0.228, 0.052, 0.114, dark)
      piece(boltX, z, 0.178, 0.178, 0.06, 0.089, trim, 'chrome')
      piece(boltX, z, 0.129, 0.034, 0.062, 0.012, dark)
      piece(boltX, z, 0.034, 0.129, 0.062, 0.012, dark)
    }
  }
  const pw = w * 0.395
  piece(0, 0, pw + 0.095, 1.912, 0.065, 0.225, dark)
  piece(0, 0, pw, 1.835, 0.095, 0.2, trim, 'metal')
  const c = document.createElement('canvas')
  c.width = 1000
  c.height = 260
  const g = c.getContext('2d')!
  g.textAlign = 'center'
  g.fillStyle = dark
  g.font = 'italic 800 119px "Manrope Variable",Arial'
  g.fillText('KeyMuse', 500, 153)
  g.font = '500 39px "Geist Mono Variable",monospace'
  g.fillText(
    'KM  /  ' + d.board.toUpperCase() + '  /  ' + boards.find((b) => b.id === d.board)?.size,
    500,
    221,
  )
  for (const x of [95, 905]) {
    g.beginPath()
    g.moveTo(x, 61)
    for (let i = 0; i < 4; i++)
      g.quadraticCurveTo(
        x,
        131,
        x + Math.cos((i * Math.PI) / 2) * 61,
        131 + Math.sin((i * Math.PI) / 2) * 70,
      )
    g.fill()
  }
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const decal = new T.Mesh(
    new T.PlaneGeometry(6.03, 1.53),
    new T.MeshBasicMaterial({ map: tex, transparent: true }),
  )
  decal.rotation.x = Math.PI / 2
  decal.position.set(0, ground - 0.096, 0)
  decal.material.addEventListener('dispose', () => tex.dispose())
  board.add(decal)
  // A recessed-looking USB-C opening along the back edge.
  const p = new T.Group()
  const z = -h / 2 - 0.008,
    y = -thickness * 0.49
  for (const [width, height, depth, shade] of [
    [0.71, 0.214, 0.014, trim],
    [0.63, 0.149, 0.028, '#17161e'],
    [0.413, 0.047, 0.033, '#aba6b2'],
  ] as const) {
    const m = new T.Mesh(slab(width, height, 0, depth, height / 2, 0.009), surface(shade))
    m.rotation.x = -Math.PI / 2
    p.add(m)
  }
  p.position.set(-w * 0.32, y, z)
  board.add(p)
}
