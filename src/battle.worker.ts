import { simulate, GameClock } from './gameClock.ts'
import { act, type World, type Command } from './world.ts'

export type Order = { seat: number; command: Command }
export type Request = { world?: World; count: number; speed: number } | Order | { received: true }
export type Result = { patch: Partial<World>; warning: boolean; elapsed: number }

let w: World
let buildings = '',
  forts = ''
function report(warning: boolean, elapsed: number) {
  // The room still owns its seats. Keep the worker's pathfinding caches hot
  // and avoid cloning large static districts on the way back every tick.
  const { buildings: sites, forts: courts, party, ...moving } = w
  const patch: Partial<World> = moving
  const nextBuildings = JSON.stringify(sites),
    nextForts = JSON.stringify(courts)
  if (nextBuildings !== buildings) patch.buildings = sites
  if (nextForts !== forts) patch.forts = courts
  buildings = nextBuildings
  forts = nextForts
  self.postMessage({ patch, warning, elapsed } satisfies Result)
}

// At 10x the renderer may take longer to draw a frame than the simulation
// takes to run several steps. Allow just one unacknowledged snapshot and
// bound unpublished work to 400 ms of wall time at full speed.
const clock = new GameClock()
let awaiting = false,
  pending = 0,
  spent = 0,
  warning = false
function fastForward() {
  if (warning || pending >= 20) return
  const count = Math.min(20 - pending, clock.due(performance.now(), w.frame, 10))
  if (count) {
    const before = w.frame
    const result = simulate(w, count, true, 45)
    spent += result.elapsed
    pending += w.frame - before
    warning = result.warning
    if (!awaiting) publish()
  }
  if (!warning && pending < 20) setTimeout(fastForward, count ? 0 : 8)
}
function publish() {
  report(warning, spent)
  awaiting = !warning
  spent = pending = 0
}
self.onmessage = ({ data }: MessageEvent<Request>) => {
  if ('received' in data) {
    awaiting = false
    const stalled = pending >= 20
    if (pending) publish()
    if (stalled && !warning) fastForward()
    return
  }
  if ('command' in data) {
    act(w, data.seat, data.command)
    return
  }
  if (data.world) w = data.world
  if (data.speed === 10) {
    clock.due(performance.now(), w.frame, 0)
    clock.due(performance.now(), w.frame, 10)
  }
  const result = simulate(w, data.count, data.speed > 1, 45)
  report(result.warning, result.elapsed)
  if (data.speed === 10 && !result.warning) {
    awaiting = true
    warning = false
    fastForward()
  }
}
