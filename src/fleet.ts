import { distance, level, notify, type Building, type Point, type World } from './world.ts'
import { goods, value, type Good } from './economy.ts'
import { channel } from './expansion.ts'

export const vessels = {
  Cog: { kind: 'Trader', gold: 90, wood: 30, hp: 100, speed: 1, cargo: 5, gain: 3, range: 0, damage: 0 },
  Galleon: {
    kind: 'Trader',
    gold: 320,
    wood: 85,
    hp: 175,
    speed: 0.75,
    cargo: 12,
    gain: 5,
    range: 0,
    damage: 0,
  },
  Cutter: {
    kind: 'Patrol',
    gold: 165,
    wood: 30,
    hp: 100,
    speed: 1.5,
    cargo: 0,
    gain: 0,
    range: 19,
    damage: 24,
  },
  'War Galley': {
    kind: 'Patrol',
    gold: 390,
    wood: 95,
    hp: 215,
    speed: 0.75,
    cargo: 0,
    gain: 0,
    range: 24,
    damage: 38,
  },
} as const
export type Model = keyof typeof vessels
export const models = Object.keys(vessels) as Model[]
export type Ship = Point & {
  kind: 'Trader' | 'Patrol'
  uid?: number
  model?: Model
  berth?: number
  tier?: number
  export?: Good
  cargo?: Good
  load?: number
  nextLoad?: number
  index: number
  progress?: number
  back: boolean
  hp: number
}

// Fleets saved before individual berths had at most one ship of either kind.
export const modelOf = (t: Ship) => t.model ?? (t.kind === 'Trader' ? 'Cog' : 'Cutter')
export const berthOf = (t: Ship) => t.berth ?? (t.kind === 'Trader' ? 0 : 1)
export const shipId = (t: Ship) => t.uid ?? (t.kind === 'Trader' ? -1 : -2)
export const exportOf = (b: Building, t: Ship) => t.export ?? b.export ?? 'timber'
export const proceeds = (g: Good, n: number) => Math.floor(n * value[g] * 1.6)
export const statsFor = (model: Model, tier = 1) => {
  const h = vessels[model],
    n = tier - 1
  return {
    ...h,
    hp: h.hp + Math.round(h.hp * 0.35) * n,
    cargo: h.cargo + h.gain * n,
    range: h.range ? h.range + 2 * n : 0,
    damage: h.damage + Math.round(h.damage * 0.3) * n,
    gold: Math.ceil(h.gold * (tier === 1 ? 1 : tier === 2 ? 0.8 : 1.3)),
    wood: Math.ceil(h.wood * (tier === 1 ? 1 : tier === 2 ? 0.8 : 1.3)),
  }
}
export const repairCost = (t: Ship) => Math.max(0, Math.ceil((statsFor(modelOf(t), t.tier).hp - t.hp) / 5))
export const salvage = (t: Ship) => Math.floor(vessels[modelOf(t)].gold / 3)
function usable(i: number, b: Building) {
  return b.owner === i && b.kind === 'Harbor' && !!b.hp && !b.planned
}

export function commission(w: World, i: number, b: Building, berth: number, choice: string) {
  if (!usable(i, b) || ![0, 1].includes(berth) || b.fleet?.some((t) => berthOf(t) === berth)) return
  const [name, good] = choice.split('|')
  if (!Object.hasOwn(vessels, name)) return
  const model = name as Model,
    spec = vessels[model]
  if (spec.kind === 'Trader' && !goods.includes(good as Good)) return
  const v = w.v[i]
  if (channel(w, i, b).length < 2) return notify(w, 'Connect a canal to a shore you own', '')
  if (v.gold < spec.gold || v.wood < spec.wood) return notify(w, 'Insufficient gold or timber', '')
  v.gold -= spec.gold
  v.wood -= spec.wood
  const ship: Ship = {
    x: b.x,
    z: b.z,
    uid: ++w.uid,
    model,
    berth,
    tier: 1,
    kind: spec.kind,
    index: 0,
    back: false,
    hp: spec.hp,
  }
  if (ship.kind === 'Trader') ship.export = good as Good
  ;(b.fleet ??= []).push(ship)
  notify(w, model + ' launched', 'build')
}

