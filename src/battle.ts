import { simulate } from './gameClock.ts'
import type { Order, Request, Result } from './battle.worker'
import { act, type World, type Command } from './world.ts'

// Only one step batch can be outstanding. Commands between steps apply immediately
// to both copies. Orders arriving during a step wait behind it on both sides, so
// completion never rewinds a purchase, a hero move or an attack.
export class Battle {
  private worker?: Worker
  private world?: World
  private queued: Order[] = []
  private unavailable = false
  busy = false
  private fast = false

  // Unpublished fast-forward work is speculative. On input, continue from
  // the latest displayed state so a late result cannot undo an order.
  interruptFastForward() {
    if (this.fast) this.stop()
  }

  order(w: World, seat: number, command: Command) {
    this.interruptFastForward()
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
    this.fast = false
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
    speed: number,
    finish: (warning: boolean, elapsed: number, orders: boolean) => void,
  ) {
    if (w !== this.world) this.stop()
    if (this.busy) return
    const local = () => {
      this.fast = false
      const { warning, elapsed } = simulate(w, count, speed > 1, 9)
      const orders = this.queued.some((o) => o.command.type !== 'move')
      this.drain()
      finish(warning, elapsed, orders)
    }
    if (this.unavailable || (!this.worker && w.units.length < 80 && w.buildings.length < 400)) return local()
    const first = !this.worker
    this.world = w
    try {
      const worker = (this.worker ??= new Worker(new URL('./battle.worker.ts', import.meta.url), {
        type: 'module',
      }))
      this.busy = true
      this.fast = speed === 10
      worker.onmessage = ({ data }: MessageEvent<Result>) => {
        if (this.worker !== worker) return
        Object.assign(w, data.patch)
        if (this.fast && !data.warning) {
          worker.postMessage({ received: true } satisfies Request)
          finish(false, data.elapsed, false)
          return
        }
        this.fast = false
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
      worker.postMessage({ world: first ? w : undefined, count, speed } satisfies Request)
    } catch {
      this.unavailable = true
      this.worker?.terminate()
      this.worker = undefined
      local()
    }
  }
}
