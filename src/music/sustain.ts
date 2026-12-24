import type { Slice } from './tracks.ts'

/** Find two matching places in a recorded decay. Replaying the intervening
 * vibrations extends a short isolated note without playing the next one.
 * Matching both the samples and their slopes helps avoid clicks at the join. */
export function findLoop(wave: Float32Array, rate: number) {
  if (wave.length < rate * 0.118) return
  const end = Math.floor(wave.length * 0.89)
  const windowSize = Math.min(Math.floor(rate * 0.027), Math.floor(end * 0.18))
  const first = Math.max(Math.floor(rate * 0.062) + windowSize, Math.floor(end * 0.365))
  const last = end - Math.max(Math.floor(rate * 0.042), windowSize * 2)
  if (last <= first) return
  const right = end - windowSize
  let power = 0
  for (let j = 0; j < windowSize; j += 4) power += wave[right + j] ** 2
  if (power < 0.000006 * windowSize) return
  let best = -1
  let start = 0
  for (let s = first; s <= last; s++) {
    let energy = 0,
      corr = 0
    const head = s - windowSize
    for (let i = 0; i < windowSize; i += 4) {
      const y = wave[head + i]
      energy += y * y
      corr += y * wave[right + i]
    }
    const similarity = (2 * corr) / (energy + power)
    if (similarity > best) {
      best = similarity
      start = s
    }
  }
  if (best < 0.59) return
  return { start, end, windowSize, similarity: best }
}

export function extendNote(ctx: AudioContext, record: AudioBuffer, note: Slice) {
  const rate = record.sampleRate
  const first = Math.round(note.offset * rate)
  const last = Math.min(record.length, first + Math.floor(Math.min(0.49, note.duration - 0.006) * rate))
  const section = record.getChannelData(0).subarray(first, last)
  const seam = findLoop(section, rate)
  if (!seam) return
  const { start, end, windowSize } = seam
  const buffer = ctx.createBuffer(record.numberOfChannels, end, rate)
  for (let n = 0; n < record.numberOfChannels; n++) {
    const output = buffer.getChannelData(n)
    const input = record.getChannelData(n).subarray(first, last)
    output.set(input.subarray(0, end))
    for (let j = 0; j < windowSize; j++) {
      const weight = 0.5 - 0.5 * Math.cos((Math.PI * j) / (windowSize - 1))
      output[end - windowSize + j] =
        (1 - weight) * input[end - windowSize + j] + weight * input[start - windowSize + j]
    }
  }
  return { buffer, loopStart: start / rate, loopEnd: end / rate }
}
