import type { Config, Lesson } from './session.ts'
import { chinesePieces } from './readings.zh.ts'
import { englishPieces } from './readings.en.ts'

// Original readings for KeyMuse. Use the same article in both exercises so
// switching to the no-punctuation version keeps the reader in the same story.
export type Piece = { title: string; paragraphs: readonly string[] }
export type Reading = {
  title: string
  count: string
  text: string
  ends: number[]
}

function prepare(pieces: readonly Piece[], han: boolean, phrases: boolean): Reading[] {
  return pieces.map(({ title, paragraphs }) => {
    const prose = paragraphs.join(han ? '' : ' ')
    const count = han ? prose.match(/\p{Script=Han}/gu)!.length + ' 字' : prose.split(' ').length + ' 词'
    if (!phrases) return { title, text: prose, count, ends: [] }

    // Typeset a little space after each group. These pauses are visual
    // only, so the spacebar used to confirm a pinyin candidate isn't scored.
    let text = ''
    const ends: number[] = []
    for (const sentence of prose.split(han ? /[。！？]/u : /[.?!]/)) {
      const clauses = sentence
        .split(/[，,]/)
        .map((part) => part.replaceAll('、', '').toLowerCase().trim())
        .filter(Boolean)
      const size = (part: string) => (han ? part.length : part.split(' ').length)
      let left = clauses.reduce((n, c) => n + size(c), 0)
      let length = 0
      for (const clause of clauses) {
        if (!han && text) text += ' '
        text += clause
        length += size(clause)
        left -= size(clause)
        if (!left || (length >= (han ? 11 : 9) && left >= (han ? 8 : 6))) {
          ends.push(text.length - 1)
          length = 0
        }
      }
    }
    return { title, text, count: han ? text.length + ' 字' : count, ends }
  })
}

const chinese = prepare(chinesePieces, true, false)
const zhPhrases = prepare(chinesePieces, true, true)
const sentences = prepare(englishPieces, false, false)
const words = prepare(englishPieces, false, true)

export function readingsFor(lesson: Lesson) {
  switch (lesson) {
    case 'chinese':
      return chinese
    case 'zhPhrases':
      return zhPhrases
    case 'sentences':
      return sentences
    case 'words':
      return words
    default:
      return []
  }
}

export function readingText(config: Config, start = 0) {
  const library = readingsFor(config.lesson)
  if (!library.length) return
  const han = config.lesson === 'chinese' || config.lesson === 'zhPhrases'
  const ends = new Set<number>()
  const chapters: { start: number; index: number }[] = []
  let text = ''
  for (let i = 0; i < (config.duration ? library.length : 1); i++) {
    const index = (start + i) % library.length
    const entry = library[index]
    if (!han && text) text += ' '
    chapters.push({ start: text.length, index })
    for (const end of entry.ends) ends.add(text.length + end)
    text += entry.text
  }
  return { text, chapters, ends, period: text.length + (han ? 0 : 1) }
}
