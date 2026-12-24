import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boards, layouts, findCode } from '../src/keyboard/layouts.ts'
import {
  initialDesign,
  selectBoard,
  colorOf,
  getScene,
  getTheme,
  getSwitch,
  ink,
  themes,
  setTheme,
  mix,
} from '../src/keyboard/design.ts'
import { keycap, slab } from '../src/keyboard/geometry.ts'
const counts = { luna: 81, dot: 84, ice: 68, cloud: 80, jet: 61, air: 84, max: 108 }
for (const { id } of boards) {
  const l = layouts[id]
  test(id + ' has a complete, non-overlapping layout inside its housing', () => {
    assert.equal(l.keys.length, counts[id])
    const codes = new Set(l.keys.map((k) => k.code))
    assert.equal(codes.size, l.keys.length)
    for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') assert.ok(codes.has('Key' + c))
    for (const code of ['Escape', 'Space', 'Enter', 'ShiftLeft', 'Backspace', 'Tab'])
      assert.ok(codes.has(code))
    const e = 0.0001
    for (const [i, k] of l.keys.entries()) {
      assert.ok(k.x >= 0 && k.y >= 0 && k.x + k.w <= l.w + e && k.y + k.h <= l.h + e, k.code)
      for (const b of l.keys.slice(i + 1)) {
        assert.ok(
          k.x + k.w <= b.x + e || b.x + b.w <= k.x + e || k.y + k.h <= b.y + e || b.y + b.h <= k.y + e,
          k.code + ' × ' + b.code,
        )
      }
    }
    if (id === 'luna') assert.ok(l.keys.every((k) => k.x < 15.3 || k.y <= 1 || k.y >= 4.3))
    if (id === 'max') for (let i = 0; i <= 9; i++) assert.ok(codes.has('Numpad' + i))
  })
}
test('keyboard events map shifted and unshifted glyphs and space to the same caps', () => {
  for (const [symbol, code] of [
    ['A', 'KeyA'],
    ['z', 'KeyZ'],
    ['!', 'Digit1'],
    ['?', 'Slash'],
    [' ', 'Space'],
    ['|', 'Backslash'],
    [':', 'Semicolon'],
    ['.', 'Period'],
    [undefined, undefined],
    ['字', undefined],
  ]) {
    assert.equal(findCode(symbol), code)
  }
})
test('the default look keeps a quiet flat backdrop, pink and black keys and a star charm', () => {
  assert.equal(initialDesign.theme, 'venus')
  assert.equal(getScene(initialDesign).id, 'plain')
  assert.equal(initialDesign.dots, true)
  assert.equal(initialDesign.charm, 'star')
  assert.deepEqual({ ...initialDesign, ...selectBoard('luna') }, initialDesign)
  assert.equal(getSwitch(initialDesign).id, 'cream')
  assert.equal(getTheme(initialDesign).name, '甜酷星芒')
})
test('all palettes supply valid colours for every key. Per-key colour takes precedence', () => {
  for (const b of boards)
    for (const theme of themes) {
      const d = { ...initialDesign, ...selectBoard(b.id), ...setTheme(theme) }
      for (const key of layouts[d.board].keys) {
        const c = colorOf(d, key)
        assert.match(c, /^#[a-f\d]{6}$/i)
        assert.match(ink(d, c), /^#[a-f\d]{6}$/i)
        assert.equal(
          colorOf({ ...d, colors: { [key.group]: '#335588' }, paint: { [key.code]: '#cc55dd' } }, key),
          '#cc55dd',
        )
      }
    }
  assert.equal(mix('#000000', '#ffffff', 0.5), '#808080')
})
test('the cap loft is closed and indexed, with usable UVs and normals for every profile', () => {
  for (const dot of [true, false])
    for (const profile of ['round', 'flat', 'classic'])
      for (const [w, h] of [
        [1, 1],
        [1.75, 1],
        [2.25, 1],
        [6.25, 1],
        [1, 2],
      ]) {
        const { geometry: g, top, ratio } = keycap(w, h, profile === 'flat', profile === 'round', dot)
        g.computeBoundingBox()
        assert.ok(Math.abs(g.boundingBox.max.y - top) < 0.0001 && ratio > 0)
        assert.ok(g.boundingBox.max.x < w / 2 && g.boundingBox.max.z < h / 2)
        const n = g.attributes.position.count
        for (const attr of Object.values(g.attributes)) {
          assert.equal(attr.count, n)
          assert.ok(attr.array.every(Number.isFinite))
        }
        const edges = new Map()
        const ix = g.index.array
        for (let i = 0; i < ix.length; i++) {
          const a = ix[i],
            b = ix[i % 3 === 2 ? i - 2 : i + 1]
          assert.ok(a < n && a !== b)
          const edge = Math.min(a, b) * n + Math.max(a, b)
          edges.set(edge, (edges.get(edge) || 0) + 1)
        }
        assert.ok([...edges.values()].every((c) => c === 2))
        g.dispose()
      }
  const dial = slab(0.76, 0.76, 0.097, 0.493, 0.58, 0.039, true, true)
  assert.ok(dial.attributes.normal.array.every(Number.isFinite))
  dial.dispose()
})
