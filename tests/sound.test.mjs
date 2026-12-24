import { test } from 'node:test'
import assert from 'node:assert/strict'
import { switches } from '../src/keyboard/design.ts'
import { impact } from '../src/keyboard/sound.ts'
import { AudioStart, maxHitAge } from '../src/audio.ts'

test('a frozen audio device never queues a backlog of key attacks', (t) => {
  let now = 0
  t.mock.method(performance, 'now', () => now)
  const device = Object.assign(new EventTarget(), { state: 'suspended' })
  const fresh = new AudioStart()
  const played = []
  const resume = () => {
    device.state = 'running'
    device.dispatchEvent(new Event('statechange'))
  }
  for (let key = 0; key < 100; key++) {
    now += 70
    assert.equal(
      fresh.ready(device, now, () => played.push(key)),
      false,
    )
  }
  resume()
  assert.deepEqual(played, [99])
  assert.equal(
    fresh.ready(device, now, () => {}),
    true,
  )
  assert.equal(
    fresh.ready(device, now - maxHitAge - 1, () => {}),
    false,
  )
  device.state = 'suspended'
  fresh.ready(device, now, () => played.push('late'))
  now += maxHitAge + 1
  resume()
  device.state = 'suspended'
  fresh.ready(device, now, () => played.push('cancelled'))
  fresh.clear()
  resume()
  assert.deepEqual(played, [99])
})

const energy = (x) => x.reduce((acc, n) => acc + n * n, 0)
test('fallback switch sounds are finite, short and distinct at standard sample rates', () => {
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
