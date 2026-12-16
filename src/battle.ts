import type { Order, Request, Result } from './battle.worker'
import { act, step, type World, type Command } from './world.ts'

// Only one step batch can be outstanding. Commands between steps apply immediately
// to both copies. Orders arriving during a step wait behind it on both sides, so
// completion never rewinds a purchase, a hero move or an attack.
export class Battle {
  private worker?: Worker
  private world?: World
  private queued: Order[] = []
  private unavailable = false
  busy = false

  order(w: World, seat: number, command: Command) {
    if (w !== this.world) this.stop()
    if (this.busy) this.queued.push({ seat, command })
    else act(w, seat, command)
    this.worker?.postMessage({ seat, command } satisfies Request)
  }

  private drain() {
    for (const { seat, command } of this.queued) act(this.world!, seat, command)
    this.queued.length = 0
    this.busy = false
  }

  stop() {
    this.worker?.terminate()
    this.worker = undefined
    this.drain()
    this.world = undefined
  }

  // A manual save or exit can occur while the worker is still computing.
  // Save the last complete frame with any outstanding orders applied once.
  flush() {
    if (this.queued.length) this.stop()
  }

  advance(
    w: World,
    count: number,
    accelerate: boolean,
    finish: (warning: boolean, elapsed: number, orders: boolean) => void,
  ) {
    if (w !== this.world) this.stop()
    if (this.busy) return
    const local = () => {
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
      }
      const orders = this.queued.some((o) => o.command.type !== 'move')
      this.drain()
      finish(warning, performance.now() - start, orders)
    }
    if (this.unavailable || (!this.worker && w.units.length < 80 && w.buildings.length < 400)) return local()
    const first = !this.worker
    this.world = w
    try {
      const worker = (this.worker ??= new Worker(new URL('./battle.worker.ts', import.meta.url), {
        type: 'module',
      }))
      this.busy = true
      worker.onmessage = ({ data }: MessageEvent<Result>) => {
        if (this.worker !== worker) return
        Object.assign(w, data.patch)
        const orders = this.queued.some((o) => o.command.type !== 'move')
        this.drain()
        finish(data.warning, data.elapsed, orders)
      }
      worker.onerror = worker.onmessageerror = () => {
        if (this.worker !== worker) return
        this.unavailable = true
        worker.terminate()
        this.worker = undefined
        if (this.busy) local()
      }
      worker.postMessage({ world: first ? w : undefined, count, accelerate } satisfies Request)
    } catch {
      this.unavailable = true
      this.worker?.terminate()
      this.worker = undefined
      local()
    }
  }
}
