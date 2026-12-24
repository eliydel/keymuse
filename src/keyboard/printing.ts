import { colorOf, ink, mix, type Design } from './design.ts'
import type { Key } from './layouts.ts'
type Ctx = CanvasRenderingContext2D
const tau = Math.PI * 2
function dot(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
  ctx.fill()
}
function path(ctx: Ctx, d: string, fill?: string, stroke?: string, width = 2) {
  const p = new Path2D(d)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill(p)
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke(p)
  }
}
function sparkle(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(r, r)
  path(ctx, 'M0 -1 Q0 0 0.83 0 Q0 0 0 1 Q0 0 -0.83 0 Q0 0 0 -1Z', color)
  ctx.restore()
}
function sprig(ctx: Ctx, color: string) {
  path(ctx, 'M0 27 Q2 -9 -29 -18 Q-29 8 -1 9 M-1 13 Q3 -28 30 -26 Q33 1 1 5', color)
}
function flower(ctx: Ctx, color: string, middle: string) {
  ctx.save()
  for (let i = 0; i < 5; i++) {
    path(ctx, 'M0 3 Q-25 -19 -6 -31 L0 -27 L6 -31 Q25 -19 0 3', color)
    ctx.rotate(tau / 5)
  }
  dot(ctx, 0, 0, 6, middle)
  ctx.restore()
}
function cloud(ctx: Ctx, x: number, y: number, s: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  path(ctx, 'M-45 0 Q-49 -17 -33 -20 Q-30 -34 -11 -32 C0 -59 41 -50 42 -21 Q66 -19 62 0 Z', color)
  ctx.restore()
}
function face(ctx: Ctx, ink: string) {
  dot(ctx, -7, -1, 2.7, ink)
  dot(ctx, 7, -1, 2.7, ink)
  path(ctx, 'M-4 5 Q0 10 4 5', undefined, ink, 2.7)
}
function heart(ctx: Ctx, c: string, outline?: string) {
  path(
    ctx,
    'M0 25 C-6 19 -30 3 -30 -11 A16 16 0 0 1 0 -18 A16 16 0 0 1 30 -11 C30 3 6 19 0 25Z',
    c,
    outline,
    2.1,
  )
}
function star(ctx: Ctx, c: string, r = 1) {
  ctx.save()
  ctx.scale(r, r)
  path(ctx, 'M0 -32 L10 -11 L33 -9 L16 7 L21 30 L0 18 L-21 30 L-16 7 L-33 -9 L-10 -11 Z', c)
  ctx.restore()
}
function orbit(ctx: Ctx, c: string, center: 'heart' | 'star' | 'twinkle' = 'twinkle') {
  ctx.save()
  ctx.rotate(-0.31)
  ctx.beginPath()
  ctx.ellipse(0, 1, 40, 11, 0, 0, tau)
  ctx.strokeStyle = c
  ctx.lineWidth = 2.8
  ctx.stroke()
  ctx.rotate(0.31)
  if (center === 'heart') {
    ctx.scale(0.77, 0.77)
    heart(ctx, c)
  } else if (center === 'star') star(ctx, c, 0.81)
  else {
    ctx.scale(1.22, 1)
    sparkle(ctx, 0, 0, 34, c)
    sparkle(ctx, 17, -19, 11, c)
  }
  ctx.restore()
}
function emblem(ctx: Ctx, art: Design['art'], ink: string) {
  switch (art) {
    case 'nova':
      orbit(ctx, ink, 'star')
      break
    case 'kiss':
      path(ctx, 'M-35 0 Q-9 -24 0 -13 Q10 -24 35 0 Q0 38 -35 0', ink)
      path(ctx, 'M-29 0 Q-14 -4 0 0 Q12 -4 29 0 Q0 5 -29 0', '#ffd5cb')
      break
    case 'flower':
      flower(ctx, '#fff9ef', '#ffab55')
      break
    case 'leaf':
      sprig(ctx, '#446950')
      break
    case 'stars':
      path(ctx, 'M-5 -25 Q-18 13 24 9 A25 25 0 1 1 -5 -25', ink)
      sparkle(ctx, 14, -15, 14, ink)
      break
    case 'bear':
      dot(ctx, -18, -16, 10, ink)
      dot(ctx, 18, -16, 10, ink)
      dot(ctx, 0, 1, 23, ink)
      face(ctx, '#ffefcf')
      break
    case 'wave':
      path(
        ctx,
        'M-28 8 C-18 -20 12 -37 24 -11 C10 -18 4 2 26 8 M-29 14 Q-14 3 -2 14 T27 13',
        undefined,
        ink,
        5,
      )
      break
    default:
      for (let i = 0; i < 8; i++) {
        path(ctx, 'M0 -25 L0 -30', undefined, ink, 4.3)
        ctx.rotate(tau / 8)
      }
      path(ctx, 'M-18 0 a18 18 0 1 1 36 0 a18 18 0 1 1 -36 0', '#ffe781', ink, 3.7)
      face(ctx, ink)
  }
}
function plane(ctx: Ctx) {
  const edge = '#354d70'
  ctx.save()
  ctx.rotate(-0.23)
  path(ctx, 'M-6 -6 L-18 -26 Q-15 -33 -6 -27 L17 -8', '#ffc643', edge, 2.8)
  path(ctx, 'M2 -5 Q9 -22 22 -10 L29 0 Z', '#f9fdff', edge, 2.5)
  path(
    ctx,
    'M-35 -3 L-44 -17 Q-40 -22 -34 -20 L-21 -8 L17 -8 Q32 -7 34 1 C28 17 -31 10 -40 1 Z',
    '#ffba24',
    edge,
    3.2,
  )
  path(ctx, 'M-33 -2 L10 -2 L16 2 L-31 2 Z', '#fff6bd')
  path(ctx, 'M6 3 L-17 22 Q-12 28 -4 26 L23 4', '#ffca42', edge, 3)
  path(ctx, 'M26 -6 L26 7 M34 0 L39 0 M39 -14 L39 14', undefined, edge, 3.7)
  dot(ctx, 39, 0, 4, '#ff6133')
  path(ctx, 'M-41 -17 L-36 -9 L-26 -9 L-34 -18Z', '#ff7553')
  ctx.restore()
}
function spaceArt(ctx: Ctx, w: number, d: Design, ink: string) {
  const art = d.art
  const side = w / 2
  if (art === 'none') {
    path(ctx, 'M-24 0 H24', undefined, ink, 3.8)
    return
  }
  if (art === 'nova') {
    ctx.save()
    for (const dir of [-1, 1]) {
      ctx.save()
      ctx.scale(dir, 1)
      const x = side
      ctx.translate(x * 0.65, 0)
      // Crossed filaments and twin stars printed on each end of the space bar.
      const edge = x * 0.265,
        far = -x * 0.445
      ctx.beginPath()
      ctx.moveTo(far, 0)
      ctx.bezierCurveTo(0, -6, 16, 22, edge, 6)
      ctx.moveTo(far, 0)
      ctx.bezierCurveTo(0, 5, 14, -21, edge, -6)
      ctx.lineWidth = 2
      ctx.strokeStyle = ink
      ctx.stroke()
      ctx.rotate(0.16)
      sparkle(ctx, -x * 0.18, 0, 24, ink)
      sparkle(ctx, x * 0.12, -7, 13, ink)
      sparkle(ctx, x * 0.21, -17, 6, ink)
      dot(ctx, -x * 0.32, 12, 3, ink)
      ctx.restore()
    }
    ctx.scale(1.48, 1.07)
    ctx.rotate(0.08)
    orbit(ctx, ink, d.theme === 'pearl' ? 'twinkle' : 'heart')
    sparkle(ctx, 47, -15, 11, 'white')
    sparkle(ctx, -43, 16, 8, 'white')
    ctx.restore()
  } else if (art === 'kiss') {
    ctx.save()
    ctx.fillStyle = '#fff1de'
    ctx.font = 'italic 600 41px Georgia, serif'
    ctx.fillText('Rouge', 0, 1)
    sparkle(ctx, -109, 0, 14, '#fff4ee')
    sparkle(ctx, 109, 0, 14, '#fff4ee')
    ctx.restore()
  } else if (art === 'flight') {
    for (const dir of [-1, 1]) {
      ctx.save()
      ctx.scale(dir, 1)
      cloud(ctx, -side + 28, 63, 2.05, '#c2e7ff')
      cloud(ctx, -side + 116, 69, 1.47, '#d3efff')
      cloud(ctx, -side + 42, 65, 1.8, '#fffef5')
      cloud(ctx, -side + 121, 67, 1.2, '#fffcf3')
      cloud(ctx, -side + 172, 71, 0.85, '#fffefc')
      cloud(ctx, -side + 158, -7, 0.52, '#f9feff')
      sparkle(ctx, -side + 96, -16, 11, '#f7ffff')
      sparkle(ctx, -103, -23, 10, '#fff7b9')
      sparkle(ctx, -side + 215, 24, 9, '#fff')
      ctx.restore()
    }
    ctx.save()
    ctx.setLineDash([7, 9])
    path(
      ctx,
      'M-210 26 C-162 7 -158 37 -129 17 S-150 -24 -146 7 C-142 36 -86 1 -35 6',
      undefined,
      '#fffcf3',
      4.3,
    )
    ctx.restore()
    sparkle(ctx, 68, 11, 14, '#fffbc3')
    sparkle(ctx, 83, -10, 7, '#fff')
    plane(ctx)
  } else {
    for (let i = 1; i <= 5; i++) {
      const x = (i * w) / 11.1
      for (const dir of [-1, 1]) {
        ctx.save()
        ctx.translate(dir * x, Math.sin(i * 6.8 * dir) * 29)
        ctx.rotate(i * 0.85 * dir)
        ctx.scale(0.35 + (i % 3) * 0.23, 0.35 + (i % 3) * 0.23)
        if (art === 'flower') flower(ctx, '#fff9f3', '#ffa062')
        else if (art === 'leaf') sprig(ctx, i % 2 ? '#599772' : '#ffffdb')
        else sparkle(ctx, 0, 0, 22, '#fffbdb')
        ctx.restore()
      }
    }
    emblem(ctx, art, ink)
  }
}

