import { atRisk, warn, watch } from './raids.ts'
import { connectRamparts } from './ramparts.ts'
export { wall } from './ramparts.ts'
import { geography, tidal } from './geography.ts'
import { develop, threshold, renown } from './frontier.ts'
import {
  type World,
  type Point,
  type Building,
  type Fort,
  type Village,
  distance,
  rng,
  connected,
  served,
  stats,
  notify,
  key,
  defenders,
  mapSeed,
  terrain,
  parcel,
  murmur,
} from './world.ts'

export const goods = ['food', 'stone', 'ore', 'arms', 'cloth', 'timber'] as const
export type Good = (typeof goods)[number]
export const value = { food: 2, stone: 4, ore: 5, arms: 12, cloth: 8, timber: 3 }
export const work = ['Farm', 'Mill', 'Quarry', 'Mine', 'Smithy', 'Weaver', 'Woodlot']
export const protection: Record<string, number> = {
  Well: 20,
  Ditch: 10,
  Shelter: 24,
  Watchtower: 26,
  'Guard Tower': 16,
}
export const profiles = {
  Mercantile: { need: 20, aggression: 0, offer: 'cloth' },
  Hospitable: { need: 10, aggression: 0, offer: 'food' },
  Guarded: { need: 40, aggression: 0.22, offer: 'stone' },
  Warlike: { need: 55, aggression: 0.65, offer: 'ore' },
} as const
export function stores() {
  return {
    food: 84,
    stone: 8,
    ore: 0,
    arms: 3,
    cloth: 0,
    morale: 80,
    hungry: false,
    offers: [] as boolean[],
    favor: [] as number[],
    routes: [] as (Good | '')[],
    raidAfter: 0,
    shipments: 0,
    visitors: 0,
    alarm: '',
    report: '',
  }
}
export type Stores = ReturnType<typeof stores>
export type Court = {
  base?: keyof typeof profiles
  grain?: number
  capacity?: number
  lord: string
  nature: keyof typeof profiles
  pop: number
  trust: number[]
  ties: string[]
  routes: (Good | '')[]
  wealth: number
  cooldown: number
}
export function council(seed: string, f: Point, max: number): Court {
  const r = rng(seed + 'lords', f.x, f.z)
  const nature = (Object.keys(profiles) as (keyof typeof profiles)[])[Math.floor(r() * 4)]
  return {
    nature,
    lord: ['Edda', 'Leofric', 'Isolde', 'Cedric', 'Alys', 'Rowan', 'Edith', 'Oswin'][Math.floor(r() * 8)],
    pop: Math.round(max * 0.31 + r() * 14),
    trust: [],
    ties: [],
    routes: [],
    wealth: 80,
    grain: 40,
    cooldown: 0,
  }
}
export function initialize(w: World) {
  for (const v of w.v) v.stock ??= stores()
  for (const f of Object.values(w.forts)) f.court ??= council(w.seed, f, f.max)
  joinWalls(w)
}
export function joinWalls(w: World) {
  connectRamparts(w.buildings)
}
export function gates(w: World, i: number) {
  const all = w.buildings.filter((b) => b.owner === i && b.kind === 'Gate' && b.hp)
  const closed = all.filter((b) => !b.open).length
  return {
    all,
    closed,
    fraction: closed / Math.max(1, all.length),
    locked: !!closed && closed === all.length,
  }
}
export function protectedBy(w: World, p: Point, owner: number, kind: string) {
  return w.buildings.some(
    (b) => b.owner === owner && b.hp && !b.planned && b.kind === kind && distance(b, p) <= protection[kind],
  )
}
const regions = new Map<string, string>()
export function region(seed: string, p: Point) {
  const original = seed
  if (tidal(seed)) seed = seed.slice(6)
  if (seed.startsWith('marches:')) seed = seed.slice(8)
  if (seed.startsWith('age:')) seed = seed.slice(4)
  const q = parcel(p),
    id = original + '|' + key(q)
  if (!regions.has(id)) {
    const h = terrain(original, q.x, q.z)
    const n = murmur(seed + '|' + key(q)) % 10
    regions.set(
      id,
      tidal(original) && h < 0.4
        ? geography(original).coast(q.x, q.z) < 1
          ? 'Sea'
          : 'River'
        : h > 3
          ? 'Mountains'
          : (tidal(original) ? geography(original).riverBank(q.x, q.z) < 19 : Math.abs(q.x) < 20)
            ? 'Floodplain'
            : n < 4
              ? 'Forest'
              : n < 7
                ? 'Farmland'
                : n < 9
                  ? 'Highlands'
                  : 'Meadow',
    )
  }
  return regions.get(id)!
}
export function resources(w: World, p: Point) {
  const area = region(mapSeed(w), p),
    high = area === 'Mountains' ? 3 : area === 'Highlands' ? 2 : 0
  return {
    area,
    wood: area === 'Forest' ? 4 : 0,
    ore: high,
    stone: high,
    food: ['Floodplain', 'Farmland'].includes(area) ? 3 : area === 'Meadow' ? 1 : 0,
  }
}
export function landInfo(w: World, p: Point) {
  const r = resources(w, p)
  return (
    r.area +
    ' · ' +
    (r.ore
      ? '+' + r.ore + ' ore or stone'
      : r.wood
        ? '+4 timber'
        : r.food
          ? '+' + r.food + ' food'
          : 'normal yields')
  )
}
export function output(w: World, i: number, roads = connected(w, i)) {
  const v = w.v[i],
    s = v.stock,
    { pop, jobs } = stats(w, i)
  const counts: Record<string, number> = {}
  let idle = 0,
    timber = 0,
    stoneBonus = 0,
    oreBonus = 0,
    foodBonus = 0
  for (const b of w.buildings)
    if (b.owner === i && b.hp && !b.planned && work.includes(b.kind)) {
      if (!served(b, roads)) {
        idle++
        continue
      }
      const bonus = resources(w, b)
      if (b.kind === 'Woodlot') timber += 4 + bonus.wood
      if (b.kind === 'Farm') foodBonus += bonus.food
      if (b.kind === 'Mine') oreBonus += bonus.ore
      if (b.kind === 'Quarry') stoneBonus += bonus.stone
      counts[b.kind] = (counts[b.kind] || 0) + 1
    }
  const staff = Math.min(1, (pop + 6) / Math.max(1, jobs))
  const n = (k: string) => Math.ceil((counts[k] || 0) * (0.4 + 0.6 * staff))
  const harvest = n('Farm') * 7 + Math.min(n('Farm'), n('Mill') * 2) * 3 + foodBonus
  const use = Math.ceil(pop / 4) + Math.floor(w.units.filter((u) => u.owner === i).length / 4)
  const ore = n('Mine') * 2 + oreBonus
  const arms = Math.min(
    n('Smithy'),
    Math.floor((s.ore + ore) / 2),
    Math.floor(v.wood / 2),
    Math.max(0, 24 - s.arms),
  )
  const cloth = Math.min(n('Weaver'), Math.max(0, s.food + harvest - use), Math.max(0, 40 - s.cloth))
  return {
    timber: Math.round(timber * (0.5 + 0.5 * staff)),
    food: harvest - use - cloth,
    stone: n('Quarry') * 2 + stoneBonus,
    ore: ore - arms * 2,
    arms,
    cloth,
    harvest,
    use,
    idle,
    staff,
    counts,
  }
}
export function fee(v: Village) {
  return Math.max(0.32, Math.min(1.12, 0.48 + v.stock.morale * 0.0065)) * (v.stock.hungry ? 0.45 : 1)
}
export function enemies(f: Fort, i: number) {
  return i >= 0 && f.status === 'Active' && f.court.ties[i] === 'Hostile'
}
export function war(w: World, i: number, f: Fort, defensive = false) {
  if (enemies(f, i)) return
  if (w.v[i].patron === f.id) delete w.v[i].patron
  if (w.v[i].offer === f.id) delete w.v[i].offer
  if (!defensive) renown(w.v[i], f.court.ties[i] === 'Allied' ? -18 : -6)
  const c = f.court
  c.ties[i] = 'Hostile'
  c.trust[i] = -20
  c.routes[i] = ''
  c.cooldown = w.time + 60
  notify(w, w.v[i].name + ' at war with ' + f.name)
}
function market(w: World, i: number) {
  const roads = connected(w, i)
  return w.buildings.some(
    (b) => b.owner === i && b.hp && !b.planned && b.kind === 'Market' && served(b, roads),
  )
}
export function negotiate(w: World, i: number, f: Fort, j: number) {
  if (f.status !== 'Active') return
  const v = w.v[i],
    c = f.court,
    t = c.trust[i] ?? 0,
    need = threshold(v, c)
  let msg = ''
  if (j === -1) return war(w, i, f)
  if (j === -2) {
    if (v.gold < 40) return notify(w, 'Gifts cost 40 gold', '')
    v.gold -= 40
    c.wealth += 40
    c.trust[i] = Math.min(100, t + 10)
    msg = 'Gift received · trust ' + c.trust[i]
  } else if (j === -3) {
    const truce = enemies(f, i)
    if (t < (truce ? 10 : need)) msg = 'Refused · need ' + (truce ? 10 : need) + ' trust'
    else {
      if (c.ties[i] !== 'Allied') renown(v, truce ? 2 : 4)
      c.ties[i] = truce ? 'Neutral' : 'Allied'
      msg = truce ? 'Truce agreed' : 'Alliance signed'
    }
  } else if (j === -4) {
    c.routes[i] = ''
    msg = 'Route ended'
  } else if (j === -5) {
    if (enemies(f, i) || v.gold < 40 || gates(w, i).locked)
      return notify(w, 'Imports require peace, an open border and 40 gold', '')
    const g = profiles[c.nature].offer
    const n = Math.floor(40 / value[g])
    v.gold -= 40
    v.stock[g] += n
    c.wealth += 40
    c.trust[i] = Math.min(100, t + 2)
    msg = 'Bought ' + n + ' ' + g
  } else if (goods[j]) {
    if (enemies(f, i)) return notify(w, 'Agree to a truce first', '')
    if (!market(w, i)) return notify(w, 'Connect a market to a road first', '')
    c.routes[i] = goods[j]
    msg = 'Export ' + goods[j] + ' every ' + caravanPeriod(w, v, f) + 's'
  }
  v.stock.report = c.lord + ' · ' + msg
  notify(w, v.stock.report)
}
export function treaty(w: World, i: number, j: number, k: string) {
  const a = w.v[i],
    b = w.v[j]
  if (!b || i === j || a.relations[j] === k) return
  const s = a.stock,
    r = b.stock
  if (k === 'Allied' && !s.offers[j]) {
    r.offers[i] = true
    return notify(w, a.name + ' offers ' + b.name + ' an alliance')
  }
  if (k === 'Decline') {
    s.offers[j] = false
    return notify(w, 'Offer declined')
  }
  if (k === 'Neutral' && a.relations[j] === 'Hostile') return notify(w, 'Offer an alliance to end the war')
  if (!['Allied', 'Neutral', 'Hostile'].includes(k)) return
  s.offers[j] = r.offers[i] = false
  a.relations[j] = b.relations[i] = k
  s.favor[j] = r.favor[i] = k === 'Allied' ? 60 : 0
  if (k !== 'Allied') s.routes[j] = r.routes[i] = ''
  notify(w, a.name + ' & ' + b.name + ' · ' + k)
}
function shipment(w: World, i: number, good: Good, other?: Village, c?: Court) {
  const v = w.v[i],
    s = v.stock,
    n = good === 'food' ? 6 : 2,
    price = n * value[good]
  if ((good === 'timber' ? v.wood : s[good]) < n + (good === 'food' ? 15 : 0)) return
  if (other) {
    if (other.gold < price + 80) return
    other.gold -= price
    if (good === 'timber') other.wood += n
    else other.stock[good] += n
  } else if (c) {
    if (c.wealth < price) return
    c.wealth -= price
    c.trust[i] = Math.min(100, (c.trust[i] ?? 0) + 5)
    c.pop = Math.min(c.capacity ?? Math.max(220, c.pop), c.pop + 1)
  }
  if (good === 'timber') v.wood -= n
  else s[good] -= n
  v.gold += price
  s.shipments++
  s.report = 'Sold ' + n + ' ' + good + ' to ' + (other?.name || c?.lord) + ' · +' + price + ' gold'
}
export function caravanPeriod(w: World, a: Point, b: Point) {
  if (!w.wide) return 30
  const d = distance(a, b)
  return d > 800 ? 90 : d > 440 ? 60 : 30
}
function border(w: World, i: number) {
  const v = w.v[i],
    s = v.stock,
    gate = gates(w, i)
  const open = !gate.locked,
    canTrade = open && market(w, i)
  for (const [j, other] of w.v.entries())
    if (v.relations[j] === 'Allied') {
      const r = other.stock,
        blocked = !open || gates(w, j).locked
      if (i < j) {
        s.favor[j] = r.favor[i] = Math.max(0, Math.min(100, (s.favor[j] ?? 60) + (blocked ? -10 : 3)))
        if (!s.favor[j]) {
          treaty(w, i, j, 'Neutral')
          continue
        }
      }
      const good = s.routes[j]
      if (canTrade && !blocked && good && market(w, j) && w.time % caravanPeriod(w, v, other) === 0)
        shipment(w, i, good, other)
    }
  for (const f of Object.values(w.forts)) {
    if (f.status !== 'Active') continue
    const c = f.court,
      good = c.routes[i]
    if (canTrade && good && !enemies(f, i) && w.time % caravanPeriod(w, v, f) === 0)
      shipment(w, i, good, undefined, c)
    if (!open && (good || c.ties[i] === 'Allied')) {
      c.trust[i] = Math.max(-20, (c.trust[i] ?? 0) - 8)
      if (c.ties[i] === 'Allied' && c.trust[i] < 0) {
        c.ties[i] = 'Neutral'
        notify(w, c.lord + ' broke the alliance over closed gates')
      }
    }
    if (open && c.ties[i] === 'Allied' && w.time % 60 === 0) {
      const g = profiles[c.nature].offer
      s[g] += g === 'food' ? 10 : 2
    }
  }
}
export function harvest(w: World, i: number, roads: Set<string>) {
  const v = w.v[i],
    s = v.stock,
    made = output(w, i, roads),
    gate = gates(w, i)
  for (const g of goods) if (g !== 'timber') s[g] = Math.max(0, s[g] + made[g])
  // Fresh food beyond a season's reserve spoils. Other goods keep.
  s.food = Math.min(s.food, foodLimit(w, i, made.use))
  v.wood -= made.arms * 2
  const famine = s.food === 0 && made.food < 0
  if (famine !== s.hungry)
    notify(w, v.name + (famine ? ' · food shortage, growth halted' : ' · food supply restored'))
  s.hungry = famine
  s.morale = Math.max(
    0,
    Math.min(
      100,
      s.morale + (famine ? -7 : 2) + (v.tax === 8 ? 1 : v.tax === 12 ? -1 : 0) - Math.ceil(5 * gate.fraction),
    ),
  )
  if (w.time % 30 === 0) border(w, i)
}
export function councils(w: World) {
  if (w.time % 30) return
  const r = rng(w.seed, w.time, 712)
  for (const f of Object.values(w.forts)) {
    if (f.status !== 'Active') continue
    const c = f.court
    develop(w, f)
    if (w.time % 90 !== 0 || c.cooldown > w.time) continue
    if (f.mustered || !defenders(f)) continue
    const ix = w.v
      .map((v, i) => ({ i, d: distance(f, v) }))
      .filter(({ i, d }) => d <= 190 && c.ties[i] !== 'Allied' && w.v[i].patron !== f.id && atRisk(w, i))
      .sort((a, b) => Number(enemies(f, b.i)) - Number(enemies(f, a.i)) || a.d - b.d)[0]
    if (!ix) continue
    const i = ix.i,
      v = w.v[i],
      trust = c.trust[i] ?? 0
    const threat = w.units.filter((u) => u.hp > 0 && u.owner === i && distance(u, v) < 35).length
    const chance =
      (profiles[c.nature].aggression + Math.max(0, -(v.reputation ?? 0)) / 180) *
      Math.min(1.35, c.pop / 110) *
      Math.max(0.15, 1 - threat / 18) *
      Math.max(0, 1 - trust / 75) *
      (1 - (v.reputation ?? 0) / 85)
    const hostile = enemies(f, i)
    if (w.time >= 270 && (hostile || r() < chance)) {
      const reason = hostile
        ? 'Ongoing war'
        : (c.grain ?? 40) < 20 && c.nature === 'Warlike'
          ? 'Failing harvest · raiding for supplies'
          : (v.reputation ?? 0) < 0
            ? 'Your reputation has angered this court'
            : trust < 0
              ? 'Relations have soured'
              : threat < 5
                ? 'Lightly defended settlement'
                : c.nature === 'Warlike'
                  ? 'Warlike ruler seeking plunder'
                  : 'Guarded ruler distrusts your growing settlement'
      if (!hostile) war(w, i, f, true)
      const at = w.time + (watch(w, i, v) ? 50 : 35)
      c.cooldown = at + 270 + 2 * (v.reputation ?? 0)
      warn(w, i, { id: f.id, at, reason })
    } else if (trust >= threshold(v, c) && c.ties[i] !== 'Hostile' && r() < 0.45) {
      v.stock.report = c.lord + ' seeks an alliance · open Frontier'
    }
  }
  for (const i of w.v.keys()) {
    if (w.time < 270 || w.time % 90 || !atRisk(w, i)) continue
    const open = gates(w, i).all.filter((b) => b.open)
    if (!open.length || r() > 0.22) continue
    const gate = open[Math.floor(r() * open.length)]
    if (watch(w, i, gate) && r() > 0.18) continue
    warn(w, i, {
      gate: { x: gate.x, z: gate.z },
      at: w.time + 15,
      reason: 'Infiltrator spotted at an open gate',
    })
  }
}

const weather = ['Wildfire', 'Storm', 'Flood', 'Earthquake'] as const
export const weatherInterval = 600
export function forecast(w: World) {
  const slot = Math.floor(w.time / weatherInterval)
  // Offset the cycle for each seat so every village sees all four hazards.
  const n = Math.floor(slot / w.v.length) + (slot % w.v.length)
  return {
    kind: weather[n % weather.length],
    i: slot % w.v.length,
    in: (slot + 1) * weatherInterval - w.time,
  }
}

export function foodLimit(w: World, i: number, use: number) {
  return (
    120 + use * 12 + 60 * w.buildings.filter((b) => b.owner === i && b.hp && b.kind === 'Storehouse').length
  )
}
