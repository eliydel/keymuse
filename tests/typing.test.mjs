import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  Session,
  cleanText,
  makeText,
  defaults,
  getPace,
  getAccuracy,
  unitFor,
  rehearsal,
  mistakes,
  durationLabel,
} from '../src/typing/session.ts'
const create = (custom, duration = 0) => new Session({ lesson: 'custom', custom, duration })
test('one song is driven by audio, with repeatable custom prompts and no timer limit', () => {
  for (const [text, join] of [
    ['light', ' '],
    ['琴声', ''],
  ]) {
    const s = create(text, 'song')
    const passage = (text + join).repeat(1000)
    s.type(passage, 0)
    assert.equal(s.correct, passage.length)
    assert.equal(s.next, text[0])
    assert.equal(s.expired(610000), false)
    assert.equal(s.finish(612000).seconds, 612)
  }
})
test('practice starts on a character and ignores paused time and keys', () => {
  const s = create('abcdefgh', 15)
  assert.equal(s.elapsed(30000), 0)
  s.type('', 29000)
  assert.equal(s.state, 'ready')
  s.type('a', 30000)
  s.pause(34750)
  assert.equal(s.elapsed(98000), 4750)
  s.type('b', 98010)
  s.backspace()
  assert.equal(s.next, 'b')
  s.resume(100000)
  assert.equal(s.expired(110249), false)
  assert.equal(s.expired(110250), true)
  s.type('c', 110250)
  const r = s.finish(115000)
  assert.equal(r.seconds, 15)
  assert.equal(r.attempts, 1)
  assert.equal(s.finish(115001), undefined)
})
test('backspace updates net correct count while keeping the accuracy history', () => {
  const s = create('abc')
  s.type('ax', 0)
  s.backspace()
  assert.equal(s.correct, 1)
  s.type('b', 500)
  s.backspace()
  assert.equal(s.correct, 1)
  s.type('bcd', 1000)
  assert.equal(s.next, undefined)
  const r = s.finish(1500)
  assert.deepEqual([r.attempts, r.hits, r.correct, r.accuracy, r.bestStreak], [5, 4, 3, 80, 2])
  assert.deepEqual(r.missed, { b: 1 })
  s.type('a', 3000)
  s.backspace()
  assert.equal(s.correct, 3)
})
test('strict errors stay in place, show feedback and are recorded once each', () => {
  const s = create('豆浆、面包')
  s.type('豆豆', 25, true)
  assert.equal(s.next, '浆')
  assert.equal(s.rejected, true)
  s.backspace()
  assert.equal(s.rejected, false)
  assert.equal(s.correct, 1)
  s.type('汁浆、米面包', 1300, true)
  const r = s.finish(5000)
  assert.equal(r.unit, '字/分')
  assert.equal(r.correct, 5)
  assert.deepEqual(mistakes(r), [
    ['浆', 2],
    ['面', 1],
  ])
  assert.ok(rehearsal(r).startsWith('浆面 面浆'))
})
test('words, drills and stories can be retried, shuffled or limited to one passage', () => {
  for (const lesson of ['words', 'keys', 'chinese', 'sentences']) {
    const cfg = { ...defaults, lesson, duration: 0 }
    const first = makeText(cfg)
    assert.ok(first.length > 18)
    assert.equal(first, makeText(cfg))
    assert.notEqual(first, makeText(cfg, 1))
    assert.ok(makeText({ ...cfg, duration: 120 }).length > first.length)
  }
  assert.equal(makeText(defaults).split(' ')[0], 'light')
})
test('custom text accepts Unicode and mixed languages, normalises spaces and counts code points', () => {
  assert.equal(cleanText('  清\t晨   à\n 🌷\u200b'), '清 晨 à 🌷')
  assert.equal(Array.from(cleanText('星🌙'.repeat(2500))).length, 1800)
  const s = create('星🌟 aB')
  s.type('星🌟 ', 0)
  assert.equal(s.typed.length, 3)
  s.type('aB', 1200)
  assert.equal(s.finish(3000).pace, 100)
  assert.equal(unitFor('word 你'), '字/分')
  assert.equal(unitFor('words'), 'WPM')
})
test('speed uses groups of five for English and individual characters for Chinese', () => {
  assert.equal(getPace(250, 60000, 'WPM'), 50)
  assert.equal(getPace(50, 30000, '字/分'), 100)
  assert.equal(getAccuracy(0, 0), 100)
  assert.equal(getAccuracy(2, 3), 67)
  assert.equal(durationLabel(0.02), '< 1')
  assert.equal(durationLabel(14.95), '15')
  assert.equal(create('x').finish(60), undefined)
  assert.ok(rehearsal({ missed: { ' ': 5 } }).includes(' '))
})
