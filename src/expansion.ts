import {
  distance,
  key,
  lot,
  level,
  notify,
  prices,
  preview,
  parcel,
  type Building,
  type Kind,
  type Point,
  type World,
} from './world.ts'
import { goods, value, type Good } from './economy.ts'

export const layouts = {
  Citadel: [],
  Kingdom: [],
  Hamlet: ['House', 'Farm', 'House', 'Market', 'Farm', 'Workshop'],
  Garrison: ['Barracks', 'Farm', 'Watchtower', 'House', 'Storehouse', 'House'],
}
export type Site = Point & { turn?: boolean; kind?: Kind; royal?: boolean }
export function layout(name: keyof typeof layouts, p: Point, turn: boolean) {
  const cells: Site[] = []
  if (name === 'Citadel' || name === 'Kingdom') {
    const edge = name === 'Kingdom' ? 10 : 5
    let gold = 0,
      wood = 0
    const shops = [
      'House',
      'Farm',
      'Market',
      'House',
      'Workshop',
      'House',
      'Mill',
      'House',
      'Farm',
      'Workshop',
      'Market',
      'Farm',
    ] as const
    for (let j = -edge; j <= edge; j++)
      for (let i = -edge; i <= edge; i++) {
        const x = Math.abs(i),
          z = Math.abs(j),
          d = Math.max(x, z)
        let kind: keyof typeof prices
        if (d === edge) kind = !x || !z ? 'Gate' : x === z || Math.min(x, z) === 5 ? 'Watchtower' : 'Wall'
        else if (!d) kind = 'Outpost'
        else if (!i || !j || x % 3 === 0 || z % 3 === 0) kind = 'Road'
        else if (x === 1 && z === 1)
          kind = j < 0 ? (i < 0 ? 'Barracks' : 'Treasury') : i < 0 ? 'Hall' : 'Storehouse'
        else if (x === 4 && z === 4) kind = j > 0 ? 'Well' : 'Watchtower'
        else if (x === 7 && z === 7) kind = i < 0 ? 'Outpost' : 'Hall'
        else if (x === 5 && z === 5) kind = j < 0 ? 'Shelter' : 'Barracks'
        else kind = shops[(x * 7 + z * 5 + (j < 0 ? 4 : 0) + (i < 0 ? 7 : 0)) % shops.length]
        const cost = prices[kind]
        gold += cost
        wood += Math.ceil(cost / 4)
        cells.push({
          kind,
          ...(!d ? { royal: true } : {}),
          x: p.x + (turn ? j : i) * 3,
          z: p.z + (turn ? -i : j) * 3,
          turn: (x === edge) !== turn,
        })
      }
    return { cells, turn, gold: Math.ceil(gold * 1.3), wood, reason: '' }
  }
  let gold = 0,
    wood = 0
  for (let row = -1; row <= 1; row++) {
    for (let col = -1; col <= 1; col++) {
      const kind = (
        row === 0 ? (col ? 'Road' : 'Outpost') : layouts[name][(row === 1 ? 3 : 0) + col + 1]
      ) as keyof typeof prices
      cells.push({ kind, x: p.x + 3 * (turn ? row : col), z: p.z + 3 * (turn ? -col : row) })
      gold += prices[kind]
      wood += Math.ceil(prices[kind] / 4)
    }
  }
  return { cells, turn, gold: Math.ceil(gold * 1.3), wood, reason: '' }
}
export function blueprint(w: World, i: number, name: keyof typeof layouts, p: Point, turn: boolean) {
  const large = name === 'Citadel' || name === 'Kingdom'
  const plan = layout(name, large ? parcel(p) : p, turn)
  if (large) {
    const plots = new Set(plan.cells.map(lot))
    if ([...plots].some((id) => w.land[id] !== i || id === lot(w.v[i]))) {
      plan.reason =
        name === 'Kingdom'
          ? 'Own a 3 × 3 block outside your home plot'
          : 'Choose a purchased or conquered plot'
      return plan
    }
  }
  const v = w.v[i]
  const occupied = new Map(w.buildings.map((b) => [key(b), b]))
  for (const t of plan.cells) {
    if (lot(t) === lot(v)) plan.reason = 'Place on purchased or conquered land'
    else if (!large && lot(t) !== lot(p)) plan.reason = 'Fit all nine squares inside one plot'
    else if (t.kind === 'Gate' && occupied.has(key(t))) plan.reason = 'Clear the planned entrance first'
    else plan.reason = preview(w, i, t.kind!, t, t, !!t.turn, occupied).reason
    if (plan.reason) return plan
  }
  if (plan.gold > v.gold || plan.wood > v.wood) plan.reason = 'Insufficient gold or timber'
  return plan
}

