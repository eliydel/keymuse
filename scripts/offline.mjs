import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = join(root, 'dist')
const mime = {
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
}
function url(file) {
  const type = mime[extname(file)]
  assert(type, 'Missing media type for ' + file)
  return 'data:' + type + ';base64,' + readFileSync(file).toString('base64')
}
const text = (file) => readFileSync(file, 'utf8')
const assets = { 'wing.svg': url(join(dist, 'wing.svg')) }
for (const file of readdirSync(join(dist, 'previews'))) {
  if (!/\.(png|webp)$/.test(file)) continue
  assets['previews/' + file] = url(join(dist, 'previews', file))
}
assert(Object.keys(assets).length >= 8, 'A keyboard preview is missing')

const music = readdirSync(join(dist, 'music')).filter((f) => f.endsWith('.mp3'))
assert.equal(music.length, 3, 'The three licensed recordings must be present')
for (const file of music) assets['music/' + file] = url(join(dist, 'music', file))

const licenses = [
  'react',
  'react-dom',
  'scheduler',
  'three',
  'lucide-react',
  '@fontsource-variable/geist-mono',
  '@fontsource-variable/manrope',
  '@fontsource-variable/nunito',
].map((pkg) => {
  const base = join(root, 'node_modules', pkg)
  return (
    pkg + ' ' + JSON.parse(text(join(base, 'package.json'))).version + '\n\n' + text(join(base, 'LICENSE'))
  )
})
licenses.push('Noto Sans SC (subset)\n\n' + text(join(dist, 'fonts', 'OFL-NotoSansSC.txt')))
licenses.push(
  [
    'Music Box Theme, Clear Waters, Heartwarming by Kevin MacLeod (incompetech.com)',
    'Licensed under Creative Commons Attribution 4.0 https://creativecommons.org/licenses/by/4.0/',
    'Originals https://incompetech.com/music/royalty-free/',
    'Changes include mono mixdown, normalisation, MP3 transcoding and excerpt playback.',
    'The interactive mode adds sustain, a pitch glide on note releases and stereo ambience.',
  ].join('\n'),
)
const notice = licenses.join('\n\n' + '-'.repeat(64) + '\n\n')
writeFileSync(join(dist, 'THIRD-PARTY-NOTICES.txt'), notice)

let single = text(join(dist, 'index.html'))
let js = 0,
  css = 0
const embed = (code) => code.replace(/<\/script/gi, '<\\/script')
single = single.replace(/href="\.\/wing\.svg"/, () => 'href="' + assets['wing.svg'] + '"')
single = single.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, path) => {
  css++
  const file = resolve(dist, path)
  const body = text(file).replace(/url\((["']?)([^"')]+)\1\)/g, (rule, quote, src) => {
    if (src.startsWith('data:')) return rule
    return 'url("' + url(resolve(dirname(file), src)) + '")'
  })
  return '<style>' + body + '</style>'
})
single = single.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, path) => {
  js++
  const body = text(resolve(dist, path))
  return (
    '<script type="application/json" id="keymuse-assets">' +
    JSON.stringify(assets) +
    '</script>\n' +
    '<script type="module">' +
    embed(body) +
    '</script>'
  )
})
assert.equal(js, 1, 'The offline build requires a single JS entry')
assert.equal(css, 1, 'Missing stylesheet')
assert.equal(
  readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.js')).length,
  1,
  'Check for additional chunks before distributing offline',
)
assert(!/<(?:link|script)[^>]*(?:src|href)="(?!data:)/i.test(single), 'Unresolved file dependency')
single = single.replace(
  '</body>',
  () => '<script type="text/plain" id="third-party-notices">' + embed(notice) + '</script>\n</body>',
)
writeFileSync(join(root, 'KeyMuse.html'), single)
console.log(
  'KeyMuse.html  ' + (Buffer.byteLength(single) / 1024 / 1024).toFixed(2) + ' MiB, self-contained',
)
