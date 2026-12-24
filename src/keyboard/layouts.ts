/** Positions are in 19.05 mm key units, measured from the top left of the switch plate. */
export const boards = [
  {
    id: 'luna',
    name: '星轨 80',
    size: '80%',
    reference: '银色屏显款 · 面包 80',
    detail: '银色中框 · 互动小屏',
  },
  { id: 'dot', name: '圆点 DOT', size: '75%', reference: '洛斐 DOT', detail: '口红色阶 · 圆形键帽' },
  { id: 'ice', name: '冰晶 68', size: '65%', reference: '洛斐透明款', detail: '水晶窄框 · 通透键帽' },
  { id: 'cloud', name: '云朵 75', size: '75%', reference: 'AULA F75', detail: '分组 F 区 · 金属旋钮' },
  { id: 'jet', name: '疾风 60', size: '60%', reference: 'Wooting 60HE v2', detail: '窄边机身 · 织物挂带' },
  { id: 'air', name: '轻羽 Air', size: '75%', reference: 'NuPhy Air75 V3', detail: '矮轴薄壳 · 侧边灯带' },
  {
    id: 'max',
    name: '远航 100',
    size: '100%',
    reference: 'Keychron Q6 Ultra 8K',
    detail: '独立数字区 · 快捷键',
  },
] as const
export type BoardId = (typeof boards)[number]['id']
export type Group = 'base' | 'mod' | 'accent' | 'space'
export type Key = {
  code: string
  label: string
  x: number
  y: number
  w: number
  h: number
  group: Group
  shift?: string
  char?: string
}
export type Layout = {
  id: BoardId
  keys: Key[]
  w: number
  h: number
  margin: number
  corner: number
  knob?: { x: number; y: number }
  light?: { x: number; y: number }
}
type Item = string | [string, number]
const names: Record<string, string> = {
  Escape: 'Esc',
  Backspace: 'Backspace',
  Tab: 'Tab',
  CapsLock: 'Caps',
  Enter: 'Enter',
  ShiftLeft: 'Shift',
  ShiftRight: 'Shift',
  ControlLeft: 'Ctrl',
  ControlRight: 'Ctrl',
  AltLeft: 'Alt',
  AltRight: 'Alt',
  MetaLeft: 'Win',
  MetaRight: 'Win',
  Fn: 'Fn',
  Delete: 'Del',
  Home: 'Home',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  End: 'End',
  Insert: 'Ins',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Space: ' ',
  NumLock: 'Num',
  NumpadDivide: '/',
  NumpadMultiply: '×',
  NumpadSubtract: '−',
  NumpadAdd: '+',
  NumpadDecimal: '.',
  NumpadEnter: 'Enter',
  PrintScreen: 'Prt',
  Pause: 'Pau',
  ScrollLock: 'Scr',
  Macro1: '○',
  Macro2: '△',
  Macro3: '□',
  Macro4: '×',
}
const symbols: Record<string, string> = {
  Backquote: '`~',
  Digit1: '1!',
  Digit2: '2@',
  Digit3: '3#',
  Digit4: '4$',
  Digit5: '5%',
  Digit6: '6^',
  Digit7: '7&',
  Digit8: '8*',
  Digit9: '9(',
  Digit0: '0)',
  Minus: '-_',
  Equal: '=+',
  BracketLeft: '[{',
  BracketRight: ']}',
  Backslash: '\\|',
  Semicolon: ';:',
  Quote: '\'"',
  Comma: ',<',
  Period: '.>',
  Slash: '/?',
}
const letters = (word: string) => [...word].map((c) => 'Key' + c)
const functionKeys = Array.from({ length: 12 }, (_, i) => 'F' + (i + 1))
function keyInfo(code: string) {
  const symbol = symbols[code]
  const letter = code.startsWith('Key')
  const number = /^Numpad\d$/.test(code)
  const label = names[code] ?? (letter || number ? code.slice(-1) : symbol?.[0] || code)
  const fn = /^F\d+$/.test(code)
  const char = letter
    ? label.toLowerCase()
    : (symbol?.[0] ??
      (number || code === 'Space'
        ? label
        : (
            {
              NumpadDivide: '/',
              NumpadMultiply: '*',
              NumpadSubtract: '-',
              NumpadAdd: '+',
              NumpadDecimal: '.',
            } as Record<string, string>
          )[code]))
  const group: Group =
    code === 'Space'
      ? 'space'
      : ['Escape', 'Enter', 'ArrowUp', 'NumpadEnter'].includes(code)
        ? 'accent'
        : letter || number || symbol || (fn && !(+code.slice(1) >= 5 && +code.slice(1) <= 8))
          ? 'base'
          : 'mod'
  return { code, label, group, char, shift: letter ? label : symbol?.[1] }
}