export const troops = {
  Guard: { tier: 0, price: 40, hp: 90, range: 0, power: 18, delay: 5, speed: 4.6 },
  Archer: { tier: 0, price: 60, hp: 62, range: 15, power: 22, delay: 7, speed: 4.6 },
  Pikeman: { tier: 1, price: 75, hp: 124, range: 0, power: 24, delay: 6, speed: 4.1 },
  Catapult: { tier: 2, price: 165, hp: 78, range: 21, power: 35, delay: 15, speed: 2.6 },
  Cannon: { tier: 3, price: 245, hp: 100, range: 24, power: 54, delay: 18, speed: 2.3 },
}
export type Troop = keyof typeof troops
export function army(w: World, i: number) {
  let tier = 0,
    cap = 8
  for (const b of w.buildings)
    if (b.owner === i && b.hp && b.kind === 'Barracks') {
      tier = Math.max(tier, b.tier)
      cap += 6 * b.tier
    }
  const v = w.v[i]
  const manpower =
    v.residents === undefined ? cap : Math.max(4, Math.floor((v.residents + (v.settlers ?? 0)) / 5))
  return { tier, cap: Math.min(manpower, cap), places: cap, manpower }
}
export const damageList = (w: World, i: number) =>
  w.buildings.filter((b) => b.owner === i && !b.planned && b.hp < 100).sort((a, b) => a.hp - b.hp)

// Balances are pooled. Each working vault holds an equal share, with the keep as fallback.
export function vaults(w: World, i: number, kind: string) {
  return w.buildings.filter((b) => b.owner === i && b.kind === kind && b.hp && !b.planned)
}
export function loot(w: World, b: Building, limit: number, recipient?: number) {
  const v = w.v[b.owner],
    other = recipient === undefined ? undefined : w.v[recipient]
  const resource = b.kind === 'Storehouse'
  const count = vaults(w, b.owner, resource ? 'Storehouse' : 'Treasury').length
  if (b.kind === 'Keep' && count) return ''
  const amount = (g: Good) => (g === 'timber' ? v.wood : v.stock[g])
  const good = goods.reduce((a, g) => (amount(a) * value[a] >= amount(g) * value[g] ? a : g))
  const n = Math.min(
    Math.ceil((resource ? amount(good) : v.gold) / Math.max(1, count)),
    resource ? Math.floor(limit / value[good]) : limit,
  )
  if (!n) return ''
  if (!resource) {
    v.gold -= n
    if (other) other.gold += n
  } else if (good === 'timber') {
    v.wood -= n
    if (other) other.wood += n
  } else {
    v.stock[good] -= n
    if (other) other.stock[good] += n
  }
  return (resource ? good : 'Gold') + ' ' + n
}