export function shipOrder(w: World, i: number, b: Building, id: number, order: string, choice: string) {
  if (!usable(i, b)) return
  const t = b.fleet?.find((t) => shipId(t) === id)
  if (!t || t.hp <= 0) return
  const v = w.v[i],
    model = modelOf(t),
    tier = t.tier ?? 1
  if (order === 'shipExport' && t.kind === 'Trader' && goods.includes(choice as Good)) {
    t.export = choice as Good
    notify(w, model + ' · next cargo is ' + choice, '')
  }
  if (order === 'retireShip') {
    v.gold += salvage(t)
    b.fleet = b.fleet!.filter((s) => s !== t)
    notify(w, model + ' retired · +' + salvage(t) + ' gold', 'gold')
  }
  if (order === 'repairShip') {
    const cost = repairCost(t)
    if (!cost || v.wood < cost) return
    v.wood -= cost
    t.hp = statsFor(model, tier).hp
    notify(w, model + ' repaired', 'build')
  }
  if (order === 'upgradeShip' && tier < 3) {
    const next = statsFor(model, tier + 1)
    if (v.gold < next.gold || v.wood < next.wood) return notify(w, 'Insufficient gold or timber', '')
    v.gold -= next.gold
    v.wood -= next.wood
    t.hp += next.hp - statsFor(model, tier).hp
    t.tier = tier + 1
    notify(w, model + ' upgraded to tier ' + t.tier, 'build')
  }
}

function trade(w: World, b: Building, t: Ship, spec: ReturnType<typeof statsFor>, last: number) {
  const v = w.v[b.owner]
  if (!t.index && !t.cargo) {
    const g = exportOf(b, t)
    if (
      (t.nextLoad ?? 0) > w.time ||
      (g === 'timber' ? v.wood : v.stock[g]) < spec.cargo + (g === 'food' ? 20 : 0)
    )
      return false
    if (g === 'timber') v.wood -= spec.cargo
    else v.stock[g] -= spec.cargo
    t.cargo = g
    t.load = spec.cargo
    // Even short channels need time for the offshore leg of the voyage.
    t.nextLoad = w.time + Math.ceil(24 / spec.speed)
  }
  if (t.index === last && t.cargo) {
    const n = t.load ?? 5,
      gold = proceeds(t.cargo, n)
    v.gold += gold
    v.stock.shipments++
    v.stock.report = modelOf(t) + ' sold ' + n + ' ' + t.cargo + ' for ' + gold + ' gold'
    delete t.cargo
    delete t.load
  }
  return true
}

function patrol(w: World, b: Building, t: Ship, spec: ReturnType<typeof statsFor>) {
  const i = b.owner,
    v = w.v[i]
  let rival: Ship | undefined,
    near = spec.range
  for (const other of w.buildings) {
    if (!other.fleet || !other.hp || v.relations[other.owner] !== 'Hostile') continue
    for (const ship of other.fleet) {
      const d = distance(t, ship)
      if (ship.hp > 0 && d <= near) {
        near = d
        rival = ship
      }
    }
  }
  if (rival) {
    rival.hp -= Math.round((spec.damage * 2) / 3)
    return
  }
  const target = w.units.find(
    (u) => u.hp > 0 && (u.enemy === i || v.relations[u.owner] === 'Hostile') && distance(t, u) <= spec.range,
  )
  if (target) {
    target.hp -= spec.damage
    target.hit = w.frame
  }
}

export function sail(w: World) {
  for (const b of w.buildings) {
    if (b.kind !== 'Harbor' || !b.hp || !b.fleet?.length) continue
    const route = channel(w, b.owner, b)
    if (route.length < 2) continue
    for (const ship of b.fleet) {
      if (ship.hp <= 0) continue
      if (ship.index >= route.length) ship.index = 0
      const pos = route[ship.index],
        last = route.length - 1
      const spec = statsFor(modelOf(ship), ship.tier)
      const offset = berthOf(ship) ? 0.76 : -0.76
      const next = route[Math.min(last, ship.index + 1)],
        prev = route[Math.max(0, ship.index - 1)]
      const vertical = Math.abs(next.z - prev.z) >= Math.abs(next.x - prev.x)
      const lane = { x: pos.x + (vertical ? offset : 0), z: pos.z + (vertical ? 0 : offset) }
      const safe = level(w, pos) < 0.4 && level(w, lane) < 0.4
      ship.x = safe ? lane.x : pos.x
      ship.z = safe ? lane.z : pos.z
      if (ship.kind === 'Trader') {
        if (!trade(w, b, ship, spec, last)) continue
      } else patrol(w, b, ship, spec)
      if (!ship.index) ship.back = false
      if (ship.index === last) ship.back = true
      ship.progress = (ship.progress ?? 0) + spec.speed
      const steps = Math.floor(ship.progress)
      ship.progress -= steps
      ship.index = Math.max(0, Math.min(last, ship.index + (ship.back ? -steps : steps)))
    }
  }
  for (const b of w.buildings)
    if (b.fleet?.some((t) => t.hp <= 0)) {
      for (const t of b.fleet) if (t.hp <= 0) notify(w, w.v[b.owner].name + ' lost a ' + modelOf(t), 'clash')
      b.fleet = b.fleet.filter((t) => t.hp > 0)
    }
}
