import { rng } from './random.ts'
import type { Point } from './world.ts'

// Version the physical world separately from its name. Older saves keep their original ground.
export const waterways = (name: string) => 'tides:' + name
export const tidal = (key: string) => key.startsWith('tides:')
const clamp = (x: number) => Math.min(1, Math.max(0, x))
function smooth(x: number) {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}
function makeGeography(key: string) {
  const roll = rng(key, 39, 89)
  const phase = () => roll() * Math.PI * 2
  const angle = phase(),
    ca = Math.cos(angle),
    sa = Math.sin(angle)
  const spread = 290 + roll() * 260,
    seaLevel = roll() * 96 - 30
  const warp = 55 + roll() * 125,
    mountainScale = 185 + roll() * 156
  const delta = roll() < 0.5 ? 1 : -1,
    mouth = 434 + roll() * 335
  const p1 = phase(),
    p2 = phase(),
    p3 = phase(),
    p4 = phase()
  const wander = 62 + roll() * 108,
    period = 128 + roll() * 118,
    width = 5 + roll() * 5
  const branches = [-1, 1].flatMap((side) => {
    const count = 1 + Math.floor(roll() * 2)
    const north = roll() < 0.5 ? 1 : -1
    return Array.from({ length: count }, (_, i) => {
      const dir = i ? -north : north
      const z = 66 + dir * (258 + roll() * 248)
      return {
        side,
        z,
        start: river(z),
        slope: dir * (roll() * 0.36 - 0.08),
        w: 3.6 + roll() * 3.7,
        phase: phase(),
        period: 66 + roll() * 55,
      }
    })
  })
  // Smooth value noise in metres, rotated before sampling to keep ridges off grid axes.
  const grid = Float32Array.from({ length: 65536 }, () => roll() * 2 - 1)
  function noise(x: number, z: number, s: number, offset: number) {
    const u = x / s + offset,
      v = z / s + offset * 1.73
    const i = Math.floor(u),
      j = Math.floor(v)
    const a = smooth(u - i),
      b = smooth(v - j)
    const left = i & 255,
      right = (i + 1) & 255,
      top = (j & 255) * 256,
      bottom = ((j + 1) & 255) * 256
    return (
      ((1 - a) * grid[top + left] + a * grid[top + right]) * (1 - b) +
      ((1 - a) * grid[bottom + left] + a * grid[bottom + right]) * b
    )
  }
  // Two ford sites keep the opening trade routes viable, with meanders on both sides.
  function river(z: number) {
    const u = z - 66
    const large = smooth((Math.abs(u) - 66) / 180)
    return (
      (1 - large) *
        Math.sin((z * Math.PI) / 132) *
        (0.8 * Math.sin(z / 16 + p1) + 9 * smooth((z - 45) / 40) * Math.sin(p3)) +
      large *
        (wander * Math.sin(u / period + p1) +
          48 * Math.sin(u / 59 + p2) +
          11 * Math.sin(u / 18 + p3) +
          4 * Math.sin(u / 9 + p4))
    )
  }
  function riverBank(x: number, z: number) {
    const u = Math.abs(z - 66)
    const half =
      4 + smooth((u - 68) / 142) * (width - 4 + 1.8 * Math.sin(z / 49 + p1) + 0.8 * Math.sin(z / 10 + p4))
    let d = Math.abs(x - river(z)) - half
    for (const b of branches) {
      const t = (x - b.start) * b.side
      if (t < -b.w - 2) continue
      const path =
        b.z +
        b.slope * t +
        smooth(t / 130) *
          (47 * Math.sin(t / b.period + b.phase) +
            16 * Math.sin(t / 32 + p2) +
            5 * Math.cos(t / 11 + b.phase))
      d = Math.min(
        d,
        (t < 0 ? Math.hypot(t, z - path) : Math.abs(z - path)) - b.w - 0.9 * Math.sin(t / 42 + p2),
      )
    }
    return d
  }
  function coast(x: number, z: number) {
    const u = x * ca - (z - 66) * sa,
      v = x * sa + (z - 66) * ca
    const a = u + warp * noise(u, v, 183, 7),
      b = v + warp * noise(u, v, 209, 17)
    const shelf =
      noise(a, b, spread, 9) * 237 +
      noise(a, b, 153, 11) * 85 +
      noise(u, v, 61, 25) * 34 +
      noise(u, v, 21, 63) * 10 +
      seaLevel
    const core = 373 - Math.sqrt(x * x + (z - 66) ** 2) + 92 * noise(u, v, 230, 44)
    // Carve an estuary at one end, allowing the opposite end to reach other seas.
    const estuary = Math.abs(x - river(z)) * 0.79 + mouth - (z - 66) * delta + 30 * noise(u, v, 61, 18)
    return Math.min(
      Math.max(shelf, core),
      Math.max(estuary, (z - 66) * delta - 1230 + 55 * noise(v, u, 115, 57)),
    )
  }
  function bank(x: number, z: number) {
    return Math.min(coast(x, z), riverBank(x, z))
  }
  function elevation(x: number, z: number, d: number) {
    if (d < 2) return Math.min(1, Math.max(-3, d * 0.65))
    const radius = Math.sqrt(x * x + (z - 66) ** 2)
    if (radius < 198) return 1
    const u = x * ca + (z - 66) * sa,
      v = -x * sa + (z - 66) * ca
    const ridge = Math.max(0, 1 - Math.abs(noise(u + noise(u, v, 154, 3) * 65, v, mountainScale, 31)) * 3.9)
    if (!ridge) return 1
    const arc = smooth((noise(u, v, 348, 52) + 0.35) * 1.9)
    const peak = 20 + 12 * noise(u, v, 47, 93) + 7 * noise(u, v, 21, 71) + 4 * noise(u, v, 9, 41)
    return (
      1 + Math.max(0, peak * ridge * ridge * arc * smooth((radius - 198) / 90) * smooth((d - 7) / 43) - 0.45)
    )
  }
  // Cache integer lattice heights for repeated mesh vertices, pathfinding and border queries.
  const cache = new Map<number, number>()
  function height(x: number, z: number) {
    if (!Number.isInteger(x) || !Number.isInteger(z) || Math.abs(z) > 1000000 || Math.abs(x) > 1000000)
      return elevation(x, z, bank(x, z))
    const id = x * 2097152 + z
    const h = cache.get(id)
    if (h !== undefined) return h
    const y = elevation(x, z, bank(x, z))
    if (cache.size > 180000) cache.clear()
    cache.set(id, y)
    return y
  }
  function flat(x: number, z: number, r: number, step = 6) {
    if (height(x, z) !== 1) return false
    for (let a = -r; a <= r; a += step)
      for (let b = -r; b <= r; b += step) {
        if (height(x + a, z + b) !== 1) return false
      }
    return true
  }
  return { river, coast, riverBank, bank, height, flat }
}
type Geography = ReturnType<typeof makeGeography>
const charts = new Map<string, Geography>()
export function geography(seed: string) {
  let g = charts.get(seed)
  if (!g) {
    if (charts.size >= 4) charts.delete(charts.keys().next().value!)
    g = makeGeography(seed)
    charts.set(seed, g)
  }
  return g
}
// Search outward on the construction grid for the nearest natural water tile.
export function coastPoint(seed: string, p: Point, limit = 15) {
  const g = geography(seed)
  for (let n = 0; n <= limit; n += 3) {
    for (let t = -n; t <= n; t += 3)
      for (const s of [-n, n]) {
        if (g.height(p.x + t, p.z + s) < 0.4) return { x: p.x + t, z: p.z + s }
        if (g.height(p.x + s, p.z + t) < 0.4) return { x: p.x + s, z: p.z + t }
      }
  }
}
