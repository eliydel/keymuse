import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { markers } from '../src/music/markers.ts'
import { bendRelease, Cadence, noteAt } from '../src/music/phrasing.ts'
import { findLoop } from '../src/music/sustain.ts'
import {
  musicDefaults,
  tracks,
  sourceURL,
  energyFor,
  detectAttacks,
  measureNotes,
} from '../src/music/tracks.ts'

test('every song uses a local MP3 with chronological notes and credits', () => {
  assert.equal(musicDefaults.track, 'clear-waters')
  assert.equal(musicDefaults.mode, 'keys')
  assert.equal(musicDefaults.smooth, true)
  for (const song of tracks) {
    const file = readFileSync(new URL('../public/music/' + song.id + '.mp3', import.meta.url))
    assert.ok(file.length > 400000)
    assert.ok(file.toString('ascii', 0, 3) === 'ID3' || file[0] === 255)
    const notes = markers[song.id]
    assert.ok(notes.length > 40)
    for (let i = 1; i < notes.length; i++) assert.ok(notes[i] - notes[i - 1] > 120)
    const durations = { 'music-box': 63582, heartwarming: 72024, 'clear-waters': 128088 }
    assert.ok(notes.at(-1) + 100 < durations[song.id])
    assert.ok(sourceURL(song.id).includes(song.isrc))
  }
})
test('note windows start at the selected time, leave the next attack untouched, and skip silence', () => {
  const samples = new Float32Array(2300).fill(0.23, 0, 1400)
  const notes = measureNotes(samples, 1000, [100, 321, 500, 1450])
  assert.equal(notes.length, 3)
  assert.deepEqual(
    notes.map((x) => x.offset),
    [0.1, 0.321, 0.5],
  )
  for (let i = 0; i < 2; i++) assert.ok(notes[i].offset + notes[i].duration < notes[i + 1].offset)
  assert.ok(notes.every((n) => n.level > 0 && n.level < 1))
})
test('attack detector handles long rests and rejects empty audio', () => {
  const signal = new Float32Array(32000)
  assert.deepEqual(detectAttacks(signal, 32000), [])
  for (const start of [3200, 12800, 24960]) signal.fill(0.3, start, start + 1100)
  const peaks = detectAttacks(signal, 32000)
  assert.equal(peaks.length, 3)
  assert.ok(peaks.every((time, i) => Math.abs(time - [100, 400, 780][i]) < 25))
})
test('rapid presses blend recorded tails and a pause clears the cadence', () => {
  let strength = energyFor(-Infinity, 3000, 1)
  assert.equal(strength, 0)
  for (let i = 0; i < 8; i++) strength = energyFor(3000 + i * 90, 3090 + i * 90, strength)
  assert.ok(strength > 0.9 && strength <= 1)
  assert.equal(energyFor(3800, 6700, strength), 0)
})

test('four keys in one second start legato, including the boundary', () => {
  const phrase = new Cadence()
  assert.deepEqual(
    [0, 300, 670, 1000].map((t) => phrase.hit(t)),
    [false, false, false, true],
  )
  phrase.reset()
  assert.deepEqual(
    [0, 300, 670, 1001, 1120].map((t) => phrase.hit(t)),
    [false, false, false, false, true],
  )
})

test('legato is discarded at the idle boundary, then requires four fresh keys', () => {
  const phrase = new Cadence()
  for (const t of [0, 185, 345, 525]) phrase.hit(t)
  assert.equal(phrase.hit(715), true)
  assert.equal(phrase.hit(1105), true)
  assert.equal(phrase.hit(2005), false)
  assert.deepEqual(
    [2110, 2280, 2410].map((t) => phrase.hit(t)),
    [false, false, true],
  )
  assert.equal(phrase.hit(4700), false)
  assert.equal(phrase.hit(4750), false)
})

test('resuming after an attack, a rest or a loop uses the correct note', () => {
  const notes = [0.05, 0.3, 0.8, 1.9].map((offset) => ({ offset }))
  assert.deepEqual(
    [0, 0.1, 0.3, 0.799, 0.81, 1.899, 2, 0.05].map((t) => noteAt(notes, t)),
    [0, 0, 1, 1, 2, 2, 3, 0],
  )
})

test('glide preserves the attack, is bounded, and has no automation at zero', () => {
  function automation(amount, soft) {
    const curve = []
    const push = (v, t) => curve.push([v, t])
    bendRelease({ setValueAtTime: push, linearRampToValueAtTime: push }, 2, 0.5, amount, soft)
    return curve
  }
  assert.deepEqual(automation(0, false), [])
  assert.deepEqual(automation(-1, true), [])
  for (const [soft, target] of [
    [true, 45],
    [false, 62],
  ]) {
    const points = automation(0.49, soft)
    assert.deepEqual(points.slice(0, 2), [
      [0, 2],
      [0, 2.115],
    ])
    assert.equal(Math.min(...points.map((p) => p[0])), -0.49 * target)
    assert.ok(points.every((p, i) => !i || points[i - 1][1] < p[1]))
    assert.equal(points.at(-1)[1], 2.5)
    assert.deepEqual(automation(2, soft), automation(1, soft))
  }
})

test('a sustain loop needs enough audio and a matching non-silent release', () => {
  assert.equal(findLoop(new Float32Array(64).fill(0.3), 8000), undefined)
  assert.equal(findLoop(new Float32Array(2200), 8000), undefined)
  const repeated = Float32Array.from({ length: 2200 }, (_, i) => ((i % 53) - 26) / 120)
  const seam = findLoop(repeated, 8000)
  assert.ok(seam && seam.start > seam.windowSize && seam.start < seam.end)
  assert.equal((seam.end - seam.start) % 53, 0)
  assert.ok(seam.similarity > 0.99)
})
