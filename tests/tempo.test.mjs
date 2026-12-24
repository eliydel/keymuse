import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  Tempo,
  tempoFor,
  profileFor,
  maxCeiling,
  linkedRelease,
  measuredRate,
  normalRelease,
} from '../src/music/tempo.ts'
import { recommendedTempo } from '../src/music/tracks.ts'
import { Session, defaults } from '../src/typing/session.ts'

function phrase(clock, start, gap, count, profile = recommendedTempo) {
  const values = []
  for (let press = 0; press < count; press++) {
    const time = start + press * gap
    clock.hit(time)
    for (let offset = 0; offset < gap; offset += 32) values.push(clock.step(time + offset, profile))
  }
  return values
}

test('the default tempo is gentle at normal speed and can exceed the original tempo', () => {
  assert.deepEqual(
    [1, 4, 6, 7, 8, 19].map((n) => tempoFor(n)),
    [0.6, 0.7, 0.9, 1, 1.1, 2],
  )
  for (let i = 1; i < 19; i++) assert.ok(tempoFor(i + 1) >= tempoFor(i))
  const custom = profileFor({ reference: 5, base: 0.8, slope: 0.07, ceiling: 1.5 })
  assert.deepEqual(
    [2, 5, 8, 18].map((n) => tempoFor(n, custom)),
    [0.6, 0.8, 1.01, 1.5],
  )
  const fixed = profileFor({ slope: 0, base: 0.75 })
  assert.deepEqual(
    [0, 2, 9, 16, 30].map((n) => tempoFor(n, fixed)),
    Array(5).fill(0.75),
  )
})

test('old or invalid settings are normalized and the ceiling always wins', () => {
  assert.deepEqual(profileFor(), recommendedTempo)
  assert.deepEqual(profileFor({ base: NaN, slope: Infinity, ceiling: -Infinity }), recommendedTempo)
  assert.deepEqual(profileFor({ reference: -1, base: 1.2, slope: -0.8, ceiling: 0.7 }), {
    reference: 1,
    base: 0.7,
    slope: 0,
    ceiling: 0.7,
    stopAfter: 0,
  })
  assert.deepEqual(profileFor({ reference: 28, base: 3, slope: 5, ceiling: 100 }), {
    reference: 15,
    base: 1.5,
    slope: 0.3,
    ceiling: maxCeiling,
    stopAfter: 0,
  })
  assert.equal(tempoFor(30, profileFor({ ceiling: 2.4 })), maxCeiling)
})

test('a sprint accelerates smoothly, reacts to slower typing, and respects live changes', () => {
  const clock = new Tempo()
  const fast = phrase(clock, 0, 80, 25)
  assert.equal(fast[0], 0.9)
  assert.ok(fast[13] > 0.96 && fast[13] < 1.3)
  assert.ok(fast.every((n, i) => !i || (n >= fast[i - 1] && n - fast[i - 1] <= 0.051)))
  assert.equal(fast.at(-1), 1.55)
  const slower = phrase(clock, 2000, 160, 9)
  assert.ok(slower[12] < 1.5 && slower[12] > 1.25, 'slow the phrase without a sudden brake')
  assert.equal(slower.at(-1), 0.93)
  assert.equal(phrase(clock, 3440, 65, 42, profileFor({ ceiling: 2.4, slope: 0.2 })).at(-1), 2.4)
  assert.equal(clock.step(6170, profileFor({ ceiling: 1.3 })), 1.3)
  assert.equal(clock.step(6190, profileFor({ base: 0.7, slope: 0 })), 0.7)
})

test('short and very long passages at the same hand speed have the same stop deadline', () => {
  for (const [gap, release] of [
    [80, 900],
    [167, 900],
    [200, 900],
    [300, 900],
    [500, 900],
    [720, 1055],
    [1000, 1200],
  ]) {
    for (const length of [4, 20000]) {
      const clock = new Tempo()
      for (let i = 0; i < length; i++) clock.hit(i * gap)
      assert.equal(clock.release, release)
      assert.equal(clock.cps, 1000 / gap)
      clock.hit((length - 1) * gap + release)
      assert.equal(clock.cps, 0)
      assert.equal(clock.step((length - 1) * gap + release), recommendedTempo.base)
    }
  }
})

