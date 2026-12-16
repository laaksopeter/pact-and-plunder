import { release } from './realms.ts'
import { profiles, resources, gates, type Court } from './economy.ts'
import {
  distance,
  defenders,
  explore,
  key,
  notify,
  rng,
  type Village,
  type World,
  type Fort,
  type Point,
} from './world.ts'

export type Report = { at: number; rank: number; pop: number; army: number; nature: Court['nature'] }
export type Mission = Point & { due: number; rank: number; target?: string }
export type Refugees = { name: string; lord: string; people: number; until: number }
export function known(w: World, i: number, f: Fort) {
  return (
    f.status !== 'Active' ||
    (f.crown?.rank ?? 0) >= 4 ||
    !!w.v[i]?.reports?.[f.id] ||
    !!f.court.ties[i] ||
    !!f.court.trust[i] ||
    !!f.court.routes[i]
  )
}
export function renown(v: Village, delta: number) {
  v.reputation = Math.max(-60, Math.min(60, (v.reputation ?? 0) + delta))
}
export function reputation(v: Village) {
  const n = v.reputation ?? 0
  return (n >= 15 ? 'Peaceful' : n <= -15 ? 'Vengeful' : 'Pragmatic') + ' · ' + (n > 0 ? '+' : '') + n
}
export function threshold(v: Village, c: Court) {
  return Math.max(5, profiles[c.nature].need - Math.trunc((v.reputation ?? 0) / 2))
}
export function dispatch(w: World, i: number, p: Point, target?: Fort) {
  const v = w.v[i],
    rank = v.scout ?? 1
  if (v.mission || v.gold < 25 || (target && !known(w, i, target))) return
  const d = distance(v, p)
  if (d > 900 && !target) return notify(w, 'Choose a closer search area (900 m)', '')
  v.gold -= 25
  v.mission = { x: p.x, z: p.z, rank, due: w.time + Math.ceil(18 / rank + d / 12), target: target?.id }
  notify(w, 'Scout riding to ' + key(p))
}
function report(w: World, i: number, m: Mission) {
  const v = w.v[i]
  explore(w, m, 5)
  const candidates = Object.values(w.forts)
    .filter((f) => f.status === 'Active' && (m.target ? f.id === m.target : !known(w, i, f)))
    .sort((a, b) => distance(m, a) - distance(m, b))
    .slice(0, m.rank + 1)
  const reports = (v.reports ??= {})
  for (const f of candidates) {
    const random = rng(w.seed + f.id, w.time, i)
    const margin = [0, 0.38, 0.16, 0][m.rank]
    const estimate = (n: number) => Math.round(n * (1 + (random() * 2 - 1) * margin))
    const n = f.mustered && !f.crown ? w.units.filter((u) => u.post === f.id).length : defenders(f)
    const alternatives = (Object.keys(profiles) as Court['nature'][]).filter((k) => k !== f.court.nature)
    reports[f.id] = {
      at: w.time,
      rank: m.rank,
      pop: estimate(f.court.pop),
      army: estimate(n),
      nature: random() < margin ? alternatives[Math.floor(random() * alternatives.length)] : f.court.nature,
    }
  }
  v.stock.report = candidates.length
    ? 'Scout returned · ' + candidates.map((f) => f.name).join(', ')
    : 'No new courts found'
  notify(w, v.stock.report)
  delete v.mission
}
function settle(w: World, i: number, r: Refugees, n: number) {
  const v = w.v[i]
  v.settlers = (v.settlers ?? 0) + n
  v.stock.food = Math.max(0, v.stock.food - n)
  v.stock.morale = Math.max(0, v.stock.morale - Math.ceil(n / 2))
  renown(v, Math.ceil(n / 2))
  v.stock.report = r.name + ' · ' + n + ' refugees settled, ' + n + ' rations used'
  notify(w, v.stock.report)
}
export function asylum(w: World, i: number, choice: number) {
  const v = w.v[i],
    r = v.arrivals?.[0]
  if (!r || ![0, 1, 2].includes(choice)) return
  if (choice === 0) {
    renown(v, -3)
    notify(w, 'The refugees continue their journey')
  } else {
    if (choice === 2) {
      if (v.gold < 30) return
      v.gold -= 30
    }
    settle(w, i, r, choice === 2 ? Math.ceil(r.people / 2) : r.people)
  }
  v.arrivals!.shift()
}
export function collapse(w: World, f: Fort, alive: boolean) {
  const r = {
    name: f.name,
    lord: f.court.lord,
    people: Math.max(3, Math.min(24, Math.ceil(f.court.pop / 9))),
    until: w.time + 120,
  }
  const host = w.v
    .map((v, i) => ({ v, i, d: distance(v, f) }))
    .filter((t) => t.d < 225 && (alive || !gates(w, t.i).locked))
    .sort((a, b) => a.d - b.d)[0]
  if (!host) return
  if (alive) (host.v.arrivals ??= []).push(r)
  else settle(w, host.i, r, r.people)
}
export function frontierTick(w: World) {
  w.v.forEach((v, i) => {
    if (v.mission && v.mission.due <= w.time) report(w, i, v.mission)
    if (v.arrivals?.[0] && v.arrivals[0].until <= w.time) asylum(w, i, 0)
  })
  // One regional crop failure every eight minutes. Strong reserves can save a court.
  if (w.time % 480) return
  const candidates = Object.values(w.forts).filter(
    (f) =>
      f.status === 'Active' &&
      !f.mustered &&
      (f.crown?.rank ?? 0) < 3 &&
      w.v.some((v) => distance(f, v) < 215) &&
      !f.court.ties.includes('Allied'),
  )
  const f = candidates.sort((a, b) => (a.court.grain ?? 0) - (b.court.grain ?? 0))[0]
  if (!f || candidates.length <= 2) return
  f.court.grain = Math.max(0, (f.court.grain ?? 0) - 70)
  if (!f.court.grain) {
    release(w, f)
    f.status = 'Ruins'
    f.hp = 0
    collapse(w, f, rng(w.seed, w.time, 13)() < 0.7)
    notify(w, f.name + ' fell to famine')
  }
}
export function develop(w: World, f: Fort) {
  const c = f.court,
    r = resources(w, f)
  c.base ??= c.nature
  c.grain ??= 40 + r.food * 10
  const season = Math.floor(w.time / 180)
  const bad = rng(w.seed + 'harvest' + season, f.x, f.z)() < 0.32
  const supply = 7 + r.food + Math.floor(c.wealth / 140) - (bad ? 10 : 0)
  c.grain = Math.max(0, Math.min(100, c.grain + supply - Math.ceil(Math.min(160, c.pop) / 15)))
  c.nature =
    c.grain < 20
      ? ['Guarded', 'Warlike'].includes(c.base)
        ? 'Warlike'
        : 'Hospitable'
      : c.grain > 75 && c.base === 'Guarded'
        ? 'Mercantile'
        : c.base
  c.wealth = Math.min(Math.max(400, c.pop * 3), c.wealth + Math.ceil(c.pop / 5) + r.ore + r.wood)
  if (w.time % 60 || f.mustered) return
  const limit = f.crown?.capacity ?? 120 + Math.floor(rng(w.seed + 'capacity', f.x, f.z)() * 101)
  if (c.grain > 10 && c.wealth >= 15 && c.pop < limit) {
    c.wealth -= 15
    c.pop = Math.min(limit, c.pop + Math.ceil(c.pop / 270) + r.food + Math.floor(r.wood / 2))
    const gain = Math.max(
      0,
      Math.min((f.crown ? 120 + f.crown.army * 13 : 240 + Math.floor(limit * 1.5)) - f.max, 3 + r.stone * 2),
    )
    f.max += gain
    f.hp = Math.min(f.max, f.hp + gain + 6)
  } else if (c.grain === 0) c.pop = Math.max(20, c.pop - 2)
}
