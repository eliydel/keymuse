import { useState } from 'react'
import { ArrowRight, ChartNoAxesCombined, ChevronDown, ChevronUp } from 'lucide-react'
import { lessons, getAccuracy, durationLabel, type Result, type Unit } from '../typing/session.ts'
import { Mistakes } from './Practice.tsx'
import { Choices } from './Workshop.tsx'

export function Records({
  items,
  repeat,
  practice,
}: {
  items: Result[]
  repeat: (item: Result) => void
  practice: (unit: Unit) => void
}) {
  const [unit, choose] = useState<Unit>(items[0]?.unit ?? 'WPM')
  const [show, setShow] = useState('')
  const [limit, setLimit] = useState(10)
  const list = items.filter((i) => i.unit === unit)
  const trend = list.slice(0, 12).reverse()
  const best = Math.max(...list.map((i) => i.pace), 1)
  const sum = (key: 'seconds' | 'hits' | 'attempts') => list.reduce((n, i) => n + i[key], 0)
  const xy = (r: Result, i: number) => [
    12 + (trend.length === 1 ? 418 : (i * 836) / (trend.length - 1)),
    140 - (121 * r.pace) / best,
  ]
  return (
    <section className="records">
      <div className="records-head">
        <h1>练习记录</h1>
        <Choices
          items={{ WPM: '英文', '字/分': '中文' }}
          value={unit}
          select={(u) => {
            choose(u)
            setLimit(10)
          }}
        />
      </div>
      {list.length === 0 ? (
        <div className="empty-records">
          <ChartNoAxesCombined />
          <h2>还没有{unit === 'WPM' ? '英文' : '中文'}练习记录</h2>
          <p>完成一组练习后，在这里查看速度、准确率和错字。</p>
          <button className="button primary" onClick={() => practice(unit)}>
            开始练习
            <ArrowRight />
          </button>
        </div>
      ) : (
        <>
          <div className="stat-totals">
            <div>
              <span>最快速度</span>
              <b>
                {Math.max(...list.map((i) => i.pace))}
                <small>{unit}</small>
              </b>
            </div>
            <div>
              <span>总准确率</span>
              <b>
                {getAccuracy(sum('hits'), sum('attempts'))}
                <small>%</small>
              </b>
            </div>
            <div>
              <span>累计用时</span>
              <b>
                {sum('seconds') < 60 ? durationLabel(sum('seconds')) : (sum('seconds') / 60).toFixed(1)}
                <small>{sum('seconds') < 60 ? '秒' : '分钟'}</small>
              </b>
            </div>
            <div>
              <span>完成练习</span>
              <b>
                {list.length}
                <small>次</small>
              </b>
            </div>
          </div>
          {trend.length >= 2 && (
            <div className="trend">
              <h2>最近 {trend.length} 次速度</h2>
              <svg aria-label="打字速度趋势" viewBox="0 0 860 160">
                {[20, 80, 140].map((y) => (
                  <line key={y} x1={12} x2={848} y1={y} y2={y} />
                ))}
                <polyline
                  points={trend.map((r, i) => xy(r, i).join(',')).join(' ')}
                  fill="none"
                  strokeWidth="3"
                />
                {trend.map((r, i) => {
                  const [x, y] = xy(r, i)
                  return (
                    <g key={r.id}>
                      <circle cx={x} cy={y} r="5">
                        <title>
                          {r.pace} {unit}
                        </title>
                      </circle>
                      <text x={x} y={y - 10} textAnchor="middle">
                        {r.pace}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
          )}
          <div className="history">
            <div className="history-row table-labels">
              <span>练习时间</span>
              <span>练习内容</span>
              <span>速度</span>
              <span>准确率</span>
              <span>时长</span>
            </div>
            {list.slice(0, limit).map((r) => (
              <div key={r.id}>
                <button
                  type="button"
                  className="history-row"
                  aria-expanded={r.id === show}
                  onClick={() => setShow(r.id === show ? '' : r.id)}
                >
                  <span>
                    {new Date(r.date).toLocaleString('zh-CN', {
                      month: '2-digit',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    })}
                  </span>
                  <span>
                    {r.completedSong ? '一曲练习' : r.rehearsing ? '错字练习' : lessons[r.lesson]}
                  </span>
                  <b>
                    {r.pace} <small>{unit}</small>
                  </b>
                  <span>{r.accuracy}%</span>
                  <span>{durationLabel(r.seconds)} s</span>
                  {show === r.id ? <ChevronUp /> : <ChevronDown />}
                </button>
                {show === r.id && (
                  <div className="history-more">
                    <Mistakes item={r} />
                    <span>
                      正确 {r.correct} 字符 · 最长连对 {r.bestStreak}
                      {r.peakTempo && ' · 最高曲速 ' + r.peakTempo.toFixed(2) + '×'}
                    </span>
                    {r.attempts > r.hits && (
                      <button className="button secondary" onClick={() => repeat(r)}>
                        练习错字
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          {list.length > limit && (
            <button className="small-link load-more" onClick={() => setLimit(limit + 10)}>
              加载更多
            </button>
          )}
          <p className="muted record-note">
            记录保存在当前浏览器，最多保留最近 500 次。退格修正会更新速度，误击仍计入准确率。
          </p>
        </>
      )}
    </section>
  )
}
