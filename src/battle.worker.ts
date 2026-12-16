import { act, step, type World, type Command } from './world.ts'

export type Order = { seat: number; command: Command }
export type Request = { world?: World; count: number; accelerate: boolean } | Order
export type Result = { patch: Partial<World>; warning: boolean; elapsed: number }

let w: World
let buildings = '',
  forts = ''
self.onmessage = ({ data }: MessageEvent<Request>) => {
  if ('command' in data) {
    act(w, data.seat, data.command)
    return
  }
  if (data.world) w = data.world
  const start = performance.now()
  const warned = () => w.v.some((v) => v.warning || v.reprisal)
  const watch = data.accelerate && !warned()
  let warning = false
  for (let i = 0; i < data.count; i++) {
    step(w)
    if (watch && warned()) {
      warning = true
      break
    }
  }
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
  self.postMessage({ patch, warning, elapsed: performance.now() - start } satisfies Result)
}