export function printKey(ctx: Ctx, k: Key, d: Design, width: number, height: number) {
  const fg = ink(d, colorOf(d, k))
  const w = (width / height) * 100
  ctx.save()
  ctx.translate(width / 2, height / 2)
  ctx.scale(height / 100, height / 100)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = fg
  function text(value: string, size: number, x = 0, y = 1, weight = 700) {
    ctx.font = weight + ' ' + size + 'px "Nunito Variable", "Segoe UI", Arial, sans-serif'
    ctx.fillText(value, x, y)
  }
  const moonlight = d.theme === 'pearl' && d.legend === 'corner' && d.art === 'nova'
  if (moonlight && fg === '#faffff') {
    ctx.shadowColor = '#374356c2'
    ctx.shadowBlur = height * 0.035
    ctx.shadowOffsetY = height * 0.011
  }
  if (k.code === 'Escape' && d.art !== 'none') {
    emblem(ctx, d.art, fg)
  } else if (k.code === 'Space') {
    spaceArt(ctx, w, d, fg)
  } else if (d.legend !== 'off') {
    const corner = d.legend === 'corner'
    if (moonlight && k.code.startsWith('Arrow')) {
      const a = (
        { ArrowLeft: -0.48, ArrowRight: 0.48, ArrowDown: 0, ArrowUp: Math.PI / 2 } as Record<string, number>
      )[k.code]
      ctx.save()
      ctx.rotate(a)
      ctx.beginPath()
      ctx.ellipse(0, 2, 34, 13, 0, 0, tau)
      ctx.lineWidth = 3.8
      ctx.strokeStyle = fg
      ctx.stroke()
      ctx.restore()
      sparkle(ctx, 0, 0, 34, fg)
      if (k.code !== 'ArrowDown') sparkle(ctx, 17, -14, 14, fg)
    } else if (moonlight && (k.code === 'Backspace' || k.code === 'Enter' || k.code.startsWith('Shift'))) {
      const size = k.code === 'Backspace' ? 22 : 24
      ctx.textAlign = 'left'
      text(k.label, size, -w / 2 + 22, -17, 850)
      ctx.translate(w * 0.21, 6)
      ctx.scale(0.83, 0.83)
      if (k.code === 'Backspace') orbit(ctx, fg)
      else {
        sparkle(ctx, 0, 0, 31, fg)
        path(ctx, 'M-74 0 H-21 M21 0 H50 M-20 -20 L-12 -12 M20 20 L12 12', undefined, fg, 3)
      }
    } else if (moonlight && k.code.startsWith('Meta')) {
      orbit(ctx, fg)
    } else if (moonlight && k.h === 1 && !k.code.startsWith('Key') && !k.shift) {
      ctx.textAlign = 'left'
      const fs = k.label.length >= 4 && k.w === 1 ? 23 : k.label.length >= 3 ? 25 : 30
      text(k.label, fs, -w / 2 + 14, -14, 870)
      if (k.code.startsWith('Control') || k.code.startsWith('Alt')) {
        ctx.translate(11, 14)
        ctx.scale(0.59, 0.59)
        orbit(ctx, fg, 'star')
      }
    } else if (d.art === 'nova' && k.code === 'MetaLeft') {
      heart(ctx, fg)
    } else if (d.art === 'nova' && k.code === 'MetaRight') {
      star(ctx, fg, 0.74)
    } else if (d.art === 'nova' && k.code === 'Backspace') {
      path(ctx, 'M-48 0 H-1 M-34 -13 L-48 0 L-34 13', undefined, fg, 5)
      ctx.translate(33, 0)
      ctx.scale(0.8, 0.8)
      orbit(ctx, fg)
    } else if (d.art === 'nova' && k.code === 'Enter') {
      text('Enter', 30, -36, 1, 740)
      ctx.translate(55, 0)
      ctx.scale(0.82, 0.82)
      orbit(ctx, fg, 'star')
    } else if (d.art === 'nova' && k.code.startsWith('Arrow')) {
      ctx.rotate(
        (
          { ArrowLeft: Math.PI, ArrowRight: 0, ArrowDown: Math.PI / 2, ArrowUp: -Math.PI / 2 } as Record<
            string,
            number
          >
        )[k.code],
      )
      path(ctx, 'M-22 0 H22 M8 -14 L22 0 L8 14', undefined, fg, 5.4)
      sparkle(ctx, -14, -1, 12, fg)
    } else if (k.code.startsWith('Arrow')) {
      ctx.rotate(
        (
          { ArrowLeft: Math.PI, ArrowRight: 0, ArrowDown: Math.PI / 2, ArrowUp: -Math.PI / 2 } as Record<
            string,
            number
          >
        )[k.code],
      )
      path(ctx, 'M-18 0 H18 M3 -15 L18 0 L3 15', undefined, fg, 6.8)
    } else if (k.code.startsWith('Meta')) {
      if (d.art === 'flight') {
        ctx.scale(0.84, 0.84)
        cloud(ctx, -7, 20, 0.56, fg)
        sparkle(ctx, 24, -15, 11, fg)
      } else for (const x of [-20, 2]) for (const y of [-20, 2]) ctx.fillRect(x, y, 18, 18)
    } else if (k.code === 'Enter') {
      text('Enter', 32, -23, 1, 800)
      path(ctx, 'M68 -13 V-1 Q68 6 61 6 H36 M46 -5 L35 6 L46 16', undefined, fg, 4.7)
    } else if (k.code === 'Backspace') {
      path(ctx, 'M29 0 H-27 M-12 -15 L-27 0 L-12 15', undefined, fg, 5.5)
    } else if (k.code.startsWith('Shift')) {
      text('Shift', 28, 22, 1, 750)
      path(ctx, 'M-32 -17 L-50 1 H-41 V15 H-24 V1 H-15 Z', undefined, fg, 4.2)
    } else if (k.code === 'Tab') {
      path(ctx, 'M-19 -10 H19 L11 -17 M19 10 H-19 L-11 17 M-23 -16 V-4 M23 4 V16', undefined, fg, 4)
    } else if (k.code === 'CapsLock') {
      text('Caps', 29, 4, 1, 800)
      dot(ctx, -59, 0, 4.5, mix(fg, '#ffffff', 0.32))
    } else if (k.code.startsWith('Key')) {
      text(
        k.label,
        d.board === 'dot' ? 34 : 40,
        corner ? -18 : 0,
        corner ? -15 : 2,
        d.board === 'dot' ? 650 : moonlight ? 850 : 720,
      )
      if (k.code === 'KeyJ' || k.code === 'KeyF') {
        path(ctx, 'M-11 34 H11', undefined, 'rgba(40,69,104,.24)', 3)
        path(ctx, 'M-11 32 H11', undefined, 'rgba(255,255,255,.75)', 3)
      }
    } else if (k.shift) {
      text(k.shift, 29, 0, -18, 790)
      text(k.label, 32, 0, 18, 800)
    } else if (k.code === 'NumpadEnter') {
      ctx.scale(0.5, 0.5)
      path(ctx, 'M16 -18 V0 Q16 7 9 7 H-19 M-9 -4 L-20 7 L-9 17', undefined, fg, 5)
    } else if (k.code === 'NumpadAdd') text('+', 24)
    else
      text(
        k.label,
        k.label.length === 1
          ? 39
          : k.label.length >= 4 && k.w === 1
            ? 24
            : k.label.length >= 3 && k.w === 1
              ? 27
              : 30,
        0,
        1,
        800,
      )
  }
  ctx.restore()
}

export function makeLegend(k: Key, d: Design, aspect: number) {
  const canvas = document.createElement('canvas')
  canvas.height = k.h === 2 ? 320 : 160
  canvas.width = Math.ceil(aspect * canvas.height)
  printKey(canvas.getContext('2d', { willReadFrequently: true })!, k, d, canvas.width, canvas.height)
  return canvas
}