function build(id: BoardId): Layout {
  const small = id === 'jet',
    max = id === 'max',
    air = id === 'air'
  const keys: Key[] = []
  const row = (x: number, y: number, items: Item[], h = 1) => {
    for (const item of items) {
      const [code, w] = typeof item === 'string' ? [item, 1] : item
      keys.push({ ...keyInfo(code), x, y, w, h })
      x += w
    }
  }
  const luna = id === 'luna',
    dots = id === 'dot',
    ice = id === 'ice'
  const offset = small || ice ? 0 : air || dots ? 1 : 1.3
  const w = small ? 15 : luna ? 18.35 : max ? 22.65 : 16
  const opts: Layout = {
    id,
    keys,
    w,
    h: offset + 5,
    margin: luna ? 0.425 : dots ? 0.43 : ice ? 0.235 : small ? 0.19 : air ? 0.22 : max ? 0.32 : 0.31,
    corner: dots ? 0.83 : luna ? 0.54 : ice ? 0.36 : small ? 0.21 : air ? 0.4 : max ? 0.17 : 0.42,
  }
  if (!small && !ice) {
    row(0, 0, ['Escape'])
    if (luna) {
      for (let j = 0; j < 3; j++) row(2 + j * 4.5, 0, functionKeys.slice(j * 4, j * 4 + 4))
      row(15.35, 0, ['Delete', 'PageUp', 'PageDown'])
    } else if (air || dots) {
      row(1, 0, [...functionKeys, 'PrintScreen', 'Insert', 'Delete'])
      if (air) opts.light = { x: 16.09, y: 0.55 }
    } else {
      const start = max ? 1.7 : 1.9
      for (let j = 0; j < 3; j++) row(start + j * 4.26, 0, functionKeys.slice(j * 4, j * 4 + 4))
      opts.knob = { x: max ? 14.8 : 15.45, y: 0.52 }
      if (!max) opts.light = { x: 1.43, y: 0.5 }
    }
  }
  row(0, offset, [
    small || ice ? 'Escape' : 'Backquote',
    ...Object.keys(symbols).slice(1, 13),
    ['Backspace', 2],
  ])
  row(0, offset + 1, [
    ['Tab', 1.5],
    ...letters('QWERTYUIOP'),
    'BracketLeft',
    'BracketRight',
    ['Backslash', 1.5],
  ])
  row(0, offset + 2, [['CapsLock', 1.75], ...letters('ASDFGHJKL'), 'Semicolon', 'Quote', ['Enter', 2.25]])
  row(0, offset + 3, [
    ['ShiftLeft', 2.25],
    ...letters('ZXCVBNM'),
    'Comma',
    'Period',
    'Slash',
    ['ShiftRight', small || max || luna ? 2.75 : 1.75],
  ])
  row(0, offset + 4, [
    ['ControlLeft', 1.25],
    ['MetaLeft', 1.25],
    ['AltLeft', 1.25],
    ['Space', 6.25],
  ])
  if (small || max || luna)
    row(10, offset + 4, [
      ['AltRight', 1.25],
      ['MetaRight', 1.25],
      ['Fn', 1.25],
      ['ControlRight', 1.25],
    ])
  if (luna) {
    row(16.35, offset + 3, ['ArrowUp'])
    row(15.35, offset + 4, ['ArrowLeft', 'ArrowDown', 'ArrowRight'])
  }
  if (!small && !max && !luna) {
    row(
      10,
      offset + 4,
      air || dots || ice
        ? ['AltRight', 'Fn', 'ControlRight']
        : [
            ['Fn', 1.25],
            ['ControlRight', 1.25],
          ],
    )
    row(13, offset + 4, ['ArrowLeft', 'ArrowDown', 'ArrowRight'])
    row(14, offset + 3, ['ArrowUp'])
    const side =
      air || dots ? ['PageUp', 'PageDown', 'Home', 'End'] : ['Delete', 'PageUp', 'PageDown', 'End']
    side.forEach((key, i) => row(15, offset + i, [key]))
  }
  if (max) {
    row(15.3, 0, ['PrintScreen', 'ScrollLock', 'Pause'])
    row(15.3, offset, ['Insert', 'Home', 'PageUp'])
    row(15.3, offset + 1, ['Delete', 'End', 'PageDown'])
    row(16.3, offset + 3, ['ArrowUp'])
    row(15.3, offset + 4, ['ArrowLeft', 'ArrowDown', 'ArrowRight'])
    const x = 18.65
    row(x, 0, ['Macro1', 'Macro2', 'Macro3', 'Macro4'])
    row(x, offset, ['NumLock', 'NumpadDivide', 'NumpadMultiply', 'NumpadSubtract'])
    for (let j = 0; j < 3; j++)
      row(
        x,
        offset + 1 + j,
        [7, 8, 9].map((n) => 'Numpad' + (n - j * 3)),
      )
    row(x, offset + 4, [['Numpad0', 2], 'NumpadDecimal'])
    row(x + 3, offset + 1, ['NumpadAdd'], 2)
    row(x + 3, offset + 3, ['NumpadEnter'], 2)
  }
  return opts
}
export const layouts = Object.fromEntries(boards.map((b) => [b.id, build(b.id)])) as Record<BoardId, Layout>
export const allKeys = new Map(
  Object.values(layouts).flatMap((layout) => layout.keys.map((key) => [key.code, key] as const)),
)
export function findCode(char: string | undefined) {
  if (char === undefined) return
  for (const key of allKeys.values()) if (key.char === char || key.shift === char) return key.code
}
