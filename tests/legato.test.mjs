import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chimeAccent, chimeRate, tonesFor, articulate, nextPitch } from '../src/music/chime.ts'
import { sustainPhrase } from '../src/music/phrasing.ts'
import { musicDefaults, openingTrack } from '../src/music/tracks.ts'
import { Tempo } from '../src/music/tempo.ts'

test('the portable build only recalls available tracks, never a missing personal recording', () => {
  assert.equal(openingTrack('music-box'), 'music-box')
  for (const id of ['farewell', 'local', 'missing', undefined])
    assert.equal(openingTrack(id), musicDefaults.track)
})

test('an embedded local MP3 opens first even if the previous session played a different track', async () => {
  // Run a fresh module graph so the simulated document cannot affect the other tests.
  const { spawnSync } = await import('node:child_process')
  const code = `
    import assert from 'node:assert/strict'
    globalThis.document={getElementById:id=>id==="keymuse-assets"?{textContent:JSON.stringify({"music/farewell.mp3":"data:audio/mpeg;base64,"})}:null}
    const {tracks,openingTrack,musicDefaults}=await import('./src/music/tracks.ts')
    assert.equal(tracks[0].name,'诀别书')
    assert.equal(tracks.length,4)
    assert.equal(musicDefaults.track,'farewell')
    for(const id of ['heartwarming','clear-waters','music-box','local',undefined]) assert.equal(openingTrack(id),'farewell')
  `
  const proc = spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--input-type=module', '-e', code],
    { cwd: new URL('../', import.meta.url), encoding: 'utf8' },
  )
  assert.equal(proc.status, 0, proc.stderr)
})

test('the actual recorded D6 bell is recognised and voiced as D5, with silence handled separately', () => {
  const wav = readFileSync(new URL('../public/music/chime.wav', import.meta.url))
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.toString('ascii', 36, 40), 'data')
  const rate = wav.readUInt32LE(24)
  assert.equal(rate, 32000)
  assert.equal(wav.readUInt16LE(22), 1)
  assert.equal(wav.readUInt16LE(34), 16)
  const data = Float32Array.from(
    { length: wav.readUInt32LE(40) / 2 },
    (_, i) => wav.readInt16LE(44 + 2 * i) / 32768,
  )
  assert.equal(data.length / rate, 0.445)
  const opening = tonesFor(data, rate, 0)
  assert.deepEqual(opening, [74])
  assert.strictEqual(tonesFor(data, rate, 0.079), opening)
  assert.deepEqual(tonesFor(data, rate, 0.24), [74])
  assert.deepEqual(tonesFor(data, rate, 0.444), [74])
  assert.deepEqual(tonesFor(new Float32Array(rate), rate, 0), [])
  assert.deepEqual(tonesFor(new Float32Array(25), rate, 0), [])
  assert.ok(Math.abs(chimeRate(74) - 0.5) < 0.004)
  assert.equal(chimeRate(74) * 2, chimeRate(86))
})

test('successive keys can voice a chord, a sustained note and an octave echo', () => {
  const run = (notes) => {
    const result = []
    for (let i = 0; i < 6; i++) result.push(nextPitch(notes, result.at(-1), result.at(-2)))
    return result
  }
  assert.deepEqual(run([67, 71, 74]), [67, 71, 74, 67, 71, 74])
  assert.deepEqual(run([67, 71]), [67, 71, 67, 71, 67, 71])
  assert.deepEqual(run([74]), [74, 74, 62, 74, 74, 62])
  assert.equal(nextPitch([65], 65, 65), 77)
  assert.equal(nextPitch([], 69), 69)
  assert.equal(nextPitch([]), 74)
})

test('new accents follow the local recording level with a stronger but limited boost for mistakes', () => {
  const samples = new Float32Array(32000).fill(0.1, 10000, 20000).fill(0.85, 20000)
  const gain = (time, wrong = false, backing = 1) => chimeAccent(samples, 32000, time, backing, wrong)
  assert.ok(gain(0.1) < 1)
  assert.equal(gain(0.1, true), 1)
  assert.ok(gain(0.4) > gain(0.4, false, 0.5))
  assert.ok(gain(0.4, true) > gain(0.4))
  assert.equal(gain(0.9), 1.46)
  assert.equal(gain(0.9, true), 2)
  assert.equal(gain(2), 1)
})

function events(hold = true) {
  const log = []
  return {
    log,
    value: 0.42,
    setValueAtTime: (v, t) => log.push(['set', v, t]),
    linearRampToValueAtTime: (v, t) => log.push(['ramp', v, t]),
    cancelScheduledValues: (t) => log.push(['cancel', t]),
    cancelAndHoldAtTime: hold ? (t) => log.push(['hold', t]) : undefined,
  }
}

test('normal glide is adjustable and the missed-note slide remains dissonant even at zero glide', () => {
  const curve = (amount, wrong) => {
    const param = events()
    articulate(param, 2, 0.39, amount, wrong)
    return param.log
  }
  assert.deepEqual(curve(0, false), [])
  assert.deepEqual(curve(0, true), curve(1, true))
  assert.deepEqual(curve(2, false), curve(1, false))
  const good = curve(0.5, false),
    bad = curve(0.5, true)
  assert.ok(good[0][1] < 0 && good.some((e) => e[1] === 0))
  assert.ok(Math.min(...good.map((e) => e[1])) >= -70)
  assert.ok(bad[0][1] > 100 && bad.at(-1)[1] <= -600)
  for (const points of [good, bad]) {
    assert.equal(points[0][2], 2)
    assert.equal(points.at(-1)[2], 2.39)
    assert.ok(points.every((e, i) => i === 0 || e[2] > points[i - 1][2]))
  }
})

test('continuous strikes move only the future fade and cannot accumulate deferred playback', () => {
  for (const stopAfter of [0, 0.5, 0.6, 0.9, 1.2]) {
    const gain = events(),
      tempo = new Tempo()
    let fade = 0
    for (let i = 0; i < 1000; i++) {
      const now = 1 + i * 0.1
      tempo.hit(now * 1000, stopAfter)
      const end = now + tempo.release / 1000
      gain.log.length = 0
      const previous = fade
      fade = sustainPhrase(gain, now, previous, end, tempo.fade / 1000)
      assert.ok(fade > now)
      if (i) {
        assert.deepEqual(gain.log[0], ['cancel', previous])
        assert.ok(gain.log.slice(1).every((point) => point[2] > now))
        assert.ok(!gain.log.some((point) => point[0] === 'hold'))
      } else assert.deepEqual(gain.log[0], ['hold', now])
      assert.deepEqual(gain.log.at(-1), ['ramp', 0, end])
      assert.equal(gain.log.filter((e) => e.length === 3 && e[1] === 0).length, 1)
      if (i) assert.ok(Math.abs(end - now - (stopAfter || 0.9)) < 1e-6)
    }
  }
})

test('a strike midway through a fade returns from the actual level with a short ramp', () => {
  for (const hold of [true, false]) {
    const gain = events(hold)
    const fade = sustainPhrase(gain, 3, 2.8, 3.9, 0.45)
    assert.equal(fade, 3.9 - 0.45)
    if (hold) assert.deepEqual(gain.log[0], ['hold', 3])
    else
      assert.deepEqual(gain.log.slice(0, 2), [
        ['cancel', 3],
        ['set', 0.42, 3],
      ])
    assert.deepEqual(
      gain.log.find((a) => a[0] === 'ramp'),
      ['ramp', 1, 3.055],
    )
    assert.deepEqual(gain.log.at(-1), ['ramp', 0, 3.9])
  }
})
