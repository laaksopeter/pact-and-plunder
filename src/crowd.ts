import type { Citizen, Fort, Point, Unit, World } from './world.ts'

type Body = Point & { radius?: number; role?: string; mounted?: boolean; id?: number }
type Space = (a: Point, b: Point, r: number) => boolean
const radius = (a: Body) =>
  a.radius ?? (a.mounted ? 0.75 : a.role === 'Catapult' || a.role === 'Cannon' ? 0.87 : a.role ? 0.43 : 0.38)
const cell = (x: number, z: number) => x * 65536 + z

// Regiment displays at rest have the same positions in the simulation and renderer.
export function sentries(f: Fort, count: number): Point[] {
  if (f.mustered || f.status !== 'Active') return []
  const large = (f.crown?.rank ?? 0) >= 2
  return Array.from({ length: Math.min(large ? 6 : 10, count) }, (_, j) => ({
    x: f.x + (large ? (j < 3 ? j - 3 : j - 2) * 0.98 : (j % 5) - 2),
    z: f.z + (large ? 4.5 : 4 + Math.floor(j / 5)),
  }))
}

// Move in small increments so even a mounted player can't skip through a body between samples.
function slide(body: Body, goal: Point, near: Body[], free: Space, steer: boolean) {
  const dx = goal.x - body.x,
    dz = goal.z - body.z
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.28))
  const r = radius(body)
  for (let k = 0; k < n; k++) {
    const p = { x: body.x + dx / n, z: body.z + dz / n }
    let contact = false
    for (const t of near) {
      const min = r + radius(t)
      const x = p.x - t.x,
        z = p.z - t.z,
        d2 = x * x + z * z
      if (d2 >= min * min) continue
      contact = true
      const d = Math.sqrt(d2)
      const angle = (body.id ?? 1) * 2.4
      const nx = d > 0.0001 ? x / d : Math.cos(angle),
        nz = d > 0.0001 ? z / d : Math.sin(angle)
      // Keep to the right on a head-on approach instead of pushing through.
      const side = steer && -(dx * nx + dz * nz) > 0.8 * Math.hypot(dx, dz) ? 0.12 : 0
      p.x = t.x + nx * min + nz * side
      p.z = t.z + nz * min - nx * side
    }
    if (contact && !free(body, p, r)) break
    body.x = p.x
    body.z = p.z
  }
}

export function walkHero(w: World, i: number, goal: Point, extras: Point[], free: Space) {
  const h = w.v[i].hero
  const p = { x: h.x, z: h.z, mounted: h.mounted }
  const near: Body[] = [
    ...w.citizens,
    ...w.units,
    ...w.v.filter((_, j) => i !== j).map((v) => v.hero),
    ...extras,
  ]
  slide(
    p,
    goal,
    near.filter((t) => Math.abs(t.x - h.x) < 7 && Math.abs(t.z - h.z) < 7),
    free,
    false,
  )
  return p
}

export function spawnAt(w: World, center: Point, role: string | undefined, free: Space) {
  const r = radius({ ...center, role })
  const near: Body[] = [...w.citizens, ...w.units, ...w.v.map((v) => v.hero)]
  const bins = new Map<number, Body[]>()
  for (const t of near) {
    const id = cell(Math.floor(t.x / 2), Math.floor(t.z / 2))
    const bin = bins.get(id)
    if (bin) bin.push(t)
    else bins.set(id, [t])
  }
  // Expand with the company. The old fixed spiral eventually placed every
  // artillery recruit on top of the same fighter at the centre.
  candidates: for (let k = 0; k < Math.max(500, near.length * 5); k++) {
    const a = k * 2.39996,
      d = Math.sqrt(k) * Math.max(0.82, r * 1.25)
    const p = { x: center.x + d * Math.cos(a), z: center.z + d * Math.sin(a) }
    const x = Math.floor(p.x / 2),
      z = Math.floor(p.z / 2)
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = z - 1; j <= z + 1; j++) {
        const bin = bins.get(cell(i, j))
        if (bin)
          for (const t of bin)
            if ((t.x - p.x) ** 2 + (t.z - p.z) ** 2 < (r + radius(t)) ** 2) continue candidates
      }
    if (free(center, p, r)) return p
  }
}

// Capture one simulation step, then resolve the intended movements in a spatial grid.
// A contact with a stationary fighter still counts, even if that fighter skipped movement.
export function crowd(w: World, extras: Point[], free: Space) {
  const goals: (Citizen | Unit)[] = [...w.citizens, ...w.units]
  // Keep a packed set of temporary bodies. The world only needs a single write
  // per actor even when several passes are needed to untangle a crowd.
  const copy = (t: Body) => ({ x: t.x, z: t.z, radius: radius(t), id: t.id })
  const moving = goals.map(copy)
  const fixed: Body[] = [...w.v.map((v) => v.hero), ...extras].map(copy)
  const bodies: Body[] = [...fixed, ...moving]
  const bins = new Map<number, Body[]>()
  const near: Body[] = []
  function insert(t: Body) {
    const id = cell(Math.floor(t.x / 3), Math.floor(t.z / 3))
    const bin = bins.get(id)
    if (bin) bin.push(t)
    else bins.set(id, [t])
  }
  function neighbors(t: Body) {
    near.length = 0
    const x = Math.floor(t.x / 3),
      z = Math.floor(t.z / 3)
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = z - 1; j <= z + 1; j++) {
        const bin = bins.get(cell(i, j))
        if (bin) for (const other of bin) if (other !== t) near.push(other)
      }
  }
  return () => {
    for (const t of bodies) insert(t)
    for (let i = 0; i < moving.length; i++) {
      const t = moving[i]
      if (goals[i].x === t.x && goals[i].z === t.z) continue
      neighbors(t)
      if (near.length) slide(t, goals[i], near, free, true)
      else {
        t.x = goals[i].x
        t.z = goals[i].z
      }
    }
    // Resolve residual compression in queues without moving anyone through a building.
    for (let pass = 0; pass < 4; pass++) {
      bins.clear()
      for (const t of fixed) insert(t)
      let changed = false
      for (const t of moving) {
        neighbors(t)
        for (const b of near) {
          const x = t.x - b.x,
            z = t.z - b.z
          const min = radius(t) + radius(b),
            d2 = x * x + z * z
          if (d2 >= (min - 0.002) ** 2) continue
          const d = Math.sqrt(d2)
          const a = (t.id ?? 1) * 2.4
          const dx = (d < 0.001 ? Math.cos(a) : x / d) * (min - d + 0.003),
            dz = (d < 0.001 ? Math.sin(a) : z / d) * (min - d + 0.003)
          const shift = (u: Body, k: number) => {
            const p = { x: u.x + dx * k, z: u.z + dz * k }
            if (!free(u, p, radius(u))) return false
            u.x = p.x
            u.z = p.z
            return true
          }
          const mobile = b.id !== undefined
          const left = shift(t, mobile ? 0.5 : 1)
          if (mobile && !shift(b, left ? -0.5 : -1) && left) shift(t, 0.5)
          changed = true
        }
        insert(t)
      }
      if (!changed) break
    }
    for (let i = 0; i < moving.length; i++) {
      goals[i].x = moving[i].x
      goals[i].z = moving[i].z
    }
  }
}
