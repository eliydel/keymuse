import { asset } from '../assets.ts'
import { useEffect, useRef } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, AudioLines, WandSparkles, Move3d } from 'lucide-react'
import { boards, layouts, type BoardId } from '../keyboard/layouts.ts'
import { getTheme, getSwitch, type Design } from '../keyboard/design.ts'
import { IconButton, OrbitControls, type ViewControls } from './controls.tsx'

export const modelNames: Record<BoardId, string> = {
  luna: 'Orbit 80',
  dot: 'Dot Rouge',
  ice: 'Crystal 68',
  cloud: 'Cloud 75',
  jet: 'Jet 60',
  air: 'Air 75',
  max: 'Voyage 100',
}
export const finishes = { glass: '全透', frost: '霜透', satin: '磨砂', enamel: '亮釉' }
export function BoardList({ value, select }: { value: BoardId; select: (b: BoardId) => void }) {
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = row.current!.querySelector<HTMLButtonElement>('[aria-pressed=true]')!
    if (el)
      row.current!.scrollTo({
        left: el.offsetLeft - (row.current!.clientWidth - el.offsetWidth) / 2,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
  }, [value])
  return (
    <div ref={row} className="boards" aria-label="选择键盘" role="group">
      {boards.map((b) => (
        <button
          className="board-thumb"
          key={b.id}
          title={b.detail}
          aria-pressed={value === b.id}
          onClick={() => select(b.id)}
        >
          <img draggable={false} src={asset('previews/' + b.id + '.png')} alt="" />
          <span>{b.name}</span>
        </button>
      ))}
    </div>
  )
}

export function Gallery({
  design: d,
  select,
  step,
  preview,
  customize,
  practice,
  viewProps,
}: {
  design: Design
  select: (b: BoardId) => void
  step: (n: number) => void
  preview: () => void
  customize: () => void
  practice: () => void
  viewProps: ViewControls
}) {
  const b = boards.find((b) => b.id === d.board)!
  const n = boards.indexOf(b)
  return (
    <>
      <section className="gallery-title" key={d.board} aria-live="polite">
        <h1>{modelNames[b.id]}</h1>
        <div className="model-details">
          <span>{getTheme(d).name}</span>
          <i />
          <span>{b.size} 配列</span>
          <i />
          <button aria-label={'试听' + getSwitch(d).name} onClick={preview} title="试听轴音">
            {getSwitch(d).name} <AudioLines size={17} />
          </button>
        </div>
      </section>
      <div className="gallery-arrows">
        <IconButton title="上一把键盘" onClick={() => step(-1)}>
          <ChevronLeft />
        </IconButton>
        <IconButton title="下一把键盘" onClick={() => step(1)}>
          <ChevronRight />
        </IconButton>
      </div>
      <div className="gallery-tools">
        <span className="slide-index">
          <b>0{n + 1}</b>
          <span />0{boards.length}
        </span>
        <OrbitControls {...viewProps} />
        <span className="drag-message">
          <Move3d />
          {viewProps.fallback
            ? '平面预览'
            : viewProps.view.zoom > 1
              ? matchMedia('(pointer:coarse)').matches
                ? '双指平移或缩放'
                : 'Shift + 拖动平移'
              : '拖动查看 360°'}
        </span>
      </div>
      <BoardList value={d.board} select={select} />
      <div className="gallery-actions">
        <button className="button secondary" onClick={customize}>
          <WandSparkles />
          装扮键盘
        </button>
        <button className="button primary" onClick={practice}>
          开始练习
          <ArrowRight />
        </button>
      </div>
      <span className="sr-only">
        {layouts[d.board].keys.length} 键 · {finishes[d.finish]}键帽
      </span>
    </>
  )
}
