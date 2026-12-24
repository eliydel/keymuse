export const maxHitAge = 125

/** AudioContext's clock may be frozen until the first gesture unlocks
 * the output device. Starting sources on a frozen clock stacks them at
 * the same instant. Keep at most the newest, still timely gesture. */
export class AudioStart {
  private cancel?: () => void
  clear() {
    this.cancel?.()
    this.cancel = undefined
  }
  ready(ctx: AudioContext, at: number, retry: () => void) {
    this.clear()
    if (performance.now() - at > maxHitAge) return false
    if (ctx.state === 'running') return true
    if (ctx.state === 'closed') return false
    const onChange = () => {
      this.clear()
      if (ctx.state === 'running' && performance.now() - at <= maxHitAge) retry()
    }
    ctx.addEventListener('statechange', onChange)
    this.cancel = () => ctx.removeEventListener('statechange', onChange)
    return false
  }
}