test('only recent intervals affect the rhythm; no acceleration is owed after a stop', () => {
  const clock = new Tempo()
  phrase(clock, 0, 80, 400)
  for (const t of [32000, 32160, 32320, 32480]) clock.hit(t)
  assert.equal(clock.cps, 6.25)
  assert.equal(clock.release, normalRelease)
  clock.reset()
  assert.equal(clock.cps, 0)
  for (const t of [0, 1, 4, 11, 13, 15, 25]) clock.hit(t)
  assert.equal(clock.cps, 0)
  for (const t of [80, 160, 240]) clock.hit(t)
  const settled = clock.step(330)
  assert.equal(clock.step(360), settled)
  assert.equal(clock.step(427), settled)
  clock.hit(1800)
  assert.equal(clock.step(1800), 0.9)
  assert.equal(clock.cps, 0)
})

test('personal calibration excludes chords, long gaps and accidental outliers', () => {
  const times = [0]
  for (const gap of [10, 40, ...Array(18).fill(200), 910, 1400]) times.push(times.at(-1) + gap)
  assert.equal(measuredRate(times), 5)
  assert.equal(measuredRate([0, 500, 1000]), undefined)
  assert.equal(measuredRate([0, 1, 2, 3, 4, 5]), undefined)
  assert.equal(measuredRate([0, 50, 100, 150, 200]), 15)
  assert.equal(measuredRate([0, 600, 1200, 1800, 2400]), 1.7)
  assert.equal(measuredRate([0, 1000, 2000, 3000, 4000]), 1)
})
test('slow typing stays connected from the first key and sprints leave time for word boundaries', () => {
  const clock = new Tempo()
  let now = 0
  clock.hit(now)
  for (const gap of [1000, 850, 600, 750, 450, 420, 670, 520, 360, 480, 400, 620, 300, 150, 90, 90, 90]) {
    assert.ok(clock.release >= gap, 'phrase ended before the next key at ' + gap)
    now += gap
    clock.hit(now)
    assert.ok(clock.cps > 0)
  }
  assert.equal(clock.release, linkedRelease([90, 90, 90]))
  assert.equal(clock.release, 900)
  assert.ok(Math.abs(clock.fade - 486) < 0.01)
})
test('saved choices migrate to exact stop times and protect every key including the first', () => {
  assert.equal(profileFor({ minimumGap: 999 }).stopAfter, 0)
  assert.equal(profileFor({ minimumGap: 0.6 }).stopAfter, 0.6)
  assert.equal(profileFor({ stopAfter: 0.5, minimumGap: 0.9 }).stopAfter, 0.5)
  for (const stop of [0.5, 0.6, 0.9, 1.2]) {
    const clock = new Tempo()
    let now = 0
    for (let i = 0; i < 800; i++) {
      now += i % 10 === 0 ? stop * 1000 - 10 : 80
      clock.hit(now, stop)
      assert.equal(clock.release, stop * 1000)
      assert.ok(clock.fade >= 160 && clock.fade < clock.release)
      if (i) assert.ok(clock.cps > 0)
    }
    clock.hit(now + stop * 1000, stop)
    assert.equal(clock.cps, 0)
  }
})

test('an isolated long pause or double strike does not retime the entire phrase', () => {
  const clock = new Tempo()
  let now = 0
  clock.hit(now)
  for (let gap of [150, 150, 150, 150, 150, 648, 150, 55, 150]) {
    now += gap
    clock.hit(now)
    assert.ok(Math.abs(clock.cps - 1000 / 150) < 0.001)
    assert.equal(clock.release, 900)
  }
})
test('a thinking pause eases out of sprint tempo while the melody stays connected', () => {
  const clock = new Tempo()
  const profile = profileFor({ stopAfter: 0.9 })
  let rate
  for (let i = 0; i <= 40; i++) {
    const t = i * 80
    clock.hit(t, profile.stopAfter)
    rate = clock.step(t, profile)
  }
  assert.equal(rate, 1.55)
  assert.equal(clock.currentCps(3300), 12.5)
  for (let now = 3232; now <= 4096; now += 32) rate = clock.step(now, profile)
  assert.ok(rate >= 0.9 && rate < 0.98)
  assert.ok(clock.currentCps(4096) > 1 && clock.currentCps(4096) < 1.5)
  assert.equal(clock.currentCps(4160), 0)
})
test('peak tempo belongs to one exercise and excludes previews and pauses', () => {
  const s = new Session(defaults)
  s.noteTempo(2.4)
  s.type('light', 600)
  s.noteTempo(1.42)
  s.pause(800)
  s.noteTempo(2.3)
  s.resume(1600)
  s.noteTempo(1.29)
  assert.equal(s.finish(1950).peakTempo, 1.42)
  assert.equal(new Session(defaults).stats(0).peakTempo, undefined)
})
