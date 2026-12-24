import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { switches } from '../src/keyboard/design.ts'
import { allKeys } from '../src/keyboard/layouts.ts'
import { chooseSample, KeySound } from '../src/keyboard/sound.ts'
import bank from '../src/keyboard/samples.json' with { type: 'json' }

const wav = readFileSync(new URL('../public/switches/keys.wav', import.meta.url))
const { sampleRate, voices } = bank

test('switch WAV, key map and six recording credits are complete', () => {
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
  assert.equal(wav.readUInt16LE(20), 1)
  assert.equal(wav.readUInt16LE(22), 1)
  assert.equal(wav.readUInt32LE(24), sampleRate)
  assert.equal(wav.readUInt16LE(34), 16)
  assert.equal(wav.toString('ascii', 36, 40), 'data')
  const credits = readFileSync(new URL('../public/switches/CREDITS.txt', import.meta.url), 'utf8')
  for (const text of ['Mechvibes', 'Josh Comeau', 'Yaman', 'CC BY 4.0', 'MIT License'])
    assert.ok(credits.includes(text))
  assert.deepEqual(Object.keys(voices).sort(), switches.map((s) => s.id).sort())
  let cursor = 0
  const avg = {}
  for (const [id, groups] of Object.entries(voices)) {
    const levels = []
    for (const [start, up, end] of Object.values(groups)
      .flat()
      .sort((a, b) => a[0] - b[0])) {
      assert.equal(start, cursor)
      const measure = (a, b) => {
        assert.ok((b - a) / sampleRate > 0.012 && (b - a) / sampleRate < 0.2)
        let energy = 0
        for (let i = a; i < b; i++) {
          const x = wav.readInt16LE(44 + i * 2)
          assert.ok(Math.abs(x) < 28000)
          energy += (x / 32768) ** 2
        }
        assert.ok(energy > 0.03)
        assert.ok(Math.abs(wav.readInt16LE(44 + a * 2)) <= 1)
        assert.equal(wav.readInt16LE(44 + (b - 1) * 2), 0)
        return energy
      }
      const impact = measure(start, up)
      assert.ok(impact > measure(up, end), id + ' ' + start)
      levels.push(impact)
      cursor = end
    }
    avg[id] = levels.reduce((a, b) => a + b) / levels.length
  }
  assert.equal(44 + cursor * 2, wav.length)
  assert.ok(avg.silent < Math.min(avg.blue, avg.brown, avg.cream, avg.red, avg.magnet) / 4)
})

test('all physical keys have a valid press and release, with dedicated space and modifier sounds', () => {
  for (const { id, recording } of switches) {
    assert.ok(recording)
    const chosen = new Set()
    for (const code of allKeys.keys()) {
      const { start, up, end } = chooseSample(id, code, 7)
      assert.ok(start >= 0 && start < up && up < end)
      if (code.startsWith('Key')) {
        for (let t = 0; t < 10; t++) chosen.add(chooseSample(id, code, t).start)
      }
    }
    assert.ok(chosen.size >= 6)
    const space = chooseSample(id, 'Space', 0)
    const enter = chooseSample(id, 'Enter', 0)
    assert.ok(!chosen.has(space.start) && !chosen.has(enter.start))
    assert.notDeepEqual(space, enter)
    assert.deepEqual(chooseSample(id, 'NumpadEnter', 0), enter)
  }
})

function soundFixture(t) {
  const events = []
  const ctx = Object.assign(new EventTarget(), {
    state: 'running',
    currentTime: 0,
    sampleRate: 48000,
    createGain() {
      return {
        gain: {
          setValueAtTime(v) {
            this.value = v
          },
          setTargetAtTime(v) {
            this.value = v
          },
        },
        connect() {},
      }
    },
    createBufferSource() {
      return {
        playbackRate: {},
        connect(bus) {
          this.bus = bus
        },
        disconnect() {},
        start(when, offset, duration) {
          Object.assign(this, { when, offset, duration })
          events.push(this)
        },
        stop() {
          this.stopped = true
        },
      }
    },
    resume() {},
  })
  const samples = { sampleRate, length: (wav.length - 44) / 2 }
  globalThis.AudioContext = class {
    constructor() {
      return ctx
    }
  }
  globalThis.OfflineAudioContext = class {
    async decodeAudioData() {
      return samples
    }
  }
  t.after(() => {
    delete globalThis.AudioContext
    delete globalThis.OfflineAudioContext
  })
  const sound = new KeySound()
  return { ctx, sound, events, samples }
}

test('overlapping keys keep their own registered release, without late hits or muted tails', async (t) => {
  const { ctx, sound, events, samples } = soundFixture(t)
  await sound.prepare('data:audio/wav;base64,' + wav.toString('base64'))
  const sw = switches[0]
  sound.setVolume(0.8, false, 0.4)
  sound.play(sw, 'KeyA')
  ctx.currentTime = 0.039
  sound.play(sw, 'KeyM')
  ctx.currentTime = 0.42
  sound.play(sw, 'KeyA', true)
  assert.equal(events.length, 3)
  assert.ok(events.every((e) => e.buffer === samples))
  assert.equal(events[2].when, 0.42)
  assert.equal(events[2].playbackRate.value, events[0].playbackRate.value)
  assert.equal(
    Math.round(events[2].offset * sampleRate),
    Math.round((events[0].offset + events[0].duration) * sampleRate),
  )
  assert.equal(events[0].bus.gain.value, 0.4)
  sound.preview(switches[3])
  assert.ok(events.slice(0, 3).every((e) => e.stopped))
  assert.equal(events.length, 13)
  assert.equal(events.at(-1).bus.gain.value, 0.8)
  sound.tap(sw, 'Space')
  assert.ok(events.slice(3, 13).every((e) => e.stopped))
  assert.equal(events.length, 15)
  sound.setVolume(0.8, true)
  sound.play(sw, 'KeyA')
  sound.play(sw, 'KeyM', true)
  sound.preview(sw)
  assert.equal(events.length, 15)
  assert.ok(events.every((e) => e.stopped))
  sound.setVolume(0.8, false)
  sound.play(sw, 'KeyM', true)
  sound.play(sw, 'KeyA', false, performance.now() - 150)
  sound.play(sw, 'KeyA', true)
  assert.equal(events.length, 15)
})

test('fast taps during device startup produce only the last fresh press and release', async (t) => {
  const { ctx, sound, events } = soundFixture(t)
  await sound.prepare('data:audio/wav;base64,AAAA')
  ctx.state = 'suspended'
  for (const code of ['KeyK', 'KeyM', 'Space']) {
    sound.play(switches[1], code)
    sound.play(switches[1], code, true)
  }
  assert.equal(events.length, 0)
  ctx.state = 'running'
  ctx.dispatchEvent(new Event('statechange'))
  assert.equal(events.length, 2)
  const space = chooseSample('red', 'Space', 0)
  assert.equal(Math.round(events[0].offset * sampleRate), space.start)
  assert.equal(Math.round(events[1].offset * sampleRate), space.up)
  assert.ok(events[1].when > events[0].when)
})