export type Ship = Point & {
  kind: 'Trader' | 'Patrol'
  index: number
  back: boolean
  cargo?: Good
  hp: number
}
const banks = [
  [0, -3],
  [0, 3],
  [-3, 0],
  [3, 0],
]
// Choose a navigable course with a bias towards the requested heading. A bend
// may require a sideways leg, or even a short turn away from the destination.
function course(w: World, start: Point, north: boolean) {
  const direction = north ? -1 : 1
  const seen = new Set([key(start)])
  const queue = [[start]]
  let best = queue[0],
    score = -Infinity
  for (let j = 0; j < queue.length; j++) {
    const path = queue[j],
      last = path.at(-1)!
    const reach = distance(start, last)
    const value =
      reach + direction * (last.z - start.z) * 0.72 - 0.23 * path.length - Math.max(-2, level(w, last))
    if (value > score) {
      score = value
      best = path
    }
    if (path.length >= 13) continue
    for (const [dx, dz] of banks) {
      const p = { x: last.x + dx, z: last.z + dz },
        id = key(p)
      if (seen.has(id)) continue
      seen.add(id)
      if (level(w, p) < 0.4 && level(w, { x: p.x - dx / 2, z: p.z - dz / 2 }) < 0.4) queue.push([...path, p])
    }
  }
  return best
}
// Follow owned canals to an owned shore. Open water beyond the mouth is shared.
export function channel(w: World, i: number, harbor: Point & { north?: boolean }) {
  const canals = new Set(w.buildings.filter((b) => b.kind === 'Canal' && b.hp && b.owner === i).map(key))
  const paths: Point[][] = [[{ x: harbor.x, z: harbor.z }]]
  let fallback: Point[] = []
  for (let n = 0; n < paths.length; n++) {
    const path = paths[n],
      last = path.at(-1)!
    for (const [dx, dz] of banks) {
      const p = { x: last.x + dx, z: last.z + dz }
      if (w.land[lot(p)] !== i) continue
      if (level(w, p) < 0.4) {
        if (w.geography) {
          const sailing = course(w, p, !!harbor.north)
          if (sailing.length < 2) continue
          const route = [...path.slice(1), ...sailing]
          if (sailing.length >= 10) return route
          if (route.length > fallback.length) fallback = route
          continue
        }
        const route = [...path.slice(1), p]
        for (let k = 1; k <= 12; k++) {
          const next = { x: p.x, z: p.z + (harbor.north ? -3 : 3) * k }
          if (level(w, next) >= 0.4) break
          route.push(next)
        }
        return route
      }
      if (canals.delete(key(p))) paths.push([...path, p])
    }
  }
  return fallback
}
export function launch(w: World, i: number, b: Building, patrol: boolean, good: string) {
  const v = w.v[i],
    cost = patrol ? 165 : 90
  if (b.owner !== i || !b.hp || b.kind !== 'Harbor') return
  if (channel(w, i, b).length < 2) return notify(w, 'Connect a canal to a shore you own', '')
  if (v.gold < cost || v.wood < 30) return notify(w, 'Insufficient gold or timber', '')
  const kind = patrol ? 'Patrol' : 'Trader'
  b.fleet ??= []
  if (b.fleet.some((s) => s.kind === kind) || (!patrol && !goods.includes(good as Good))) return
  v.gold -= cost
  v.wood -= 30
  b.fleet.push({ x: b.x, z: b.z, kind, index: 0, back: false, hp: 100 })
  if (!patrol) b.export = good as Good
  notify(w, kind + ' launched', 'build')
}
export function sail(w: World) {
  for (const b of w.buildings) {
    if (b.kind !== 'Harbor' || !b.hp || !b.fleet?.length) continue
    const i = b.owner,
      v = w.v[i],
      route = channel(w, i, b)
    if (route.length < 2) continue
    for (const ship of b.fleet) {
      if (ship.index >= route.length) ship.index = 0
      const pos = route[ship.index]
      const offset = ship.kind === 'Trader' ? -0.75 : 0.75
      const next = route[Math.min(route.length - 1, ship.index + 1)],
        prev = route[Math.max(0, ship.index - 1)]
      const vertical = Math.abs(next.z - prev.z) >= Math.abs(next.x - prev.x)
      const lane = { x: pos.x + (vertical ? offset : 0), z: pos.z + (vertical ? 0 : offset) }
      const safe = level(w, pos) < 0.4 && level(w, lane) < 0.4
      ship.x = safe ? lane.x : pos.x
      ship.z = safe ? lane.z : pos.z
      if (ship.kind === 'Trader') {
        const g = b.export || 'timber'
        if (!ship.index && !ship.cargo) {
          if ((g === 'timber' ? v.wood : v.stock[g]) < (g === 'food' ? 25 : 5)) continue
          if (g === 'timber') v.wood -= 5
          else v.stock[g] -= 5
          ship.cargo = g
        }
        if (ship.index === route.length - 1 && ship.cargo) {
          const gold = 8 * value[ship.cargo]
          v.gold += gold
          v.stock.shipments++
          v.stock.report = 'Ship sold 5 ' + ship.cargo + ' for ' + gold + ' gold'
          delete ship.cargo
        }
      } else {
        const target = w.units.find(
          (u) => u.hp > 0 && (u.enemy === i || v.relations[u.owner] === 'Hostile') && distance(ship, u) < 19,
        )
        if (target) {
          target.hp -= 24
          target.hit = w.frame
        }
        for (const other of w.buildings)
          if (other.fleet && other.hp && v.relations[other.owner] === 'Hostile') {
            const rival = other.fleet.find((s) => distance(ship, s) < 15)
            if (rival) rival.hp -= 16
            other.fleet = other.fleet.filter((s) => s.hp > 0)
          }
      }
      if (!ship.index) ship.back = false
      if (ship.index === route.length - 1) ship.back = true
      ship.index += ship.back ? -1 : 1
    }
  }
}
