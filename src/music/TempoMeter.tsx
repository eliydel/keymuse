export function TempoMeter({ rate, ceiling }: { rate: number; ceiling: number }) {
  const lit = ceiling <= 0.6 ? 13 : Math.round(2 + ((rate - 0.6) / (ceiling - 0.6)) * 11)
  return (
    <span className="tempo-meter" aria-label={'当前曲速 ' + rate.toFixed(2) + ' 倍'} title="当前曲速">
      <span aria-hidden="true">
        {Array.from({ length: 13 }, (_, i) => (
          <i key={i} className={i < lit ? 'lit' : ''} style={{ height: 4 + i + 'px' }} />
        ))}
      </span>
      <b>{rate.toFixed(2)}×</b>
    </span>
  )
}
