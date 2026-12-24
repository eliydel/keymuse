import type { BoardId, Group, Key } from './layouts.ts'

export const themes = [
  {
    id: 'venus',
    name: '甜酷星芒',
    base: '#f7cbdb',
    mod: '#242329',
    accent: '#f191b3',
    space: '#eeb3c9',
    shell: '#c0bfc6',
    ink: '#28212a',
    art: 'nova',
  },
  {
    id: 'lip',
    name: '口红色号',
    base: '#ffafbd',
    mod: '#feb0ca',
    accent: '#f05071',
    space: '#df8a78',
    shell: '#dd856e',
    ink: '#522531',
    art: 'kiss',
  },
  {
    id: 'ice',
    name: '极地冰晶',
    base: '#eff6ff',
    mod: '#d8e8fc',
    accent: '#bbdbff',
    space: '#e4f1ff',
    shell: '#e7edff',
    ink: '#344258',
    art: 'nova',
  },
  {
    id: 'pearl',
    name: '月光银',
    base: '#afbac3',
    mod: '#96a7b4',
    accent: '#92adc2',
    space: '#a7b2bf',
    shell: '#d6dbdf',
    ink: '#303c52',
    art: 'nova',
  },
  {
    id: 'sky',
    name: '晴空蓝',
    base: '#fffcf4',
    mod: '#8dcbff',
    accent: '#ffcb48',
    space: '#83c9ff',
    shell: '#96cfff',
    ink: '#254778',
    art: 'flight',
  },
  {
    id: 'sakura',
    name: '樱花汽水',
    base: '#fff7ef',
    mod: '#ffb8cb',
    accent: '#ff8295',
    space: '#ffc7d6',
    shell: '#ffb5cd',
    ink: '#7d475c',
    art: 'flower',
  },
  {
    id: 'matcha',
    name: '抹茶拿铁',
    base: '#fff7dc',
    mod: '#a5d8af',
    accent: '#f8b853',
    space: '#abdcb7',
    shell: '#79b699',
    ink: '#315749',
    art: 'leaf',
  },
  {
    id: 'grape',
    name: '星云紫',
    base: '#f4efff',
    mod: '#bfb0ff',
    accent: '#ffcc83',
    space: '#b7a0f7',
    shell: '#c1b2f9',
    ink: '#4e4982',
    art: 'stars',
  },
  {
    id: 'latte',
    name: '烤奶布丁',
    base: '#fff1d9',
    mod: '#e5bd9c',
    accent: '#ff9c52',
    space: '#ffdb98',
    shell: '#d69c77',
    ink: '#6d4336',
    art: 'bear',
  },
  {
    id: 'wave',
    name: '深海电波',
    base: '#273561',
    mod: '#475197',
    accent: '#63e5dc',
    space: '#46538c',
    shell: '#2e3773',
    ink: '#edfaff',
    art: 'wave',
  },
  {
    id: 'noir',
    name: '黑曜石',
    base: '#363941',
    mod: '#22252c',
    accent: '#ff7048',
    space: '#363941',
    shell: '#212329',
    ink: '#fff7eb',
    art: 'none',
  },
  {
    id: 'snow',
    name: '初雪',
    base: '#ffffff',
    mod: '#e7ebf4',
    accent: '#c6d7f9',
    space: '#ffffff',
    shell: '#f3f6f8',
    ink: '#4f5f7d',
    art: 'none',
  },
] as const
export const switches = [
  {
    id: 'cream',
    name: '奶油轴',
    recording: 'LEOBOG Hi75 · Reaper',
    color: '#ffcc75',
    feel: '线性 · 温润饱满',
    travel: 0.17,
    profile: [226, 480, 846, 1790],
    gain: 1,
    noise: 0.43,
    tail: 0.086,
  },
  {
    id: 'red',
    name: '红轴',
    recording: 'Cherry MX Red · ABS',
    color: '#ff7174',
    feel: '线性 · 轻快干净',
    travel: 0.18,
    profile: [304, 658, 1235, 2650],
    gain: 0.88,
    noise: 0.59,
    tail: 0.056,
  },
  {
    id: 'brown',
    name: '茶轴',
    recording: 'Cherry MX Brown · PBT',
    color: '#c58b65',
    feel: '段落 · 细腻沙沙',
    travel: 0.16,
    profile: [267, 827, 1643, 3460],
    gain: 0.9,
    noise: 0.81,
    tail: 0.067,
  },
  {
    id: 'blue',
    name: '青轴',
    recording: 'Cherry MX Blue · PBT',
    color: '#48befc',
    feel: '段落 · 清脆咔哒',
    travel: 0.18,
    profile: [437, 1132, 2649, 5730],
    gain: 0.86,
    noise: 1,
    tail: 0.083,
  },
  {
    id: 'silent',
    name: '静音轴',
    recording: 'UHK60 v2 · Silent Pink',
    color: '#bfaaf3',
    feel: '线性 · 低沉柔和',
    travel: 0.15,
    profile: [165, 363, 757, 930],
    gain: 0.43,
    noise: 0.16,
    tail: 0.046,
  },
  {
    id: 'magnet',
    name: '磁轴',
    recording: 'Attack Shark X68 HE',
    color: '#4bdbbe',
    feel: '线性 · 短促利落',
    travel: 0.115,
    profile: [342, 725, 1576, 3660],
    gain: 0.86,
    noise: 0.7,
    tail: 0.043,
  },
] as const
export const scenes = [
  { id: 'plain', name: '雾白', color: '#f6f6f7' },
  { id: 'pink', name: '淡樱', color: '#f8eff2' },
  { id: 'silver', name: '银灰', color: '#e4e7ec' },
  { id: 'cream', name: '暖沙', color: '#f9f4eb' },
  { id: 'lilac', name: '雾紫', color: '#f1eef8' },
  { id: 'night', name: '夜幕', color: '#222228' },
] as const
export const artworks = [
  ['nova', '星轨'],
  ['kiss', '唇印'],
  ['flight', '晴空'],
  ['flower', '樱花'],
  ['leaf', '绿芽'],
  ['stars', '星月'],
  ['bear', '小熊'],
  ['wave', '海浪'],
  ['none', '极简'],
] as const
export const galleryView: View = { pitch: 36, yaw: -8, zoom: 1 }
export const views = [
  { id: 'standard', name: '经典', pitch: 26, yaw: 0 },
  { id: 'overhead', name: '俯视', pitch: 0, yaw: 0 },
  { id: 'side', name: '斜侧', pitch: 46, yaw: -16 },
  { id: 'low', name: '低角度', pitch: 65, yaw: 9 },
  { id: 'bottom', name: '底面', pitch: 162, yaw: 0 },
] as const
export type Theme = (typeof themes)[number]
export type Switch = (typeof switches)[number]
export type View = { pitch: number; yaw: number; zoom: number; panX?: number; panY?: number }
export type ColorGroup = Group | 'shell'
export type Design = {
  board: BoardId
  theme: Theme['id']
  switchId: Switch['id']
  art: (typeof artworks)[number][0]
  finish: 'frost' | 'glass' | 'satin' | 'enamel'
  charm: 'star' | 'heart' | 'moon' | 'none'
  screen: 'cat' | 'speed' | 'orbit' | 'time' | 'photo'
  profile: 'classic' | 'round' | 'flat'
  legend: 'center' | 'corner' | 'off'
  dots: boolean
  scene: (typeof scenes)[number]['id']
  light: 'off' | 'steady' | 'reactive' | 'rainbow'
  lightColor: string
  colors: Partial<Record<ColorGroup, string>>
  paint: Record<string, string>
}
export const initialDesign: Design = {
  board: 'luna',
  theme: 'venus',
  switchId: 'cream',
  art: 'nova',
  profile: 'classic',
  legend: 'center',
  scene: 'plain',
  dots: true,
  light: 'steady',
  lightColor: '#ff79b9',
  finish: 'frost',
  charm: 'star',
  screen: 'orbit',
  colors: {},
  paint: {},
}
export const defaultView: View = { pitch: views[0].pitch, yaw: 0, zoom: 1 }
export const getTheme = (d: Design) => themes.find((t) => t.id === d.theme) ?? themes[0]
export const getSwitch = (d: Design) => switches.find((s) => s.id === d.switchId) ?? switches[0]
export const getScene = (d: Design) => scenes.find((s) => s.id === d.scene) ?? scenes[0]
export const groupColor = (d: Design, k: ColorGroup) => d.colors[k] ?? getTheme(d)[k]
const lipstick = [
  '#ffd6dd',
  '#eb9dba',
  '#ffc7c2',
  '#ad3e61',
  '#e2335e',
  '#FF9188',
  '#efa19f',
  '#f87d99',
  '#c485a5',
  '#ea4e65',
  '#f1d2ec',
  '#ffb5a4',
  '#ffeddd',
  '#d485a7',
  '#ff849f',
  '#ffadc7',
  '#cf4462',
  '#f7ddb4',
  '#ffb6d2',
  '#d54677',
  '#ec739c',
  '#f99883',
  '#fbcbbc',
]
export function colorOf(d: Design, key: Key) {
  const custom = d.paint[key.code] ?? d.colors[key.group]
  if (custom) return custom
  if (d.theme === 'lip' && key.group !== 'space') {
    const base = Math.round(key.y * 9 + key.x * 1.2)
    return lipstick[(base * 5 + Math.floor(key.y) * 3) % lipstick.length]
  }
  if (d.theme === 'venus') {
    if (
      /^(F[1-4]|F9|F10|F11|F12|AltLeft|AltRight|ArrowLeft|ArrowRight|MetaRight|Backquote)$/.test(key.code)
    )
      return '#fff6fa'
    if (/^(PageUp|MetaLeft|ArrowDown|CapsLock|Fn)$/.test(key.code)) return '#ffafd0'
    if (/^(Digit|Minus|Equal)/.test(key.code)) return '#fbebf1'
  }
  return groupColor(d, key.group)
}
export const setTheme = (theme: Theme): Partial<Design> => ({
  theme: theme.id,
  art: theme.art,
  colors: {},
  paint: {},
  legend: theme.id === 'pearl' ? 'corner' : 'center',
  finish:
    theme.id === 'ice' ? 'glass' : theme.id === 'lip' ? 'enamel' : theme.art === 'nova' ? 'frost' : 'satin',
})
export function selectBoard(id: BoardId): Partial<Design> {
  const theme = {
    luna: 'venus',
    dot: 'lip',
    ice: 'ice',
    cloud: 'sakura',
    jet: 'noir',
    air: 'pearl',
    max: 'grape',
  }[id]
  return {
    board: id,
    ...setTheme(themes.find((t) => t.id === theme)!),
    profile: id === 'air' ? 'flat' : 'classic',
    legend: id === 'air' ? 'corner' : 'center',
    charm: id === 'luna' ? 'star' : 'none',
    light: id === 'luna' || id === 'ice' ? 'steady' : 'off',
    lightColor: id === 'ice' ? '#81cfff' : '#ff79b9',
  }
}
export const colorParts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
export function mix(a: string, b: string, f: number) {
  const target = colorParts(b)
  return (
    '#' +
    colorParts(a)
      .map((c, i) =>
        Math.round(c + (target[i] - c) * f)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
export function isDark(hex: string) {
  const [r, g, b] = colorParts(hex)
  return r * 0.299 + g * 0.587 + b * 0.114 < 139
}
export function ink(d: Design, color: string) {
  if (
    d.theme === 'pearl' &&
    d.legend === 'corner' &&
    !Object.values(d.colors).includes(color) &&
    !Object.values(d.paint).includes(color)
  )
    return '#faffff'
  if (d.theme === 'venus' && isDark(color)) return '#ffcee4'
  const normal = getTheme(d).ink
  if (isDark(normal) !== isDark(color)) return normal
  return isDark(color) ? '#f6fbff' : '#293753'
}
export const swatches = [
  '#fffcf4',
  '#ffdae9',
  '#ff94bf',
  '#ff5a90',
  '#cf688a',
  '#b4a2ff',
  '#a6dcff',
  '#689af5',
  '#a5db9b',
  '#ffd563',
  '#bfbdca',
  '#302834',
]
