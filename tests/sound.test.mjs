import { test } from 'node:test'
import assert from 'node:assert/strict'
import { switches } from '../src/keyboard/design.ts'
import { impact } from '../src/keyboard/sound.ts'

const energy = (x) => x.reduce((acc, n) => acc + n * n, 0)
test('six switch sounds are finite, short and distinct at standard sample rates', () => {
  for (const rate of [44100, 48000]) {
    const loudness = {}
    for (const s of switches) {
      const press = impact(s, rate, false, 0)
      const release = impact(s, rate, true, 0)
      assert.ok(press.length > rate * 0.04 && press.length < rate * 0.3)
      for (const wave of [press, release]) {
        assert.ok(wave.every((n) => Number.isFinite(n) && Math.abs(n) < 1))
        assert.ok(Math.abs(wave.at(-1)) < 0.005)
      }
      assert.ok(energy(press) > energy(release) && energy(release) > 0.01)
      assert.notDeepEqual(press, impact(s, rate, false, 2))
      loudness[s.id] = energy(press)
    }
    assert.equal(new Set(Object.values(loudness)).size, 6)
    assert.equal(Math.min(...Object.values(loudness)), loudness.silent)
  }
})
