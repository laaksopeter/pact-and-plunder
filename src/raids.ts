import {
  defenders,
  distance,
  key,
  level,
  lot,
  notify,
  type Fort,
  type Point,
  type Village,
  type World,
} from './world.ts'
import { enemies, gates, protection } from './economy.ts'
import { tower } from './ramparts.ts'

export type Warning = { at: number; reason: string } & ({ id: string } | { gate: Point })
export function pending(v: Village): Warning | undefined {
  return v.reprisal ? { ...v.reprisal, reason: 'Restitution refused after theft' } : v.warning
}
export function bearing(home: Point, source: Point) {
  const i = Math.round((Math.atan2(source.x - home.x, home.z - source.z) * 4) / Math.PI)
  return ['North', 'Northeast', 'East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest'][(i + 8) % 8]
}
export function recordRaid(w: World, i: number, message: string) {
  const v = w.v[i]
  v.stock.alarm = message
  v.raidLog = [{ at: w.time, message }, ...(v.raidLog ?? [])].slice(0, 4)
}
export function atRisk(w: World, i: number) {
  const v = w.v[i]
  return (
    !pending(v) &&
    w.time >= (v.stock.raidAfter ?? 0) &&
    !w.events.some((e) => e.owner === i && e.kind === 'Raid')
  )
}
export function watch(w: World, i: number, p: Point) {
  return w.buildings.some(
    (b) => b.hp && !b.planned && b.owner === i && tower(b.kind) && distance(p, b) <= protection[b.kind],
  )
}
export function warn(w: World, i: number, plan: Warning) {
  const v = w.v[i]
  v.warning = plan
  const name = 'gate' in plan ? 'Open gate at ' + key(plan.gate) : w.forts[plan.id].name
  notify(w, v.name + ' · ' + name + ' · ' + (plan.at - w.time) + 's to respond')
}

export function respond(w: World, i: number, arrive: (f: Fort, reason: string) => void) {
  const v = w.v[i],
    plan = pending(v)
  if (!plan) return
  const active = w.events.some((e) => e.owner === i && e.kind === 'Raid')
  const due = w.time >= plan.at && !active
  function cancel(message: string) {
    recordRaid(w, i, message)
    notify(w, v.name + ' · ' + message, 'build')
  }
  if ('gate' in plan) {
    const gate = gates(w, i).all.find((b) => key(b) === key(plan.gate))
    if (!gate?.open) {
      delete v.warning
      return cancel('Infiltration stopped · gate no longer open at ' + key(plan.gate))
    }
    if (!due) return
    delete v.warning
    const n = Math.min(v.gold, 25)
    v.gold -= n
    v.stock.visitors++
    v.stock.raidAfter = w.time + 120
    const source = 'Infiltration through open gate at ' + key(gate) + ' · lost ' + n + ' gold'
    recordRaid(w, i, source)
    w.events.push({ kind: 'Raid', x: gate.x, z: gate.z, owner: i, end: w.time + 32, source })
    w.units.push({
      owner: -1,
      role: 'Raider',
      enemy: i,
      id: ++w.uid,
      x: gate.x,
      z: gate.z,
      hp: 44,
      target: { x: v.x, z: v.z },
    })
    notify(w, v.name + ' · ' + source)
    return
  }
  const f = w.forts[plan.id]
  const hostile = f && enemies(f, i)
  if (!due && hostile) return
  if (v.reprisal) {
    delete v.reprisal
    // A separate warning may have been hidden by the restitution countdown.
    if (v.warning) v.warning.at = Math.max(v.warning.at, w.time + ('gate' in v.warning ? 15 : 35))
  } else delete v.warning
  if (!hostile)
    return cancel(
      (f?.name ?? 'Court') +
        ' · raid called off · ' +
        (f?.status === 'Active' ? 'peace restored' : 'court fallen'),
    )
  if (!defenders(f)) return cancel(f.name + ' · raid called off · no troops left')
  if (v.warning) v.warning.at = Math.max(v.warning.at, w.time + 180)
  arrive(f, plan.reason)
}

// Stage the party beyond the occupied border on the side facing its ruler.
// Try neighboring headings around inlets. Never drop a raid inside the player's walls.
export function approach(w: World, i: number, f: Point, count: number, clear: (p: Point) => boolean) {
  const v = w.v[i],
    angle = Math.atan2(f.z - v.z, f.x - v.x)
  let best: Point[] = []
  for (const offset of [0, 0.16, -0.16, 0.32, -0.32, 0.55, -0.55, 0.83, -0.83, 1.15, -1.15]) {
    const dx = Math.cos(angle + offset),
      dz = Math.sin(angle + offset)
    const points: Point[] = []
    for (let d = 24; d <= 330 && points.length < count; d += 2) {
      const p = { x: v.x + dx * d, z: v.z + dz * d }
      if (w.land[lot(p)] === i) continue
      if (d > Math.max(distance(v, f) + 6, 55) && !points.length) break
      for (const k of [0, 1, -1, 2, -2, 3, -3]) {
        const t = { x: p.x - dz * k * 1.6, z: p.z + dx * k * 1.6 }
        if (w.land[lot(t)] === i || level(w, t) < 0.8 || level(w, t) > 3 || !clear(t)) continue
        points.push(t)
        if (points.length === count) break
      }
      if (points.length && d - distance(points[0], v) > 9) break
    }
    if (points.length > best.length) best = points
    if (best.length === count) break
  }
  return best
}
