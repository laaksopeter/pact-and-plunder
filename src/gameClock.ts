import { step, type World } from './world.ts'

// Bill only completed steps. A slow frame, tab suspension or speed change
// must never turn into an unbounded queue of old fast-forward requests.
export class GameClock {
  private last = 0
  private speed = 0
  private debt = 0
  private frame = 0

  due(now: number, frame: number, speed: number) {
    const elapsed = Math.max(0, now - this.last)
    if (!speed || speed !== this.speed || frame < this.frame) this.debt = 0
    else {
      const outstanding = Math.max(0, this.debt - (frame - this.frame))
      this.debt = Math.min(speed > 1 ? 5 : 10, outstanding + (elapsed * speed) / 200)
    }
    this.speed = speed
    this.last = now
    this.frame = frame
    // At 10x two steps take 40 ms. Avoid sending a world snapshot for
    // every step while still giving pause, speed and orders frequent turns.
    if (speed >= 10 && this.debt < 2) return 0
    return Math.min(4, Math.floor(this.debt))
  }
}

// Yield between complete steps, including on the fallback without Web Workers.
// Never skip combat, economy, raid warnings or collision checks at high speed.
export function simulate(w: World, count: number, accelerate: boolean, budgetMs: number) {
  const start = performance.now()
  const warned = () => w.v.some((v) => v.warning || v.reprisal)
  const watch = accelerate && !warned()
  let warning = false
  for (let i = 0; i < count; i++) {
    step(w)
    if (watch && warned()) {
      warning = true
      break
    }
    if (performance.now() - start >= budgetMs) break
  }
  return { warning, elapsed: performance.now() - start }
}
