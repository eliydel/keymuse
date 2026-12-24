import { useEffect, useRef, useState } from 'react'
import { initialDesign, selectBoard, type Design } from './keyboard/design.ts'
import { boards, type BoardId } from './keyboard/layouts.ts'

export const prefs = { volume: 0.17, muted: false, hint: true, strict: false, fontSize: 26, artPic: '' }
export type Prefs = typeof prefs
export type Saved = { id: string; name: string; design: Design; pic: string }
export function useStore<T>(key: string, initial: T, migrate?: (saved: T) => T) {
  const storageKey = 'keymuse.v1.' + key
  const [value, setValue] = useState<T>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
      if (!parsed) return initial
      if (Array.isArray(initial)) return Array.isArray(parsed) ? (parsed as T) : initial
      if (typeof initial === 'object') return { ...initial, ...(migrate ? migrate(parsed) : parsed) }
      return typeof parsed === typeof initial ? parsed : initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(value))
    } catch {
      window.dispatchEvent(new CustomEvent('save-failed'))
    }
  }, [value, storageKey])
  return [value, setValue] as const
}
export const validBoard = (d: Design) => boards.some((b) => d.board === b.id)
export function useBoard() {
  const [stored, store] = useStore('current', initialDesign)
  const design = validBoard(stored) ? stored : initialDesign
  const [wardrobe, remember] = useStore<Partial<Record<BoardId, Design>>>('boards', {})
  // Persist the last look on a model when we leave it. The current board
  // has its own storage key, so continuous colour edits don't copy all seven.
  function switchTo(next: Design) {
    const prev = current.current
    if (next.board !== prev.board) remember((all) => ({ ...all, [prev.board]: prev }))
    current.current = next
    store(next)
  }
  function pick(board: BoardId) {
    const prev = current.current
    if (prev.board === board) return
    const saved = wardrobe[board]
    const model = saved?.board === board ? saved : { ...initialDesign, ...selectBoard(board) }
    change({ ...model, scene: prev.scene, dots: prev.dots })
  }
  const undo = useRef<Design[]>([])
  const redo = useRef<Design[]>([])
  const current = useRef(design)
  const edit = useRef({ key: '', time: 0 })
  function change(patch: Partial<Design>, mergeKey = '') {
    const prev = current.current
    const next = { ...prev, ...patch }
    if (JSON.stringify(prev) === JSON.stringify(next)) return
    const now = performance.now()
    if (!mergeKey || mergeKey !== edit.current.key || now - edit.current.time > 700) {
      undo.current.push(prev)
      if (undo.current.length > 72) undo.current.shift()
    }
    edit.current = { key: mergeKey, time: now }
    redo.current = []
    switchTo(next)
  }
  function history(back: boolean) {
    const target = (back ? undo : redo).current.pop()
    if (!target) return
    ;(back ? redo : undo).current.push(current.current)
    switchTo(target)
    edit.current.key = ''
  }
  return {
    design,
    change,
    pick,
    history,
    canUndo: undo.current.length > 0,
    canRedo: redo.current.length > 0,
  }
}
export type BoardControls = ReturnType<typeof useBoard>

export async function readPhoto(file: File) {
  if (!/^image\/(png|jpeg|webp|avif|gif)$/.test(file.type) || file.size > 18 * 1024 * 1024)
    throw new Error('请选择 18 MB 以内的 JPG、PNG、GIF、AVIF 或 WebP 图片')
  const img = await createImageBitmap(file)
  const c = document.createElement('canvas')
  c.width = 540
  c.height = 336
  const cover = Math.max(c.width / img.width, c.height / img.height)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#16131a'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(
    img,
    (c.width - img.width * cover) / 2,
    (c.height - img.height * cover) / 2,
    img.width * cover,
    img.height * cover,
  )
  img.close()
  return c.toDataURL('image/webp', 0.86)
}
export function exportImage(src: HTMLCanvasElement, name: string) {
  const link = document.createElement('a')
  link.download = 'KeyMuse-' + name + '.png'
  link.href = src.toDataURL('image/png')
  link.click()
}
