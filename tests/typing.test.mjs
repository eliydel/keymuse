import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  Session,
  cleanText,
  customLimit,
  pendingPinyin,
  nextLesson,
  makeText,
  defaults,
  getPace,
  getAccuracy,
  unitFor,
  rehearsal,
  mistakes,
  durationLabel,
} from '../src/typing/session.ts'
import { readingsFor } from '../src/typing/readings.ts'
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
  for (const lesson of ['words', 'keys', 'zhPhrases', 'chinese', 'sentences']) {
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
  assert.equal(cleanText('星🌙'.repeat(2500)), '星🌙'.repeat(2500))
  assert.equal(Array.from(cleanText('星🌙'.repeat(7000))).length, customLimit)
  const s = create('星🌟 aB')
  s.type('星🌟 ', 0)
  assert.equal(s.typed.length, 3)
  s.type('aB', 1200)
  assert.equal(s.finish(3000).pace, 100)
  assert.equal(unitFor('word 你'), '字/分')
  assert.equal(unitFor('words'), 'WPM')
})
test('Chinese and mixed-language practice keep IME drafts out of the score', () => {
  const s = create('山川与blue')
  assert.ok(pendingPinyin(s, 'shan'))
  assert.ok(pendingPinyin(s, "xi'an"))
  assert.ok(!pendingPinyin(s, '山川'))
  assert.ok(!pendingPinyin(s, '，'))
  s.type('山川与', 1)
  assert.ok(!pendingPinyin(s, 'blue'))
  assert.ok(!pendingPinyin(create('mist'), 'm'))
  assert.equal(s.correct, 3)
})
test('custom texts move to the same language and keep song duration on next set', () => {
  for (const [text, language] of [
    ['山里的信', 'chinese'],
    ['桥上有三辆bus', 'chinese'],
    ['A new day', 'sentences'],
  ]) {
    const s = create(text, 'song')
    const next = new Session({ ...s.config, ...nextLesson(s.config, s.unit) })
    assert.equal(next.unit, s.unit)
    assert.equal(next.config.lesson, language)
    assert.equal(next.config.duration, 'song')
    assert.equal(next.config.custom, text)
  }
})
test('each reading has a full-length and a punctuation-free version with the same words', () => {
  for (const [lesson, phrases, han] of [
    ['chinese', 'zhPhrases', true],
    ['sentences', 'words', false],
  ]) {
    const full = readingsFor(lesson),
      simple = readingsFor(phrases)
    assert.equal(new Set(full.map((x) => x.title)).size, 8)
    for (const [article, entry] of full.entries()) {
      const plain = simple[article]
      assert.equal(entry.title, plain.title)
      assert.ok(
        han
          ? /^[\p{Script=Han}]{400,}$/u.test(plain.text)
          : /^[a-z ]+$/.test(plain.text) && plain.text.split(' ').length >= 250,
      )
      assert.ok(plain.ends.length >= 12)
      assert.equal(plain.ends.at(-1), plain.text.length - 1)
      assert.equal(plain.text, entry.text.toLowerCase().replace(/[，。、！？,.!?]/gu, ''))
      assert.equal(makeText({ ...defaults, lesson, duration: 0, article }), entry.text)
    }
  }
})
test('timed and song practice advance through the library without accidentally switching languages', () => {
  for (const lesson of ['words', 'zhPhrases', 'sentences', 'chinese']) {
    const list = readingsFor(lesson)
    const separator = lesson === 'words' || lesson === 'sentences' ? ' ' : ''
    for (const duration of ['song', 120]) {
      const s = new Session({ ...defaults, lesson, article: 7, duration })
      assert.equal(s.article, 7)
      const text = list
        .slice(7)
        .concat(list.slice(0, 7))
        .map((entry) => entry.text)
        .join(separator)
      assert.equal(s.text.join(''), text)
      s.type(list[7].text + separator, 100)
      assert.equal(s.article, 0)
      s.type(text.slice(list[7].text.length + separator.length) + separator, 1000)
      assert.equal(s.article, 7)
      assert.equal(s.next, list[7].text[0])
      assert.equal(s.correct, text.length + separator.length)
      assert.equal(s.unit, separator ? 'WPM' : '字/分')
    }
  }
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
