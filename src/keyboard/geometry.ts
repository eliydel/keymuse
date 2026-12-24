import * as T from 'three'

/** A horizontal contour [height, inset, corner radius, occlusion]. The mesh joins
 * each pair of contours, keeping normals continuous across the rolled edges. */
type Ring = [number, number, number, number]
export function loft(
  width: number,
  depth: number,
  contours: Ring[],
  steps = 7,
  printInset = 0,
  flutes = 0,
  waist = 0,
) {
  const points: number[] = [],
    texcoords: number[] = [],
    indices: number[] = [],
    ao: number[] = []
  const count = (steps + 1) * 4 + waist * 2
  const put = (x: number, y: number, z: number, light: number) => {
    points.push(x, y, z)
    texcoords.push(0.5 + x / (width - printInset * 2), 0.5 - z / (depth - printInset * 2))
    ao.push(light)
  }
  for (let r = 0; r < contours.length; r++) {
    const [y, inset, radius, light] = contours[r]
    const w = width / 2 - inset,
      h = depth / 2 - inset
    const rad = Math.min(w - 0.0001, h - 0.0001, radius)
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i <= steps; i++) {
        const a = ((side + i / steps) * Math.PI) / 2
        const ripple = flutes && i % 2 === 1 && inset < 0.015 ? flutes : 0
        const x = (side === 0 || side === 3 ? 1 : -1) * (w - rad) + Math.cos(a) * (rad - ripple)
        const z = (side < 2 ? 1 : -1) * (h - rad) + Math.sin(a) * (rad - ripple)
        put(x, y, z, light)
      }
      // Twin lobes on the two-unit lipstick keys. Extra samples down both
      // long sides pull the centre in while leaving both round ends intact.
      if (waist && side % 2 === 0) {
        const dir = side === 0 ? 1 : -1
        for (let j = 1; j <= waist; j++) {
          const f = j / (waist + 1)
          const indent = 0.095 * Math.sin(f * Math.PI) ** 2
          put(dir * (w - rad) * (1 - 2 * f), y, dir * (h - indent), light)
        }
      }
    }
    if (!r) continue
    for (let i = 0; i < count; i++) {
      const a = (r - 1) * count + i,
        b = (r - 1) * count + ((i + 1) % count)
      indices.push(a, a + count, b + count, a, b + count, b)
    }
  }
  const end = contours.length * count
  put(0, contours[0][0], 0, contours[0][3])
  const last = contours.at(-1)!
  put(0, last[0], 0, last[3])
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count
    indices.push(end, i, j, end + 1, end - count + j, end - count + i)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(texcoords, 2))
  g.setAttribute('ambient', new T.Float32BufferAttribute(ao, 1))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

/** A filleted shell, also used for the metal rings of the dial. */
export function slab(
  w: number,
  h: number,
  bottom: number,
  top: number,
  r: number,
  b = 0.04,
  metal = false,
  flutes = false,
) {
  b = Math.min((top - bottom) * 0.47, b, r * 0.86)
  return loft(
    w,
    h,
    [
      [bottom, b * 1.2, r - b, 0.7],
      [bottom, b, r - b, 0.72],
      [bottom + b * 0.27, b * 0.3, r - b * 0.3, 0.86],
      [bottom + b, 0, r, 0.92],
      [top - b, 0, r, 1],
      [top - b * 0.35, b * 0.24, r - b * 0.24, 1],
      [top - b * 0.08, b * 0.6, r - b * 0.6, 1],
      [top, b, r - b, 1],
      [top, b * 1.18, r - b * 1.18, 1],
    ],
    flutes ? 40 : metal ? 22 : 10,
    0,
    flutes ? 0.015 : 0,
  )
}
export function keycap(w: number, h: number, flat: boolean, round: boolean, dot = false) {
  const width = w - (dot ? 0.055 : flat ? 0.09 : 0.052),
    height = h - (dot ? 0.055 : flat ? 0.09 : 0.052)
  const radius = dot ? 0.51 : round ? 0.31 : flat ? 0.177 : 0.156
  const top = flat ? 0.32 : dot ? (round ? 0.56 : 0.43) : round ? 0.63 : 0.56
  const inset = dot ? (round ? 0.06 : 0.022) : flat ? 0.035 : round ? 0.081 : 0.069
  const lip = dot ? (round ? 0.078 : 0.042) : flat ? 0.055 : round ? 0.088 : 0.065
  const rings: Ring[] = [
    [0.047, 0.038, radius - 0.026, 0.6],
    [0.058, 0.011, radius - 0.01, 0.65],
    [0.09, 0, radius, 0.7],
    [0.135, 0, radius, 0.8],
    [top - lip * 1.18, inset - 0.011, radius + 0.002, 0.96],
    [top - lip * 0.68, inset, radius + 0.006, 1],
    [top - lip * 0.27, inset + lip * 0.23, radius - 0.009, 1],
    [top - lip * 0.05, inset + lip * 0.58, radius - lip * 0.44, 1],
    [top, inset + lip, radius - lip * 0.86, 1],
    [top - 0.003, inset + lip * 1.3, radius - lip, 1],
    [top - (round ? 0.02 : 0.011), inset + lip * 1.75, Math.max(0.04, radius - 1.2 * lip), 1],
  ]
  return {
    geometry: loft(
      width,
      height,
      rings,
      dot ? 16 : 8,
      inset + 0.01,
      0,
      dot && w >= 1.7 && w <= 2.8 ? 16 : 0,
    ),
    ratio: (width - inset * 2 - 0.02) / (height - inset * 2 - 0.02),
    top,
  }
}
