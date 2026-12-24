import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { loft, slab } from './geometry.ts'
import { getSwitch, groupColor, mix, type Design } from './design.ts'
import { layouts } from './layouts.ts'
import { surface } from './material.ts'

/** The housings stay on the plate. Only the slider, cross and stabilizers travel. */
export function mountSwitches(object: T.Group, d: Design, bare: boolean, low: boolean) {
  const layout = layouts[d.board]
  const inset = mix(groupColor(d, 'shell'), '#182031', bare ? 0.74 : 0.59)
  const accent = getSwitch(d).color
  const steel = bare ? '#eceff5' : '#c8cfda'
  const tone = bare ? accent : mix('#9cbcd3', accent, 0.19)
  const scale = low ? 0.55 : d.board === 'dot' ? 0.79 : 1
  const origins = layout.keys.map(
    (k) => [k.x + k.w / 2 - layout.w / 2, k.y + k.h / 2 - layout.h / 2] as const,
  )
  const targets: T.Mesh[] = []
  const staticLayer = (geometry: T.BufferGeometry, shade: string) => {
    geometry.scale(1, scale, 1)
    const batch = new T.InstancedMesh(geometry, surface(shade), origins.length)
    origins.forEach(([x, z], i) => batch.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, z)))
    batch.userData.instanceCodes = layout.keys.map((k) => k.code)
    batch.instanceMatrix.needsUpdate = true
    object.add(batch)
    targets.push(batch)
  }
  staticLayer(
    loft(
      0.805,
      0.805,
      [
        [0.018, 0.01, 0.076, 0.74],
        [0.077, 0, 0.074, 0.86],
        [0.089, 0.021, 0.058, 1],
      ],
      3,
    ),
    inset,
  )
  staticLayer(
    loft(
      0.714,
      0.708,
      [
        [0.072, 0.017, 0.054, 0.88],
        [0.124, 0, 0.061, 1],
        [0.127, 0.028, 0.04, 0.76],
        [0.153, 0.04, 0.042, 0.95],
        [0.225, 0.09, 0.035, 1],
        [0.236, 0.11, 0.061, 1],
      ],
      4,
    ),
    steel,
  )
  staticLayer(
    loft(
      0.431,
      0.42,
      [
        [0.208, 0, 0.043, 0.8],
        [0.237, 0, 0.054, 0.9],
        [0.24, 0.012, 0.042, 1],
      ],
      3,
    ),
    inset,
  )
  const notch = slab(0.059, 0.182, 0.115, 0.15, 0.013, 0.008)
  const ridge = mergeGeometries([-1, 1].map((side) => notch.clone().translate(side * 0.31, 0, 0)))
  staticLayer(ridge, bare ? '#abb0bf' : '#f0f8ff')
  // A slightly higher second bar avoids coplanar surfaces on the cross.
  const slider = mergeGeometries([
    slab(0.35, 0.34, 0.058, 0.274, 0.054, 0.028),
    slab(0.092, 0.321, 0.264, 0.421, 0.016, 0.009),
    slab(0.325, 0.091, 0.264, 0.423, 0.015, 0.011),
  ]).scale(1, scale, 1)
  const resin = surface(tone)
  const cap = surface(bare ? '#fafafa' : '#bfcddd')
  const base = surface(inset)
  const bearing = slab(0.298, 0.57, 0.021, 0.207, 0.056, 0.021).scale(1, scale, 1)
  const post = slab(0.165, 0.32, 0.113, 0.372, 0.029, 0.017).scale(1, scale, 1)
  const parts = layout.keys.map((key, i) => {
    const [x, z] = origins[i]
    const stem = new T.Mesh(slider, resin)
    stem.userData.code = key.code
    stem.position.set(x, 0, z)
    targets.push(stem)
    object.add(stem)
    const supports: T.Mesh[] = []
    if (Math.max(key.w, key.h) >= 2) {
      const vertical = key.h > 1
      const span = key.code === 'Space' ? 2.59 : 0.62
      for (const side of [-1, 1]) {
        const offset = span * side
        const stationary = new T.Mesh(bearing, base)
        const moving = new T.Mesh(post, cap)
        stationary.position.set(x + (vertical ? 0 : offset), 0, z + (vertical ? offset : 0))
        moving.position.copy(stationary.position)
        if (vertical) stationary.rotation.y = moving.rotation.y = Math.PI * 0.5
        for (const m of [stationary, moving]) {
          m.userData.code = key.code
          object.add(m)
          targets.push(m)
        }
        supports.push(moving)
      }
    }
    return { stem, supports }
  })
  return { parts, targets }
}
