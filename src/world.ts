import { Ground } from './ground.ts'
import { Formation, cell } from './spatial.ts'
import { commission, shipOrder, sail, type Ship } from './fleet.ts'
import { type Warning, approach, bearing, recordRaid, respond } from './raids.ts'
import { tower, masonry, directions, connectRamparts } from './ramparts.ts'
import { rng, murmur } from './random.ts'
export { rng, murmur } from './random.ts'
import { geography, tidal, coastPoint, waterways } from './geography.ts'
import { crowd, walkHero, spawnAt, sentries } from './crowd.ts'
import { take, answerDemand, theftTick, type Demand, type Pursuit } from './theft.ts'
import { districts } from './districts.ts'
import {
  administration,
  onTradeRoad,
  isRemote,
  buffer,
  discovered,
  found,
  sovereign,
  pledge,
  release,
  politics,
  settlers,
  type Crown,
} from './realms.ts'
import {
  army,
  blueprint,
  damageList,
  layouts,
  loot,
  troops,
  vaults,
  type Site,
  type Troop,
} from './expansion.ts'
import {
  asylum,
  collapse,
  dispatch,
  frontierTick,
  known,
  renown,
  type Mission,
  type Refugees,
  type Report,
} from './frontier.ts'
import { protection, type Good } from './economy.ts'
import {
  type Stores,
  type Court,
  stores,
  work,
  council,
  initialize,
  war,
  enemies,
  negotiate,
  treaty,
  gates,
  goods,
  resources,
  output,
  harvest,
  councils,
  forecast,
  weatherInterval,
  fee,
  wall,
  joinWalls,
  protectedBy,
} from './economy.ts'
export type Point = { x: number; z: number }
export const names = ['Harborkeep', 'Ironvale', 'Greenford', 'Ashwick']
export const colors = ['#338fa4', '#c44938', '#719840', '#8b66a7']
export const prices = {
  Hall: 185,
  Barracks: 125,
  Treasury: 100,
  Storehouse: 75,
  Moat: 22,
  Drawbridge: 55,
  Canal: 24,
  Harbor: 125,
  Woodlot: 42,
  Farm: 35,
  Mill: 50,
  Quarry: 48,
  Mine: 54,
  Smithy: 65,
  Weaver: 45,
  Ditch: 16,
  Shelter: 50,
  Gate: 38,
  Road: 4,
  House: 35,
  Workshop: 60,
  Market: 65,
  Well: 25,
  Watchtower: 70,
  'Guard Tower': 110,
  Wall: 18,
  Outpost: 95,
  Bridge: 45,
}
export type Kind = keyof typeof prices | 'Keep'
export type Building = Point & {
  gateHit?: number
  siegeHit?: number
  district?: string
  fleet?: Ship[]
  export?: Good
  north?: boolean
  scenery?: boolean
  royal?: boolean
  corner?: boolean
  links?: number
  open?: boolean
  paved?: boolean
  turn?: boolean
  planned?: boolean
  public?: boolean
  kind: Kind
  owner: number
  hp: number
  tier: number
}
export type Fort = Point & {
  foundingCity?: boolean
  terrainKey?: string
  breaches?: Record<string, number>
  crown?: Crown
  court: Court
  id: string
  name: string
  hp: number
  max: number
  owner: number
  mustered?: boolean
  quiet?: number
  status: 'Active' | 'Defeated' | 'Annexed' | 'Ruins'
}
export type Unit = Point & {
  id?: number
  role?: Troop | 'Raider' | 'Sentry'
  post?: string
  order?: 'Patrol' | 'March' | 'Hold' | 'Withdraw'
  cooldown?: number
  state?: string
  facing?: number
  hit?: number
  owner: number
  hp: number
  target: Point
  enemy: number
}
export type EventKind = 'Wildfire' | 'Flood' | 'Earthquake' | 'Raid' | 'Aid' | 'Storm'
export type Hazard = Point & { kind: EventKind; end: number; owner: number; source?: string; court?: string }
export type Village = Point & {
  reputation?: number
  demand?: Demand
  warning?: Warning
  raidLog?: { at: number; message: string }[]
  reprisal?: { id: string; at: number }
  scout?: number
  reports?: Record<string, Report>
  mission?: Mission
  arrivals?: Refugees[]
  residents?: number
  patron?: string
  offer?: string
  settlers?: number
  stock: Stores
  name: string
  gold: number
  wood: number
  tax?: number
  honors?: number
  hero: Point & {
    energy?: number
    sneak?: boolean
    pursuit?: Pursuit
    block?: boolean
    ready?: number
    hp: number
    carry: string
    mounted: boolean
  }
  relations: string[]
}
export type Citizen = Point & { owner: number; id: number; job: string; dest: Point; wait: number }
export type Bolt = Point & {
  id?: number
  hero?: boolean
  siege?: boolean
  dx: number
  dz: number
  range: number
  owner: number
  power: number
}
export type World = {
  party?: import('./checkpoints').Party
  domains?: Record<string, string>
  chronicle?: string[]
  land: Record<string, number>
  wide?: boolean
  geography?: 1
  legacy?: boolean
  frame: number
  uid: number
  citizens: Citizen[]
  bolts: Bolt[]
  sieges: Record<string, { by: number; progress: number }>

  seed: string
  v: Village[]
  buildings: Building[]
  forts: Record<string, Fort>
  units: Unit[]
  events: Hazard[]
  rocks: (Point & { until?: number; owner?: number })[]
  time: number
  news: string
  seq: number
  sound: string
}
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const snap = (n: number) => Math.round(n / 3) * 3
export const chunk = (n: number) => Math.floor((n + 24) / 48)
const phase = new Map<string, number>()
export function terrain(seed: string, x: number, z: number) {
  if (tidal(seed)) return geography(seed).height(x, z)
  const wide = seed.startsWith('marches:')
  if (wide) seed = seed.slice(8)
  const ancient = seed.startsWith('age:')
  if (ancient) seed = seed.slice(4)
  const old = seed.startsWith('legacy:')
  if (old) seed = seed.slice(7)
  if (!phase.has(seed)) phase.set(seed, (murmur(seed) % 628) / 100)
  const a = phase.get(seed)!,
    d = Math.abs(x),
    r = old ? Math.max(0, Math.abs(z - 18) - 30) : Math.max(0, Math.abs(z - 66) - (ancient ? 505 : 186))
  const bank = Math.abs(x - Math.min(10, r * 0.12) * Math.sin(z * 0.04 + a)) - 4
  // Beyond the mountain belt, new worlds open onto a second ring of fertile plains.
  // Preserve the old terrain function for campaigns created before the wider map.
  const edge = Math.max(d, Math.abs(z - 66))
  const foothills = wide ? Math.min(1, Math.max(0, (690 - edge) / 100, (edge - 1250) / 125)) : 1
  const coast =
    foothills *
    Math.min(1, Math.max(0, (old ? Math.max(d, r) - 62 : Math.max(d - (ancient ? 525 : 190), r)) / 38))
  const h =
    Math.sin(x * 0.052 + a) * Math.cos(z * 0.075) +
    Math.sin(z * 0.029 + a) * 0.8 +
    Math.cos(x * 0.026 - z * 0.02) * 0.6
  return (
    Math.min(1, bank * 0.68) +
    Math.min(1, Math.max(0, (bank - 2) / 6)) *
      coast *
      (h * 4 + Math.max(0, h - 0.55) ** 2 * 5 + 0.45 * Math.sin(x + z))
  )
}
export const SIZE = 33
export const parcel = (p: Point) => ({ x: Math.round(p.x / SIZE) * SIZE, z: Math.round(p.z / SIZE) * SIZE })
export const key = (p: Point) => p.x + ',' + p.z
export const lot = (p: Point) => key(parcel(p))
export const decode = (k: string) => {
  const [x, z] = k.split(',').map(Number)
  return { x, z }
}
export const mapSeed = (w: World) =>
  w.legacy
    ? 'legacy:' + w.seed
    : w.geography
      ? waterways(w.seed)
      : w.domains
        ? (w.wide ? 'marches:age:' : 'age:') + w.seed
        : w.seed
export const level = (w: World, p: Point) => terrain(mapSeed(w), p.x, p.z)
const adjacent = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]
export function frontier(seed: string, i: number, j: number, capital = false): Fort | null {
  const x = i * SIZE,
    z = j * SIZE
  if (
    !capital &&
    (Math.abs(i) % 3 !== 2 || j % 3 !== 0 || (Math.abs(i) === 2 && (j === 0 || j === 3 || j === 6)))
  )
    return null
  const original = tidal(seed) ? 'age:' + seed.slice(6) : seed.startsWith('marches:') ? seed.slice(8) : seed
  const rand = rng(original, i, j),
    n = Math.floor(rand() * 3)
  if (tidal(seed) ? !geography(seed).flat(x, z, 12) : terrain(seed, x, z) < 0.7) return null
  const max = [130, 215, 320][n] + Math.floor(rand() * 45)
  return {
    ...(tidal(seed) ? { terrainKey: seed } : {}),
    court: council(original, { x, z }, max),
    id: 'c' + key({ x, z }),
    x,
    z,
    hp: max,
    max,
    status: 'Active',
    owner: -1,
    name:
      ['Briar', 'Ash', 'Silver', 'Oak', 'Elder', 'West', 'Moss', 'North'][Math.floor(rand() * 8)] +
      ['ford', 'wick', 'mere', 'haven', 'fell', 'gate', 'by', 'bridge'][Math.floor(rand() * 8)] +
      ' ' +
      ['Hamlet', 'Hold', 'Citadel'][n],
  }
}
export function explore(w: World, p: Point, r = 4) {
  const a = Math.round(p.x / SIZE),
    b = Math.round(p.z / SIZE)
  for (let i = a - r; i <= a + r; i++)
    for (let j = b - r; j <= b + r; j++) {
      const f = frontier(mapSeed(w), i, j)
      if (
        f &&
        !w.forts[f.id] &&
        !sovereign(w, f) &&
        !w.v.some((v) => distance(v, f) < 65) &&
        !w.buildings.some((b) => b.public && distance(b, f) < 15) &&
        w.land[lot(f)] === undefined &&
        (!w.legacy || Object.values(w.forts).every((t) => distance(f, t) > 72))
      ) {
        discovered(w, f)
        tiles.delete(w)
      }
    }
}
export function migrate(w: World) {
  initialize(w)
  // Older earthquake boulders used to obstruct paths indefinitely.
  w.rocks = (w.rocks ?? []).filter((p) => p.until !== undefined && p.until > w.time)
  if (Object.hasOwn(w, 'land')) return w
  Object.assign(w, { legacy: true, land: {}, sieges: {}, bolts: [], citizens: [], frame: w.time * 5, uid: 0 })
  w.v.forEach((v, i) => (w.land[lot(v)] = i))
  for (const f of Object.values(w.forts))
    if (f.status === 'Annexed' || f.status === 'Ruins') w.land[lot(f)] ??= f.owner
  for (const b of w.buildings) {
    if (b.kind === 'Road' || b.kind === 'Bridge') {
      if (w.land[lot(b)] !== b.owner) b.public = true
    } else w.land[lot(b)] ??= b.owner
  }
  for (const u of w.units) u.id = ++w.uid
  return w
}
export function survey(w: World, i: number, p: Point) {
  const center = parcel(p),
    id = key(center),
    owner = w.land[id]
  const fort =
    sovereign(w, p) ??
    Object.values(w.forts).find((t) => lot(t) === id && ['Active', 'Defeated'].includes(t.status)) ??
    (owner === undefined &&
    !w.legacy &&
    !w.forts['c' + id] &&
    (!w.domains ||
      (!w.v.some((v) => distance(v, center) < buffer(w, v)) &&
        !w.buildings.some((b) => b.public && lot(b) === id) &&
        level(w, center) > 0.8)) &&
    !w.v.some((v) => distance(v, center) < 65) &&
    !w.buildings.some((b) => b.public && distance(b, center) < 15)
      ? frontier(mapSeed(w), center.x / SIZE, center.z / SIZE)
      : null)
  const linked = adjacent.some(
    ([x, z]) => w.land[key({ x: center.x + x * SIZE, z: center.z + z * SIZE })] === i,
  )
  const held = Object.values(w.land).filter((v) => v === i).length
  // Larger borders require more land surveying and administration.
  const price = 100 + 25 * held + 12 * (held - 1) ** 2 + (w.domains ? 12 * Math.max(0, held - 4) ** 2 : 0)
  return { center, id, owner, fort, linked, price }
}
export function connected(w: World, i: number) {
  const roads = new Set(
    w.buildings
      .filter(
        (b) =>
          b.hp &&
          (b.owner === i || b.public) &&
          (['Road', 'Bridge'].includes(b.kind) || (['Gate', 'Drawbridge'].includes(b.kind) && b.open)),
      )
      .map(key),
  )
  const q: Point[] = [w.v[i], ...w.buildings.filter((b) => b.owner === i && b.kind === 'Outpost' && b.hp)]
  for (const f of Object.values(w.forts))
    if (f.owner === i && f.status === 'Annexed')
      for (const [x, z] of adjacent) q.push({ x: f.x + x * 3, z: f.z + z * 3 })
  const found = new Set<string>()
  for (let n = 0; n < q.length; n++)
    for (const [x, z] of adjacent) {
      const p = { x: q[n].x + x * 3, z: q[n].z + z * 3 },
        id = key(p)
      if (roads.has(id) && !found.has(id)) {
        found.add(id)
        q.push(p)
      }
    }
  return found
}
export function served(p: Point, roads: Set<string>) {
  for (let x = -3; x <= 3; x += 3)
    for (let z = -3; z <= 3; z += 3) if (roads.has(key({ x: p.x + x, z: p.z + z }))) return true
  return false
}
export function stats(w: World, i: number) {
  let beds = 0,
    jobs = 0,
    waiting = 0
  for (const b of w.buildings)
    if (b.owner === i) {
      if (b.planned) waiting++
      else if (b.hp) {
        if (b.kind === 'House') beds += 4 * b.tier
        if (work.includes(b.kind)) jobs += 2
        if (b.kind === 'Workshop' || b.kind === 'Market') jobs += 3 * b.tier
      }
    }
  const pop = (w.v[i].residents ?? beds) + (w.v[i].settlers ?? 0)
  return { pop, beds, jobs, waiting, plots: Object.values(w.land).filter((n) => n === i).length }
}
export function defaultSeat(i: number) {
  return { x: i % 2 ? 66 : -66, z: i >= 2 ? 132 : 0 }
}
export function realm(seed: string, labels: string[], starts: Point[] = []): World {
  const w: World = {
    domains: {},
    wide: true,
    geography: 1,
    land: {},
    sieges: {},
    frame: 0,
    uid: 0,
    citizens: [],
    bolts: [],
    seed,
    v: [],
    buildings: [],
    forts: {},
    units: [],
    events: [],
    rocks: [],
    time: 0,
    news: 'Your council awaits orders.',
    seq: 0,
    sound: '',
  }
  labels.forEach((name, i) => {
    const { x, z } = starts[i] ?? defaultSeat(i)
    w.land[key({ x, z })] = i
    w.v.push({
      x,
      z,
      name,
      stock: stores(),
      residents: 8,
      gold: 460,
      wood: 200,
      hero: { x, z: z + 8, hp: 100, carry: '', mounted: false },
      relations: labels.map(() => 'Neutral'),
    })
    function add(kind: Kind, a: number, b: number) {
      w.buildings.push({ x: x + a, z: z + b, owner: i, hp: 100, kind, tier: 1 })
    }
    add('Keep', 0, 0)
    add('Farm', -9, -3)
    add('House', -6, 3)
    add('House', 6, 3)
    add('Workshop', -6, -3)
    add('Market', 6, -3)
    for (let t = -9; t <= 9; t += 3) if (t) add('Road', 0, t)
    for (let t = -12; t <= 12; t += 3) if (t) add('Road', t, 0)
    for (let k = 0; k < 3; k++) recruit(w, i)
  })
  const custom = w.v.some((v, i) => distance(v, defaultSeat(i)) > 0)
  if (custom) {
    const used = new Set(w.buildings.map(key))
    for (const [i, v] of w.v.entries()) {
      if (!onTradeRoad(v)) continue
      // A public route to the river, with a bridge crossing the main channel.
      const center = snap(geography(mapSeed(w)).river(v.z))
      for (let x = Math.min(v.x, center - 12); x <= Math.max(v.x, center + 12); x += 3) {
        const p = { x, z: v.z }
        if (used.has(key(p))) continue
        used.add(key(p))
        w.buildings.push({
          ...p,
          kind: level(w, p) < 0.4 ? 'Bridge' : 'Road',
          owner: w.land[lot(p)] ?? i,
          public: true,
          hp: 100,
          tier: 3,
        })
      }
    }
  } else {
    for (const z of labels.length > 2 ? [0, 132] : [0]) {
      for (let x = -51; x <= 51; x += 3)
        w.buildings.push({
          x,
          z,
          kind: Math.abs(x) <= 3 ? 'Bridge' : 'Road',
          owner: z ? 2 : 0,
          tier: 3,
          hp: 100,
          public: true,
        })
    }
    if (labels.length > 2)
      for (const x of [-66, ...(labels.length === 4 ? [66] : [])])
        for (let z = 12; z <= 120; z += 3)
          w.buildings.push({ x, z, kind: 'Road', owner: x < 0 ? 0 : 1, hp: 100, tier: 1, public: true })
  }
  explore(w, { x: 0, z: 66 }, 13)
  found(w)
  for (const v of w.v) if (isRemote(v)) explore(w, v, 6)
  tiles.delete(w)
  for (let i = 0; i < w.v.length; i++) populate(w, i)
  return w
}
function recruit(w: World, i: number, role: Troop = 'Guard') {
  const v = w.v[i],
    spot = spawnAt(
      w,
      { x: v.x - 2 - (w.units.filter((u) => u.owner === i).length % 5), z: v.z + 5 },
      role,
      (a, p, r) => !obstacle(w, p, r) && index(w).crossing(v, p),
    )
  if (!spot) return false
  const { x, z } = spot
  w.units.push({
    id: ++w.uid,
    role,
    order: 'Patrol',
    x,
    z,
    hp: troops[role].hp,
    owner: i,
    target: { x, z },
    enemy: -1,
  })
  return true
}
export function income(w: World, i: number) {
  let gold = 3,
    wood = 2
  for (const b of w.buildings)
    if (b.hp > 0 && !b.planned && b.owner === i) {
      if (b.kind === 'House' || b.kind === 'Market') gold += b.tier * (b.kind === 'Market' ? 3 : 2)
      if (b.kind === 'Workshop') wood += b.tier * (3 + resources(w, b).wood / 2)
    }
  for (const f of Object.values(w.forts))
    if (f.owner === i && f.status === 'Annexed') {
      gold += 14
      wood += 7
    }
  // A staffed treasury collects a small share of previously lost taxes.
  if (w.buildings.some((b) => b.kind === 'Treasury' && b.owner === i && b.hp)) gold += Math.ceil(gold * 0.06)
  const { pop, jobs } = stats(w, i)
  if (w.domains) gold = Math.min(gold, 6 + Math.floor(pop * 0.94))
  const tax = w.v[i].tax ?? 10
  const gate = gates(w, i),
    multiplier = fee(w.v[i]) * (1 - 0.38 * gate.fraction)
  const extraSoldiers = Math.max(0, w.units.filter((u) => u.owner === i).length - 3)
  const upkeep = Math.floor(pop * 0.39) + extraSoldiers
  const staffed = Math.min(1, (pop + 4) / Math.max(1, jobs))
  // Keep early revenue intact. As towns grow, a larger share of new taxes stays local.
  const gross = Math.max(3, Math.round(((gold + Math.min(pop, jobs) / 4 - upkeep) * tax * multiplier) / 10))
  const taxable = w.domains && gross > 22 ? Math.floor(16 + Math.sqrt(6 * (gross - 16))) : gross
  const administration = w.domains ? Math.max(0, Object.values(w.land).filter((n) => n === i).length - 2) : 0
  const payroll = w.domains ? Math.ceil(extraSoldiers / 5) : 0
  return {
    gross,
    administration,
    payroll,
    local: gross - taxable,
    gold: Math.max(3, taxable - administration - payroll),
    wood: Math.max(2, Math.round(wood * (0.55 + 0.45 * staffed))) + output(w, i).timber,
  }
}
export function threat(w: World) {
  const scores = w.v.map(
    (v, i) => v.gold + income(w, i).gold * 16 + w.units.filter((u) => u.owner === i).length * 30,
  )
  const sorted = [...scores].sort((a, b) => b - a)
  return sorted[0] > sorted[1] * 1.65 ? scores.indexOf(sorted[0]) : -1
}
export function requirements(w: World, b: Building, roads = connected(w, b.owner)) {
  return (['Road', 'Well', 'Market', 'Watchtower'] as Kind[]).map((k, i) =>
    i === 0
      ? served(b, roads)
      : w.buildings.some(
          (t) =>
            !t.planned &&
            t.hp > 0 &&
            t.owner === b.owner &&
            (k === 'Watchtower' ? tower(t.kind) : t.kind === k) &&
            distance(t, b) <= [4.4, protection.Well, 15, protection[t.kind]][i],
        ),
  )
}
export function notify(w: World, msg: string, sound = 'horn') {
  w.news = msg
  w.seq++
  w.sound = sound
}
function trigger(w: World, i: number, kind: EventKind, p: Point = w.v[i], attacker?: Fort, reason?: string) {
  const v = w.v[i],
    r = rng(w.seed, w.time, w.seq)
  let { x, z } = p
  if (kind === 'Wildfire') {
    const homes = w.buildings.filter(
      (b) =>
        b.owner === i &&
        b.hp &&
        !b.planned &&
        ['House', 'Farm', 'Workshop', 'Market', 'Mill', 'Weaver'].includes(b.kind),
    )
    const b = homes[Math.floor(r() * homes.length)] || v
    if (protectedBy(w, b, i, 'Well')) {
      v.stock.alarm = 'Well crews prevented wildfire at ' + key(b)
      return notify(w, v.name + ' · ' + v.stock.alarm, 'build')
    }
    x = b.x
    z = b.z
  }
  if (kind === 'Storm' || kind === 'Flood') {
    const flood = kind === 'Flood'
    if (flood) {
      if (w.geography) {
        const shore = coastPoint(mapSeed(w), v, 54)
        if (shore) {
          x = shore.x
          z = shore.z
        } else x = snap(geography(mapSeed(w)).river(z))
      } else x = 0
    }
    let saved = 0,
      hit = 0
    for (const b of w.buildings) {
      if (
        b.owner !== i ||
        !b.hp ||
        b.public ||
        b.planned ||
        ['Road', 'Keep', 'Ditch', 'Shelter', 'Wall', 'Gate', 'Well'].includes(b.kind)
      )
        continue
      if (
        flood ? (b.kind !== 'Farm' && Math.abs(b.x - x) > 12) || Math.abs(b.z - z) > 24 : distance(b, v) > 26
      )
        continue
      if (protectedBy(w, b, i, flood ? 'Ditch' : 'Shelter')) {
        saved++
        continue
      }
      hit++
      b.hp = Math.max(0, b.hp - (b.kind === 'Bridge' ? 100 : flood ? 45 : 30))
    }
    v.stock.alarm = kind + ' · ' + saved + ' protected, ' + hit + ' damaged'
    v.stock.morale = Math.max(0, v.stock.morale - Math.min(12, hit * 2))
    if (!hit && saved) return notify(w, v.name + ' · ' + v.stock.alarm, 'build')
  }
  if (kind === 'Earthquake') {
    for (const b of w.buildings)
      if (!b.public && b.owner === i && distance(b, v) < 30 && !protectedBy(w, b, i, 'Shelter'))
        b.hp = Math.max(0, b.hp - (b.kind === 'Wall' ? 70 : 12))
    w.rocks = w.rocks.filter((t) => t.owner !== i)
    for (let k = 0; k < 9; k++) {
      const p = { x: x + r() * 28 - 14, z: z + r() * 28 - 14 }
      if (!protectedBy(w, p, i, 'Shelter') && !obstacle(w, p, 0.4))
        w.rocks.push({ ...p, until: w.time + 60, owner: i })
    }
  }
  if (kind === 'Raid') {
    if (w.events.some((e) => e.kind === 'Raid' && e.owner === i))
      return notify(w, 'A raid is already in progress', '')
    const ally = Object.values(w.forts).some((f) => f.status === 'Active' && f.court.ties[i] === 'Allied')
    // Small early villages need time to establish production and post guards.
    const m = stats(w, i)
    const power = Math.max(
      2,
      Math.min(
        18,
        2 +
          Math.floor(w.time / 420) +
          Math.floor(m.pop / 60) +
          Math.floor((m.plots - 1) / 2) -
          Math.trunc((v.reputation ?? 0) / 12),
      ),
    )
    const aid = Math.min(power - 1, (ally && !gates(w, i).locked ? 2 : 0) + (v.patron ? 4 : 0))
    const strength = attacker ? Math.min(power, defenders(attacker)) : power
    const requested = Math.max(1, strength - aid)
    const origin = attacker ?? { x: x - 100, z }
    const group = approach(
      w,
      i,
      origin,
      requested,
      (p) =>
        index(w).land(p.x, p.z) &&
        !obstacle(w, p, 0.6) &&
        !nearbyForts(w, p).some((f) => f.status === 'Active' && distance(f, p) < 5) &&
        !w.units.some((u) => distance(u, p) < 1.2),
    )
    const count = group.length
    v.stock.raidAfter = w.time + 180 + (v.reputation ?? 0) * 1.5
    if (!count) {
      const message = (attacker?.name ?? 'Raid') + ' · no route to your border'
      recordRaid(w, i, message)
      return notify(w, message)
    }
    const stopped = strength - requested
    const source =
      (attacker ? attacker.name + ' · ' + reason : 'Local raid started in Events') +
      ' · ' +
      count +
      ' from ' +
      bearing(v, group[0]) +
      (stopped ? ' · allies stopped ' + stopped : '')
    recordRaid(w, i, source)
    w.events.push({
      kind,
      x,
      z,
      owner: i,
      end: w.time + 45 + Math.ceil(Math.max(0, distance(v, group[0]) - 24) / 3),
      source,
      court: attacker?.id,
    })
    for (let k = 0; k < count; k++)
      w.units.push({
        id: ++w.uid,
        role: k === count - 1 && count >= 7 && m.pop >= 120 ? 'Catapult' : 'Raider',
        ...group[k],
        hp: 52,
        owner: -1,
        target: { x, z },
        enemy: i,
      })
    return notify(w, 'Raid at ' + v.name + ' · ' + source)
  }
  w.events.push({ kind, x, z, end: w.time + 45, owner: i })
  notify(
    w,
    kind === 'Aid' ? v.name + ' calls for aid!' : kind + ' at ' + v.name + '!',
    kind === 'Storm' || kind === 'Earthquake' || kind === 'Flood'
      ? 'thunder'
      : kind === 'Wildfire'
        ? 'fire'
        : 'horn',
  )
}
function damageFort(w: World, f: Fort, i: number, n: number) {
  // The keep is protected until the field garrison and reserves are broken.
  if (f.crown && defenders(f) > 0) return
  f.hp = Math.max(0, f.hp - n)
  if (!f.hp) {
    f.owner = i
    f.status = 'Defeated'
    tiles.delete(w)
    notify(w, f.name + ' has fallen. Decide its fate.')
  }
}
function isFoe(w: World, i: number, u: Unit) {
  if (u.owner >= 0) return hostile(w, i, u.owner)
  if (i < 0) return false
  if (u.post) return !!w.forts[u.post] && enemies(w.forts[u.post], i)
  return u.enemy === i || w.v[i].relations[u.enemy] === 'Allied'
}
function hostile(w: World, i: number, j: number) {
  return i !== j && (i < 0 || j < 0 || w.v[i].relations[j] === 'Hostile')
}
export type Command = {
  endX?: number
  endZ?: number
  type: string
  x?: number
  z?: number
  value?: string
  j?: number
}
export function act(w: World, i: number, c: Command) {
  const v = w.v[i]
  if (!v) return
  const p = { x: c.x ?? v.x, z: c.z ?? v.z },
    h = v.hero,
    j = c.j ?? -1,
    k = c.value ?? ''
  if (![p.x, p.z, c.endX ?? 0, c.endZ ?? 0].every((n) => Number.isFinite(n) && Math.abs(n) < 1e10)) return
  const b =
    c.type === 'move' ? undefined : w.buildings.find((b) => Math.abs(b.x - p.x) < 0.1 && distance(b, p) < 0.1)
  const f = Object.hasOwn(w.forts, k) ? w.forts[k] : undefined
  switch (c.type) {
    case 'pledge':
      if (f && known(w, i, f)) pledge(w, i, f, j === 1)
      break
    case 'scout':
      dispatch(w, i, f ?? p, f)
      break
    case 'train': {
      const rank = v.scout ?? 1
      if (rank < 3 && v.gold >= rank * 100) {
        v.gold -= rank * 100
        v.scout = rank + 1
        notify(w, 'Scout trained to rank ' + v.scout)
      }
      break
    }
    case 'asylum':
      asylum(w, i, j)
      break
    case 'heading':
      if (b?.owner === i && b.kind === 'Harbor' && b.hp) {
        b.north = !b.north
        for (const ship of b.fleet ?? []) {
          ship.index = 0
          ship.progress = 0
          ship.back = false
        }
        notify(w, b.north ? 'Fleet prefers north' : 'Fleet prefers south')
      }
      break
    case 'launch':
      if (b) commission(w, i, b, j === 1 ? 1 : 0, j === 1 ? 'Cutter' : 'Cog|' + k)
      break
    case 'commission':
      if (b) commission(w, i, b, j, k)
      break
    case 'upgradeShip':
    case 'repairShip':
    case 'retireShip':
    case 'shipExport':
      if (b) shipOrder(w, i, b, j, c.type, k)
      break
    case 'barracks':
      if (
        b?.owner === i &&
        b.kind === 'Barracks' &&
        b.hp &&
        b.tier < 3 &&
        v.gold >= 100 * b.tier &&
        v.stock.stone >= 6 * b.tier
      ) {
        v.gold -= 100 * b.tier
        v.stock.stone -= 6 * b.tier
        b.tier++
        notify(w, 'Barracks expanded · tier ' + b.tier, 'build')
      }
      break
    case 'clearDebris': {
      const n = w.rocks.filter((p) => p.owner === i).length
      if (!n) return
      w.rocks = w.rocks.filter((p) => p.owner !== i)
      v.stock.stone += Math.ceil(n / 3)
      notify(w, 'Rubble cleared · +' + Math.ceil(n / 3) + ' stone', 'build')
      break
    }
    case 'repairAll': {
      invalidateRoutes(w)
      const list = damageList(w, i).slice(0, Math.floor(v.wood / 5))
      for (const t of list) t.hp = 100
      joinWalls(w)
      v.wood -= list.length * 5
      notify(w, 'Repaired ' + list.length + ' sites · ' + list.length * 5 + ' timber', 'build')
      break
    }
    case 'explore':
      explore(w, p)
      break
    case 'visit':
      if (
        !h.carry &&
        (w.v.some((t, j) => distance(t, p) < 1 && (j === i || v.relations[j] === 'Allied')) ||
          Object.values(w.forts).some((t) => t.status === 'Annexed' && t.owner === i && distance(t, p) < 1))
      ) {
        const dest = spawnAt(w, { x: p.x, z: p.z + 8 }, undefined, (a, p, r) => !obstacle(w, p, r))
        if (!dest) return
        h.x = dest.x
        h.z = dest.z
      }
      break
    case 'move':
      if (distance(h, p) <= 5 && !sweep(w, h, p, 0.24)) {
        const realm = sovereign(w, p)
        if (realm && !known(w, i, realm)) {
          realm.court.ties[i] = 'Neutral'
          notify(w, 'You crossed into ' + realm.name)
        }
        for (const t of nearbyForts(w, p))
          if (distance(t, p) < 16 && !known(w, i, t)) {
            t.court.ties[i] = 'Neutral'
            notify(w, 'Discovered ' + t.name + ' · send a scout for details')
          }
        const dest = heroMotion(w, i, p)
        if (!sweep(w, h, dest, 0.24)) {
          h.x = dest.x
          h.z = dest.z
        }
      }
      break
    case 'restitution':
      answerDemand(w, i, j === 1)
      break
    case 'sneak':
      if (h.mounted) return notify(w, 'Dismount to sneak')
      h.sneak = !h.sneak
      break
    case 'mount':
      if (h.pursuit) return notify(w, 'Escape on foot before mounting')
      h.sneak = false
      h.mounted = !h.mounted
      break
    case 'buy': {
      explore(w, p)
      const t = survey(w, i, p)
      if (t.fort && !known(w, i, t.fort)) return notify(w, 'Scouts needed · this border is occupied', '')
      if (t.fort || t.owner !== undefined) return notify(w, 'Occupied land must be conquered', '')
      if (!t.linked) return notify(w, 'Buy land sharing a border with your village', '')
      if (w.domains) {
        const a = administration(w, i)
        if (a.reason) return notify(w, a.reason, '')
        if (v.gold >= t.price) {
          v.wood -= a.timber
          v.stock.stone -= a.stone
        }
      }
      if (v.gold < t.price) return notify(w, 'More gold needed', '')
      v.gold -= t.price
      w.land[t.id] = i
      notify(w, 'New plot secured · 121 squares', 'gold')
      break
    }
    case 'siege': {
      const t = survey(w, i, p)
      if (t.owner === undefined || !hostile(w, i, t.owner)) return
      w.sieges[t.id] = { by: i, progress: 0 }
      const keep = w.v[t.owner]
      act(w, i, { type: 'march', ...(lot(keep) === t.id ? { x: keep.x, z: keep.z } : t.center) })
      notify(w, v.name + ' lays siege to ' + keep.name)
      break
    }
    case 'gate':
      invalidateRoutes(w)
      if (b && ['Gate', 'Drawbridge'].includes(b.kind) && b.owner === i && b.hp) {
        if (b.open) {
          if (w.v.some((v) => covers(b, v.hero, 0.33))) return notify(w, 'A hero is in the passage', '')
          // Clear foot traffic onto the nearer side before dropping the gate.
          for (const t of [...w.units, ...w.citizens])
            if (covers(b, t, 0.33)) {
              if (b.kind === 'Drawbridge') return notify(w, 'Clear the crossing first', '')
              const axis = b.turn ? 'x' : 'z'
              const sign = t[axis] < b[axis] ? -1 : 1
              for (const side of [sign, -sign]) {
                const q = { x: t.x, z: t.z, [axis]: b[axis] + side * 0.74 }
                if (obstacle(w, q, 0.22) || !index(w).crossing(t, q)) continue
                t[axis] = q[axis]
                paths.delete(t)
                break
              }
            }
        }
        b.open = !b.open
        notify(
          w,
          b.kind === 'Drawbridge'
            ? b.open
              ? 'Bridge lowered'
              : 'Bridge raised'
            : b.open
              ? 'Gate open · merchants admitted'
              : 'Gate shut · trade restricted',
          'build',
        )
      }
      break
    case 'envoy':
      if (f && (!w.domains || known(w, i, f))) negotiate(w, i, f, j)
      break
    case 'convoy':
      if (w.v[j] && i !== j && v.relations[j] === 'Allied' && (goods.includes(k as any) || !k)) {
        v.stock.routes[j] = k as (typeof goods)[number] | ''
        notify(w, k ? 'Caravan scheduled · ' + k : 'Caravan withdrawn')
      }
      break
    case 'relief':
      if (v.gold >= 30) {
        v.gold -= 30
        v.stock.food += 12
        notify(w, 'Purchased 12 food', 'gold')
      }
      break
    case 'reinforce':
      if (b && b.owner === i && (wall(b) || tower(b.kind)) && v.stock.stone >= 4 && b.hp && b.tier === 1) {
        v.stock.stone -= 4
        b.tier = 2
        notify(w, 'Rampart reinforced · half siege damage', 'build')
      }
      break
    case 'rotate':
      if (b && b.owner === i && (wall(b) || ['Ditch', 'Drawbridge'].includes(b.kind)) && !b.corner) {
        const before = !!b.turn
        b.turn = !b.turn
        joinWalls(w)
        invalidateRoutes(w)
        notify(w, before === !!b.turn ? 'Aligned with adjoining defenses' : b.kind + ' rotated', 'build')
      }
      break
    case 'build': {
      const plan = preview(w, i, k, p, { x: c.endX ?? p.x, z: c.endZ ?? p.z }, j === 1)
      if (plan.reason) return notify(w, plan.reason, '')
      v.gold -= plan.gold
      v.wood -= plan.wood
      if (k === 'Remove') {
        const ids = new Set(plan.cells.map(key))
        w.buildings = w.buildings.flatMap((t): Building[] =>
          !ids.has(key(t))
            ? [t]
            : t.kind === 'Drawbridge'
              ? [{ x: t.x, z: t.z, owner: i, kind: 'Moat', tier: 1, hp: 100 }]
              : t.kind === 'Gate' && t.paved
                ? [{ x: t.x, z: t.z, owner: i, kind: 'Road', tier: 1, hp: 100 }]
                : [],
        )
      } else {
        if ((['Gate', 'Drawbridge'].includes(k) || tower(k)) && b)
          w.buildings = w.buildings.filter((t) => t !== b)
        for (const pos of plan.cells)
          w.buildings.push({
            ...pos,
            kind: pos.kind ?? (k as Kind),
            hp: 100,
            tier: 1,
            owner: i,
            turn: pos.turn ?? plan.turn,
            ...(pos.kind === 'Gate' ? { open: true } : {}),
            ...(['Gate', 'Drawbridge'].includes(k) ? { open: true, paved: b?.kind === 'Road' } : {}),
            planned: zones.includes(k) || k === 'District',
          })
      }
      tiles.delete(w)
      invalidateRoutes(w)
      if (tower(k) || ['Remove', 'Gate', 'Wall'].includes(k) || Object.hasOwn(layouts, k)) joinWalls(w)
      notify(
        w,
        k === 'Remove'
          ? 'Site cleared'
          : zones.includes(k)
            ? 'Zoned · connect roads for growth'
            : k + ' built',
        'build',
      )
      break
    }
    case 'repair':
      invalidateRoutes(w)
      if (b && b.owner === i && b.hp < 100 && v.wood >= 5) {
        v.wood -= 5
        b.hp = 100
        if (wall(b) || tower(b.kind)) joinWalls(w)
        notify(w, 'Repaired ' + b.kind, 'build')
      }
      break
    case 'recruit': {
      const role = (k || 'Guard') as Troop
      if (!Object.hasOwn(troops, role)) return
      const { cap, tier } = army(w, i),
        unit = troops[role]
      const cost = unit.price - (v.stock.arms ? 15 : 0)
      if (tier < unit.tier) return notify(w, 'Upgrade your barracks', '')
      if (w.units.filter((u) => u.owner === i).length >= cap)
        return notify(w, 'Company full · build barracks', '')
      if (v.gold >= cost) {
        if (!recruit(w, i, role)) return notify(w, 'Clear space for recruits near your keep', '')
        if (v.stock.arms) v.stock.arms--
        v.gold -= cost
        notify(w, role + ' recruited')
      }
      break
    }
    case 'tax':
      if ([8, 10, 12].includes(j)) {
        v.tax = j
        notify(w, v.name + ' · tax set to ' + j + '%', 'gold')
      }
      break
    case 'patrol':
      for (const u of w.units) if (u.owner === i) u.order = 'Patrol'
      notify(w, 'Guard patrols resumed')
      break
    case 'march':
      {
        const ground = index(w)
        if (!ground.land(p.x, p.z)) return notify(w, 'Choose dry land or a working bridge', '')
        const dest = Object.values(w.forts).find((f) => f.status === 'Active' && distance(f, p) < 0.5)
        if (dest && !known(w, i, dest)) return notify(w, 'Scout the court before marching', '')
        if (dest && !w.units.some((u) => u.owner === i))
          return notify(w, 'Recruit soldiers before marching', '')
        if (dest && !enemies(dest, i)) {
          if (dest.court.ties[i] === 'Allied') return notify(w, 'Declare war before attacking an ally', '')
          war(w, i, dest)
        }
        let rank = 0
        for (const u of w.units)
          if (u.owner === i) {
            u.order = k === 'Hold' ? 'Hold' : 'March'
            // The rear of a large assault could previously stop an entire district
            // away from the keep. Feed successive ranks toward the same objective.
            const row = Math.floor(rank / 5)
            u.target = { x: p.x + ((rank % 5) - 2) * 0.89, z: p.z + (dest ? row % 5 : row) * 0.87 }
            if (!ground.land(u.target.x, u.target.z)) u.target = { x: p.x, z: p.z }
            rank++
          }
      }
      notify(w, 'Militia on the march')
      break
    case 'fate':
      if (f?.owner === i && f.status === 'Defeated') {
        f.status = j === 1 ? 'Annexed' : 'Ruins'
        // A surrendered realm becomes a tributary. Razing relinquishes its outlying land.
        if (f.crown) {
          if (j === 1) for (const id of f.crown.plots) w.land[id] = i
          release(w, f)
          tiles.delete(w)
        }
        w.land[lot(f)] = i
        renown(v, j === 1 ? 3 : -14)
        if (j !== 1) {
          collapse(w, f, false)
          v.gold += 450
          v.wood += 120
        }
        notify(
          w,
          j === 1 ? 'Plot annexed · tribute secured' : 'Stronghold razed · +450 gold, +120 timber',
          j === 1 ? 'gold' : 'thunder',
        )
      }
      break
    case 'relation':
      treaty(w, i, j, k)
      break
    case 'event':
      if (['Raid', 'Flood', 'Earthquake', 'Wildfire', 'Storm', 'Aid'].includes(k))
        trigger(w, i, k as EventKind, k === 'Aid' ? p : v)
      break
    case 'guard':
      h.block = j === 1
      break
    case 'attack':
      heroStrike(w, i, p, k === 'Bow')
      break
    case 'interact': {
      const fire = w.events.find((e) => e.kind === 'Wildfire' && distance(e, h) < 5)
      const bridge = w.buildings.find((b) => b.kind === 'Bridge' && b.hp < 100 && distance(b, h) < 5)
      const target = (j: number) => !!w.v[j] && j !== i && (h.sneak || hostile(w, i, j))
      const victim = w.v.findIndex((a, j) => target(j) && distance(a, h) < 5)
      const vault = w.buildings
        .filter(
          (t) =>
            t.hp &&
            !t.planned &&
            target(t.owner) &&
            ['Treasury', 'Storehouse'].includes(t.kind) &&
            distance(t, h) < 4,
        )
        .sort((a, b) => distance(a, h) - distance(b, h))[0]
      const court = nearbyForts(w, h).find(
        (t) => (h.sneak || enemies(t, i)) && courtStores(t).some((b) => distance(b, h) < 3.6),
      )
      if (!h.carry && (court || vault || victim >= 0) && (v.demand || v.reprisal))
        return notify(w, 'Resolve the last theft first')
      if (fire && h.carry === 'Water') {
        w.events = w.events.filter((e) => e !== fire)
        h.carry = ''
        notify(w, 'Fire extinguished', 'build')
      } else if (bridge) {
        bridge.hp = 100
        invalidateRoutes(w)
        notify(w, 'Bridge repaired', 'build')
      } else if (h.carry.startsWith('Gold') && distance(v, h) < 5) {
        delete h.pursuit
        v.gold += Number(h.carry.split(' ')[1])
        h.carry = ''
        notify(w, 'Chest delivered', 'gold')
      } else if (h.carry && h.carry !== 'Water' && distance(v, h) < 5) {
        delete h.pursuit
        const [g, amt] = h.carry.split(' ')
        if (g === 'timber') v.wood += Number(amt)
        else if (goods.includes(g as Good)) v.stock[g as Exclude<Good, 'timber'>] += Number(amt)
        h.carry = ''
        notify(w, 'Supplies delivered', 'gold')
      } else if (court && !h.carry) {
        const treasury = distance(courtStores(court)[0], h) < 3.6
        const c = court.court
        const n = treasury ? Math.min(120, c.wealth) : Math.min(40, c.grain ?? 0)
        if (!n) return notify(w, 'These stores are empty', '')
        if (treasury) c.wealth -= n
        else c.grain = (c.grain ?? 0) - n
        h.carry = (treasury ? 'Gold ' : 'food ') + n
        take(w, i, court)
      } else if (vault && !h.carry) {
        h.carry = loot(w, vault, 120)
        if (h.carry) take(w, i, vault.owner)
        else notify(w, 'Empty vault', '')
      } else if (victim >= 0 && !h.carry) {
        if (vaults(w, victim, 'Treasury').length) return notify(w, 'Find the treasury', '')
        const t = w.v[victim],
          loot = Math.min(t.gold, 120)
        if (!loot) return notify(w, 'Empty keep')
        t.gold -= loot
        h.carry = 'Gold ' + (loot + (hostile(w, i, victim) && victim === threat(w) ? 150 : 0))
        take(w, i, victim, loot)
      } else if (h.carry === 'Water') {
        h.carry = ''
        notify(w, 'Bucket set down', '')
      } else if (
        !h.carry &&
        (level(w, h) < 1 || w.buildings.some((b) => b.kind === 'Well' && b.hp && distance(b, h) < 4))
      ) {
        h.carry = 'Water'
        notify(w, 'Bucket filled', '')
      } else notify(w, 'Move closer to a well, river, fire, bridge or keep', '')
    }
  }
}
export function tick(w: World) {
  for (let n = 0; n < 5; n++) step(w)
}
export function step(w: World) {
  w.frame++
  const second = w.frame % 5 === 0
  motion(w, second)
  if (!second) return
  w.time++
  if (w.rocks.length) w.rocks = w.rocks.filter((p) => (p.until ?? 0) > w.time)
  w.events = w.events.filter((e) => e.end > w.time)
  if (w.time % weatherInterval === 0) {
    const event = forecast({ ...w, time: w.time - 1 })
    trigger(w, event.i, event.kind)
  }
  councils(w)
  frontierTick(w)
  politics(w, (f, alive) => collapse(w, f, alive))
  for (const [i] of w.v.entries()) settlers(w, i)
  sail(w)
  w.events = w.events.filter((e) => e.kind !== 'Wildfire' || !protectedBy(w, e, e.owner, 'Well'))
  for (const e of [...w.events])
    if (e.kind === 'Wildfire') {
      for (const b of w.buildings) if (distance(e, b) < 2) b.hp = Math.max(0, b.hp - 3)
      if (w.time % 9 === 0 && w.events.length < 25) {
        const n = w.buildings.find(
          (b) =>
            b.hp &&
            distance(e, b) < 7 &&
            b.owner === e.owner &&
            !b.planned &&
            !['Road', 'Bridge', 'Wall', 'Gate', 'Ditch', 'Shelter', 'Well', 'Keep'].includes(b.kind) &&
            !protectedBy(w, b, e.owner, 'Well') &&
            !w.events.some((t) => distance(t, b) < 1),
        )
        if (n) w.events.push({ ...e, x: n.x, z: n.z })
      }
    }
  const networks = w.v.map((_, i) => connected(w, i))
  joinWalls(w)
  for (const b of w.buildings)
    if (b.hp && b.tier < 3 && !b.planned && zones.includes(b.kind)) {
      const [road, water, trade, guards] = requirements(w, b, networks[b.owner])
      const tier = road && water ? (trade && guards ? 3 : 2) : 1
      if (tier > b.tier && !w.v[b.owner].stock.hungry && (b.tier === 1 || w.v[b.owner].stock.stone >= 2)) {
        if (b.tier === 2) w.v[b.owner].stock.stone -= 2
        b.tier++
        notify(w, b.kind + ' upgraded to ' + (b.tier === 2 ? 'Stone' : 'Grand Guild'), 'gold')
      }
    }
  w.v.forEach((_, i) => {
    const v = w.v[i],
      interval = v.tax === 8 ? 2 : v.tax === 12 ? 5 : 3
    if (w.time % interval === 0) {
      const { pop, jobs } = stats(w, i)
      const candidates = w.buildings.filter((b) => b.owner === i && b.planned && served(b, networks[i]))
      const b = candidates.find((b) => (b.kind === 'House') === pop <= jobs + 3) || candidates[0]
      if (b && !v.stock.hungry) {
        b.planned = false
        notify(w, b.kind + ' completed', 'build')
      }
      populate(w, i)
      const rank = v.honors ?? 0
      if (rank < milestones.length && pop >= milestones[rank].pop) {
        const award = milestones[rank]
        v.honors = rank + 1
        v.gold += award.gold
        v.wood += award.gold / 2
        notify(w, v.name + ' · ' + award.name + ' · +' + award.gold + ' gold', 'gold')
      }
    }
  })
  conquest(w)
  w.v.forEach((v, i) => {
    if (w.time % 6 === 0) {
      harvest(w, i, networks[i])
      const gain = income(w, i)
      v.gold += gain.gold
      v.wood += gain.wood
    }
    theftTick(w, i)
    respond(w, i, (f, reason) => trigger(w, i, 'Raid', v, f, reason))
    if (v.hero.hp <= 0) {
      Object.assign(v.hero, {
        x: v.x,
        z: v.z + 8,
        hp: 100,
        carry: '',
        sneak: false,
        block: false,
        energy: 100,
      })
      notify(w, v.name + ' hero returns to the keep')
    }
    if (distance(v.hero, v) < 6) v.hero.hp = Math.min(100, v.hero.hp + 4)
  })
}

export const milestones = [
  { pop: 30, name: 'Hamlet', gold: 80 },
  { pop: 80, name: 'Village', gold: 150 },
  { pop: 200, name: 'Town', gold: 300 },
  { pop: 500, name: 'City', gold: 600 },
  { pop: 1500, name: 'Kingdom', gold: 1200 },
  { pop: 5000, name: 'Empire', gold: 3200 },
]
export const zones = ['House', 'Market', 'Workshop']
export function preview(
  w: World,
  i: number,
  tool: string,
  a: Point,
  b = a,
  vertical = false,
  occupied?: Map<string, Building>,
) {
  if (Object.hasOwn(layouts, tool)) return blueprint(w, i, tool as keyof typeof layouts, a, vertical)
  const cells: Site[] = [],
    v = w.v[i]
  const dx = b.x - a.x,
    dz = b.z - a.z
  const linear = ['Wall', 'Ditch', 'Moat', 'Canal'].includes(tool)
  const turn = (linear || tool === 'Bridge') && (dx || dz) ? Math.abs(dz) > Math.abs(dx) : vertical
  const result = { cells, turn, gold: 0, wood: 0, reason: '' }
  if (
    (!Object.hasOwn(prices, tool) && tool !== 'Remove' && tool !== 'District') ||
    [a.x, a.z, b.x, b.z].some((n) => snap(n) !== n) ||
    Math.max(Math.abs(dx), Math.abs(dz)) > 90
  )
    return { ...result, reason: 'Choose a shorter stretch' }
  const area = zones.includes(tool) || tool === 'District',
    line =
      linear ||
      tool === 'Road' ||
      tool === 'Wall' ||
      tool === 'Ditch' ||
      tool === 'Bridge' ||
      tool === 'Remove'
  const across = tool === 'Wall' ? !turn : Math.abs(dx) >= Math.abs(dz)
  const bend = linear && dx !== 0 && dz !== 0
  const width = bend || area || (line && across) ? Math.abs(dx) / 3 : 0,
    height = bend || area || (line && !across) ? Math.abs(dz) / 3 : 0
  const existing = occupied ?? new Map(w.buildings.map((t) => [key(t), t]))
  for (let x = 0; x <= width; x++)
    for (let z = 0; z <= height; z++) {
      if (bend && (across ? z !== 0 && x !== width : x !== 0 && z !== height)) continue
      const p: Site = {
        x: a.x + x * 3 * Math.sign(dx),
        z: a.z + z * 3 * Math.sign(dz),
        ...(bend ? { turn: across ? z > 0 : x === 0 } : {}),
      }
      const old = existing.get(key(p))
      let why = ''
      if (w.land[lot(p)] !== i) why = 'Outside your land · open Land to expand'
      else if (tool === 'Remove') {
        if (
          !old ||
          (old.owner !== i && !old.public) ||
          (old.public && old.kind !== 'Road') ||
          old.kind === 'Keep'
        )
          why = 'Select your own structure or zone'
        else if (old.kind === 'Harbor' && old.hp && old.fleet?.length)
          why = 'Retire the fleet before removing this harbor'
      } else if (
        tool === 'Gate' &&
        old &&
        (old.owner === i || old.public) &&
        ['Road', 'Wall'].includes(old.kind)
      ) {
        if (old.corner) why = 'Choose a straight wall segment'
        if (old.kind === 'Wall') result.turn = !!old.turn
        if (old.kind === 'Road') {
          const roadAlongX = [-3, 3].some((dx) => existing.get(key({ x: p.x + dx, z: p.z }))?.kind === 'Road')
          result.turn = roadAlongX !== vertical
        }
      } else if (tower(tool) && old?.kind === 'Wall' && old.owner === i) {
        // Towers may replace a rampart in place, including its corners.
        result.turn = !!old.turn
      } else if (tool === 'Drawbridge') {
        if (old?.kind !== 'Moat' || old.owner !== i) why = 'Place on a moat square'
      } else if (old) {
        if (
          (old.kind === tool || (tool === 'Wall' && (old.kind === 'Gate' || tower(old.kind)))) &&
          (width || height) &&
          old.owner === i
        )
          continue
        why = 'Occupied square · clear it first'
      } else if (Object.values(w.forts).some((f) => f.status !== 'Ruins' && distance(f, p) < 5.9))
        why = 'Fortress grounds'
      else if (level(w, p) < 0.4 !== (tool === 'Bridge'))
        why = tool === 'Bridge' ? 'Bridges need water' : 'Use a bridge over water'
      else if (
        tool !== 'Bridge' &&
        adjacent.some(
          ([x, z]) => Math.abs(level(w, { x: p.x + x * 1.45, z: p.z + z * 1.45 }) - level(w, p)) > 1.25,
        )
      )
        why = 'Slope too steep'
      if (
        !why &&
        tool === 'Harbor' &&
        !adjacent.some(([x, z]) => {
          const q = { x: p.x + 3 * x, z: p.z + 3 * z }
          return w.land[lot(q)] === i && (level(w, q) < 0.4 || existing.get(key(q))?.kind === 'Canal')
        })
      )
        why = 'Choose land beside your water or canal'
      if (!why && tool === 'District')
        p.kind = (['House', 'Market', 'House', 'Workshop'] as Kind[])[cells.length % 4]
      if (why && area && (width || height)) continue
      cells.push(p)
      if (why) result.reason = why
    }
  const cost = tool === 'Remove' ? 0 : prices[tool as keyof typeof prices]
  for (const t of cells) {
    const n = t.kind ? prices[t.kind as keyof typeof prices] : cost
    result.gold += n
    result.wood += Math.ceil(n / 4)
  }
  if (!cells.length) result.reason = 'No open squares here'
  else if (!result.reason && (result.gold > v.gold || result.wood > v.wood))
    result.reason = 'Insufficient gold or timber'
  return result
}

function populate(w: World, i: number) {
  const v = w.v[i],
    count = w.citizens.filter((c) => c.owner === i).length
  const target = Math.min(28, Math.max(3, Math.ceil(stats(w, i).pop * 0.65)))
  if (count > target) {
    w.citizens.splice(
      w.citizens.findIndex((c) => c.owner === i),
      1,
    )
    return
  }
  for (let j = count; j < target; j++) {
    const spot = spawnAt(
      w,
      { x: v.x + 3 * ((j % 3) - 1), z: v.z + 3 },
      undefined,
      (a, p, r) => !obstacle(w, p, r) && index(w).crossing(v, p),
    )
    if (!spot) break
    const { x, z } = spot
    w.citizens.push({
      id: ++w.uid,
      x,
      z,
      owner: i,
      job: ['Trader', 'Builder', 'Farmer', 'Miner', 'Smith', 'Weaver', 'Miller', 'Mason', 'Forester'][j % 9],
      wait: j % 4,
      dest: { x, z },
    })
  }
}
function conquest(w: World) {
  for (const [id, siege] of Object.entries(w.sieges)) {
    const owner = w.land[id],
      victor = siege.by,
      center = decode(id),
      v = w.v[owner]
    if (!v || !hostile(w, victor, owner)) {
      delete w.sieges[id]
      continue
    }
    const home = lot(v) === id
    const defenders = w.units.some((u) => u.hp > 0 && u.owner === owner && lot(u) === id)
    const keep = w.buildings.find((b) => b.kind === 'Keep' && b.owner === owner)
    const here = w.units.some((u) => u.hp > 0 && u.owner === victor && distance(u, home ? v : center) < 9)
    siege.progress =
      here && !defenders && (!home || !keep?.hp) ? siege.progress + 1 : Math.max(0, siege.progress - 1)
    if (siege.progress < 10) continue
    if (home) {
      // A defeated player remains in the session with a new seat of power.
      let haven: Point | undefined
      for (let r = 1; r < 40 && !haven; r++)
        for (let dx = -r; dx <= r && !haven; dx++)
          for (let dz = -r; dz <= r; dz++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
            const p = { x: center.x + dx * SIZE, z: center.z + dz * SIZE }
            const t = survey(w, owner, p)
            if (
              !t.fort &&
              t.owner === undefined &&
              level(w, p) > 0.9 &&
              !w.buildings.some((b) => distance(b, p) < 5)
            ) {
              haven = p
              break
            }
          }
      if (!haven) continue
      if (keep) w.buildings = w.buildings.filter((b) => b !== keep)
      w.buildings.push({ x: v.x, z: v.z, owner: victor, hp: 100, tier: 1, kind: 'Outpost' })
      Object.assign(v, haven)
      Object.assign(v.hero, { ...haven, z: haven.z + 6, carry: '', hp: 100 })
      w.land[key(haven)] = owner
      w.buildings.push({ ...haven, owner, hp: 100, kind: 'Keep', tier: 1 })
      for (const c of w.citizens)
        if (c.owner === owner)
          Object.assign(c, { ...haven, z: haven.z + 3, dest: { ...haven, z: haven.z + 3 } })
      v.gold = Math.max(v.gold, 200)
      v.wood = Math.max(v.wood, 70)
      recruit(w, owner)
    }
    w.land[id] = victor
    for (const b of w.buildings) if (lot(b) === id && b.owner === owner) b.owner = victor
    for (const f of Object.values(w.forts)) if (lot(f) === id && f.owner === owner) f.owner = victor
    delete w.sieges[id]
    notify(w, w.v[victor].name + ' captured land from ' + v.name + (home ? ' · keep relocated' : ''))
  }
}

export function footprint(b: Building): [number, number] {
  if (['Moat', 'Drawbridge', 'Canal'].includes(b.kind)) return [1.5, 1.5]
  if (b.corner) return [1.48, 1.48]
  if (wall(b)) return b.turn ? [0.26, 1.5] : [1.5, 0.26]
  if (b.kind === 'Keep') return [2.15, 2.1]
  if (b.kind === 'Well' || tower(b.kind)) return [0.8, 0.8]
  return [1.17, 1.04]
}
export const solid = (b: Building) =>
  !!b.hp &&
  !b.planned &&
  !['Road', 'Bridge', 'Farm', 'Ditch'].includes(b.kind) &&
  !(['Gate', 'Drawbridge'].includes(b.kind) && b.open)
export function covers(b: Building, p: Point, r = 0.06) {
  const [x, z] = footprint(b)
  const dx = p.x - b.x,
    dz = p.z - b.z
  if (Math.abs(dx) < x + r && Math.abs(dz) < z + r) return true
  return (
    !!b.links &&
    directions.some(
      ([a, c], i) =>
        !!(b.links! & (1 << i)) &&
        Math.abs(dx - a) < (a ? 0.5 : 0.26) + r &&
        Math.abs(dz - c) < (c ? 0.5 : 0.26) + r,
    )
  )
}
// Only the containing plot can have a fort this close.
const fortGrid = new WeakMap<World, { time: number; sites: Map<string | number, Fort[]> }>()
function nearbyForts(w: World, p: Point) {
  let t = fortGrid.get(w)
  if (!t || t.time !== w.time) {
    t = { time: w.time, sites: new Map() }
    if (!w.legacy)
      for (const f of Object.values(w.forts))
        t.sites.set(cell(Math.round(f.x / SIZE), Math.round(f.z / SIZE)), [f])
    fortGrid.set(w, t)
  }
  return w.legacy
    ? Object.values(w.forts)
    : t.sites.get(cell(Math.round(p.x / SIZE), Math.round(p.z / SIZE))) || []
}
export function courtStores(f: Fort): Building[] {
  if (f.status !== 'Active') return []
  return (['Treasury', 'Storehouse'] as const).map((kind, n) => ({
    x: f.x + (n ? 6 : -6),
    z: f.z + (n ? -3 : 3),
    kind,
    owner: -1,
    scenery: true,
    hp: 100,
    tier: 1,
  }))
}
export function cottages(f: Fort): Building[] {
  if (f.status !== 'Active') return []
  if (f.crown && f.crown.rank >= 2) return districts(f, courtStores(f))
  const offsets = [
    [-6, -6],
    [6, 6],
    [-6, 6],
    [6, -6],
    [-9, 3],
    [9, -3],
    [3, -9],
    [-3, 9],
    [9, 3],
    [-9, -3],
    [3, 9],
    [-3, -9],
    [-12, 6],
    [12, -6],
    [6, 12],
    [-6, -12],
    [12, 6],
    [-12, -6],
    [-6, 12],
    [6, -12],
    [12, 12],
    [-12, -12],
    [-12, 12],
    [12, -12],
  ]
  return offsets
    .slice(0, Math.floor(f.court.pop / 9))
    .map(
      ([x, z]) =>
        ({
          kind: 'House',
          x: f.x + x,
          z: f.z + z,
          owner: -1,
          scenery: true,
          tier: f.max > 200 ? 2 : 1,
          hp: 100,
        }) as Building,
    )
    .concat(courtStores(f))
}
const tiles = new WeakMap<
  World,
  { list: Building[]; courts: World['forts']; count: number; map: Ground; epoch: number }
>()
function index(w: World) {
  let t = tiles.get(w)
  if (
    !t ||
    t.courts !== w.forts ||
    t.count !== w.buildings.length ||
    t.list !== w.buildings ||
    t.epoch !== Math.floor(w.time / 30)
  ) {
    const sites = Object.values(w.forts).flatMap(cottages)
    const seed = mapSeed(w)
    t = {
      list: w.buildings,
      courts: w.forts,
      count: w.buildings.length,
      epoch: Math.floor(w.time / 30),
      map: new Ground(
        [...sites, ...w.buildings],
        tidal(seed) ? geography(seed).height : (x, z) => terrain(seed, x, z),
      ),
    }
    tiles.set(w, t)
  }
  return t.map
}
function blocked(b: Building, p: Point, r: number) {
  if (solid(b)) return covers(b, p, r)
  if (b.kind === 'Gate' && b.hp && b.open) {
    const x = Math.abs(p.x - b.x),
      z = Math.abs(p.z - b.z)
    const along = b.turn ? z : x
    return (b.turn ? x : z) < 0.36 + r && along > 1 - r && along < 1.5 + r
  }
  return false
}
function obstacle(w: World, p: Point, r: number, from?: Point, a?: Point, b?: Point, g = index(w)) {
  for (let x = Math.ceil((p.x - 2.5) / 3) * 3; x <= p.x + 2.5; x += 3)
    for (let z = Math.ceil((p.z - 2.5) / 3) * 3; z <= p.z + 2.5; z += 3) {
      const t = g.get(cell(x, z))
      if (
        t &&
        !(r === 0.06 && ['Moat', 'Canal'].includes(t.kind)) &&
        t !== a &&
        t !== b &&
        blocked(t, p, r) &&
        (!from || !blocked(t, from, r) || distance(t, p) < distance(t, from))
      )
        return t
    }
}
// For long lines of fire, visit each possible obstruction once. Restrict the
// original 32 cm samples to the stretch beside that building. Keep the same
// first-hit order and the narrow openings beside gate posts and tower arms.
function fireLine(grid: Ground, a: Point, b: Point, n: number) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  const alongX = Math.abs(dx) > Math.abs(dz)
  const scale = n / (alongX ? dx : dz)
  const pad = 2.5 * Math.abs(scale)
  let first = n + 1,
    hit: Building | undefined
  const right = Math.max(a.x, b.x) + 2.5,
    bottom = Math.max(a.z, b.z) + 2.5
  const top = Math.ceil((Math.min(a.z, b.z) - 2.5) / 3) * 3
  for (let x = Math.ceil((Math.min(a.x, b.x) - 2.5) / 3) * 3; x <= right; x += 3)
    for (let z = top; z <= bottom; z += 3) {
      const t = grid.get(cell(x, z))
      if (
        !t ||
        t === a ||
        t === b ||
        t.kind === 'Moat' ||
        t.kind === 'Canal' ||
        (!solid(t) && t.kind !== 'Gate')
      )
        continue
      const mid = (alongX ? x - a.x : z - a.z) * scale
      const stop = Math.min(first - 1, Math.floor(mid + pad + 1e-8))
      for (let j = Math.max(1, Math.ceil(mid - pad - 1e-8)); j <= stop; j++) {
        const p = { x: a.x + (dx * j) / n, z: a.z + (dz * j) / n }
        if (Math.abs(p.x - x) > 2.5 || Math.abs(p.z - z) > 2.5 || !blocked(t, p, 0.06)) continue
        if (blocked(t, a, 0.06) && distance(t, p) >= distance(t, a)) continue
        first = j
        hit = t
        break
      }
    }
  return hit
}
function sweep(w: World, a: Point, b: Point, r: number) {
  const g = index(w)
  const n = Math.max(1, Math.ceil(distance(a, b) / 0.32))
  if (r === 0.06 && n > 12 && n <= 100) return fireLine(g, a, b, n)
  for (let j = 1; j <= n; j++) {
    const p = { x: a.x + ((b.x - a.x) * j) / n, z: a.z + ((b.z - a.z) * j) / n }
    const hit = obstacle(w, p, r, a, a, b, g)
    if (hit) return hit
  }
}
export function surface(w: World, p: Point) {
  const under = index(w).get(cell(snap(p.x), snap(p.z)))
  if (under?.kind === 'Drawbridge' && under.open && under.hp) return level(w, p) + 0.16
  if (under?.kind === 'Bridge' && under.hp) return 1.12
  if (w.events.some((e) => e.kind === 'Flood' && Math.abs(p.x - e.x) < 11.5 && Math.abs(p.z - e.z) < 24))
    return 1.24
  return Math.max(-0.42, level(w, p))
}
function sight(w: World, a: Point, b: Point) {
  return !sweep(w, a, b, 0.06)
}
function harm(w: World, v: Village, n: number) {
  const h = v.hero
  if (h.block && (h.energy ?? 100) >= 8) {
    h.energy = (h.energy ?? 100) - 8
    n = Math.ceil(n * 0.2)
  }
  h.hp = Math.max(0, h.hp - n)
}
function hitUnit(w: World, u: Unit, n: number) {
  if (u.hp > 0 && u.hp <= n && u.post) {
    const c = w.forts[u.post]?.crown
    if (c) c.losses++
  }
  u.hp -= n
  u.hit = w.frame
}
function shoot(
  w: World,
  i: number,
  a: Point,
  dir: Point,
  power: number,
  range: number,
  hero = false,
  siege = false,
) {
  const d = Math.hypot(dir.x, dir.z) || 1
  w.bolts.push({
    id: ++w.uid,
    hero,
    siege,
    x: a.x,
    z: a.z,
    dx: dir.x / d,
    dz: dir.z / d,
    power,
    range,
    owner: i,
  })
}
// Only siege hits break masonry. A closed gate takes one combined battering
// hit every two seconds, independent of how many attackers reach its doorway.
function breach(w: World, b: Building, siegePower = 0) {
  if (!b.hp || (!masonry(b) && b.kind !== 'Gate') || b.open) return
  if (siegePower) {
    if ((b.siegeHit ?? 0) > w.frame) return
    b.siegeHit = w.frame + 10
  } else {
    if (b.kind !== 'Gate' || (b.gateHit ?? 0) > w.frame) return
    b.gateHit = w.frame + 10
  }
  const damage = siegePower ? Math.ceil(siegePower * 0.52) : 6
  b.hp = Math.max(0, b.hp - Math.ceil(damage / (b.tier >= 2 ? 2 : 1)))
  const fort = b.district && w.forts[b.district]
  if (fort) (fort.breaches ??= {})[key(b)] = b.hp
  if (!b.hp) {
    if (fort) connectRamparts(cottages(fort))
    else joinWalls(w)
    invalidateRoutes(w)
    notify(
      w,
      (fort ? fort.name : (w.v[b.owner]?.name ?? 'Town')) + ' · ' + b.kind + ' breached at ' + key(b),
      'clash',
    )
  }
}
function heroStrike(w: World, i: number, dir: Point, ranged: boolean) {
  const h = w.v[i].hero
  const cost = ranged ? 16 : 12
  if ((h.ready ?? 0) > w.frame || h.block || h.carry) return
  if ((h.energy ?? 100) < cost) return notify(w, 'Recover stamina', '')
  h.sneak = false
  h.energy = (h.energy ?? 100) - cost
  h.ready = w.frame + (ranged ? 5 : 2)
  if (ranged) {
    shoot(w, i, h, dir, 42, 30, true)
    return notify(w, 'Bolt loosed', 'clash')
  }
  const targets: { d: number; hit: () => void }[] = []
  function check(t: Point, size: number, hit: () => void) {
    const d = distance(t, h)
    if (d < 2.65 + size && ((t.x - h.x) * dir.x + (t.z - h.z) * dir.z > d * 0.43 || d < 1) && sight(w, h, t))
      targets.push({ d: d - size, hit })
  }
  for (const u of w.units) if (u.hp > 0 && isFoe(w, i, u)) check(u, 0.5, () => hitUnit(w, u, 36))
  for (const v of w.v) if (hostile(w, i, w.v.indexOf(v))) check(v.hero, 0.4, () => harm(w, v, 26))
  for (const b of w.buildings)
    if (
      solid(b) &&
      !masonry(b) &&
      !['Moat', 'Canal', 'Drawbridge'].includes(b.kind) &&
      hostile(w, i, b.owner)
    )
      check(b, b.kind === 'Keep' ? 2 : 1, () =>
        b.kind === 'Gate' ? breach(w, b) : (b.hp = Math.max(0, b.hp - 19)),
      )
  for (const f of Object.values(w.forts)) if (enemies(f, i)) check(f, 3.5, () => damageFort(w, f, i, 22))
  notify(w, targets.length ? 'Strike landed' : 'Sword swing', 'clash')
  targets.sort((a, b) => a.d - b.d)[0]?.hit()
}
function projectiles(w: World, formation: Formation) {
  const forts = Object.values(w.forts)
  w.bolts = w.bolts.filter((b) => {
    const i = b.owner
    for (let n = 0; n < 9; n++) {
      b.x += b.dx * 0.4
      b.z += b.dz * 0.4
      b.range -= 0.4
      const wall = obstacle(w, b, 0.06)
      if (wall) {
        const fort = wall.district ? w.forts[wall.district] : undefined
        if (solid(wall) && (fort ? enemies(fort, i) : !wall.scenery && hostile(w, i, wall.owner))) {
          if (masonry(wall) || wall.kind === 'Gate') {
            if (b.siege) breach(w, wall, b.power)
          } else if (wall.kind !== 'Drawbridge')
            wall.hp = Math.max(0, wall.hp - Math.ceil(b.power * (b.siege ? 1.5 : 0.35)))
        }
        return false
      }
      const u = formation.find(b, 0.68, (u) => u.hp > 0 && isFoe(w, i, u), true)
      if (u) {
        hitUnit(w, u, b.power)
        return false
      }
      const v = w.v.find((v, j) => hostile(w, i, j) && distance(v.hero, b) < 0.68)
      if (v) {
        harm(w, v, b.power)
        return false
      }
      const fort = forts.find(
        (f) => Math.abs(f.x - b.x) < 3.8 && f.status === 'Active' && distance(b, f) < 3.8,
      )
      if (fort) {
        if (enemies(fort, i)) damageFort(w, fort, i, Math.ceil(b.power * (b.siege ? 1.65 : 0.46)))
        return false
      }
      if (b.range <= 0) return false
    }
    return true
  })
}
type Waypoint = Point & { g: number; score: number; parent?: Waypoint }
const routes = new WeakMap<World, number>()
function invalidateRoutes(w: World) {
  routes.set(w, (routes.get(w) ?? 0) + 1)
}
const paths = new WeakMap<Point, { end: string; until: number; path: Point[] }>()
// A bounded A* search prefers paved routes. Weight long journeys toward
// the destination so we spend the budget on progress, not a broad flood fill.
function route(w: World, grid: Ground, from: Point, dest: Point, owner: number, budget?: { left: number }) {
  const start = { x: snap(from.x), z: snap(from.z), g: 0, score: 0 },
    goal = { x: snap(dest.x), z: snap(dest.z) }
  const long = distance(start, goal) > 48
  const open: Waypoint[] = [start],
    best = new Map([[cell(start.x, start.z), 0]])
  let near: Waypoint = start
  for (let rounds = 0; rounds < 700 && open.length; rounds++) {
    if (budget) budget.left--
    let j = 0
    for (let i = 1; i < open.length; i++) if (open[i].score < open[j].score) j = i
    const current = open.splice(j, 1)[0]
    if (current.g > best.get(cell(current.x, current.z))!) continue
    if (distance(current, goal) < distance(near, goal)) near = current
    if (distance(current, goal) < 0.5) break
    const currentHeight = grid.height(current.x, current.z)
    for (const [x, z] of adjacent) {
      const p = { x: current.x + x * 3, z: current.z + z * 3 },
        id = cell(p.x, p.z),
        b = grid.get(id)
      if ((best.get(id) ?? Infinity) <= current.g + 0.72) continue
      const height = grid.height(p.x, p.z)
      if (!grid.passable(b, height)) continue
      // The centre of an unrelated keep is solid even when its street grid is empty.
      if (
        !b &&
        nearbyForts(w, p).some(
          (f) =>
            f.status !== 'Ruins' &&
            Math.abs(f.x - p.x) < 3.54 &&
            Math.abs(f.z - p.z) < 3.54 &&
            distance(f, dest) > 6,
        )
      )
        continue
      const slope = Math.abs(height - currentHeight)
      const block = b && solid(b)
      if (
        block &&
        (masonry(b) ||
          ['Moat', 'Canal', 'Drawbridge'].includes(b.kind) ||
          (b.kind === 'Gate' && (b.scenery || !hostile(w, owner, b.owner))))
      )
        continue
      const cost = block
        ? b.kind === 'Gate'
          ? 9
          : !b.scenery && hostile(w, owner, b.owner)
            ? 12
            : 60
        : b?.hp && b.kind === 'Gate' && b.district && distance(dest, w.forts[b.district]) > 54
          ? 18 // March around cities on the way to a distant objective.
          : b?.hp && ['Road', 'Bridge', 'Drawbridge', 'Gate'].includes(b.kind)
            ? 0.72
            : 1 + Math.max(0, slope - 0.5)
      const g = current.g + (distance(p, goal) < 1 ? 1 : cost)
      if (g >= (best.get(id) ?? Infinity)) continue
      best.set(id, g)
      open.push({
        ...p,
        g,
        score:
          g +
          (long
            ? (Math.abs(p.x - goal.x) + Math.abs(p.z - goal.z)) * 0.36 + distance(p, goal) * 0.07
            : distance(p, goal) * 0.32),
        parent: current,
      })
    }
  }
  const out: Point[] = []
  for (let n: Waypoint | undefined = near; n?.parent; n = n.parent) out.unshift({ x: n.x, z: n.z })
  return out
}
// Route toward a crossing before the formation piles up against the bank.
// Search a short stretch ahead, even for orders thousands of metres away.
// Only use a continuous span with a dry approach and exit.
function detour(grid: Ground, from: Point, goal: Point) {
  if (!grid.bridges.length) return
  const d = distance(from, goal)
  if (d < 6) return
  let shore: Point | undefined
  for (let k = 1; k < Math.min(96, d); k += 2) {
    const x = snap(from.x + ((goal.x - from.x) * k) / d),
      z = snap(from.z + ((goal.z - from.z) * k) / d)
    if (!grid.passable(grid.get(cell(x, z)), grid.height(x, z))) {
      shore = { x, z }
      break
    }
  }
  if (!shore) return
  let best = Infinity,
    crossing: Point | undefined
  for (const b of grid.bridges) {
    if (!grid.passable(b, 0)) continue
    for (const axis of ['x', 'z'] as const) {
      if (Math.abs(shore[axis] - b[axis]) > 18 || (b[axis] - from[axis]) * (goal[axis] - b[axis]) <= 0)
        continue
      const direction = Math.sign(goal[axis] - b[axis]) * 3
      const entry = { x: b.x, z: b.z, [axis]: b[axis] - direction }
      if (!grid.land(entry.x, entry.z) || grid.height(entry.x, entry.z) < 0.4) continue
      const exit = { x: b.x, z: b.z }
      for (let k = 0; k < grid.bridges.length; k++) {
        exit[axis] += direction
        if (!grid.land(exit.x, exit.z)) break
        if (grid.height(exit.x, exit.z) < 0.4) continue
        const cost = distance(from, entry) + distance(exit, goal) + distance(entry, exit)
        if (cost < best) {
          best = cost
          crossing = exit
        }
        break
      }
    }
  }
  return crossing
}
function itinerary(w: World, grid: Ground, u: Point, goal: Point, owner: number, budget?: { left: number }) {
  const crossing = detour(grid, u, goal)
  // On clear ground the formation can fan out after crossing, rather than
  // queuing behind a single column turning at the water's edge.
  if (budget && !crossing && distance(u, goal) < 48) {
    budget.left -= 8
    if (grid.crossing(u, goal) && !sweep(w, u, goal, 0.25)) return []
  }
  const path = route(w, grid, u, crossing ?? goal, owner, budget)
  if (crossing && path.length > 1 && distance(path.at(-1)!, crossing) < 0.1) {
    const from = path.at(-2)!
    const beyond = { x: crossing.x + (crossing.x - from.x) * 2, z: crossing.z + (crossing.z - from.z) * 2 }
    if (grid.crossing(crossing, beyond) && !sweep(w, crossing, beyond, 0.25)) path.push(beyond)
  }
  return path
}

// Share short-lived routes across staggered orders. Cache the first few legs
// as well so the next rank can join an existing path without a fresh search.
type Marches = { frame: number; expires: number; left: number; paths: Map<string, Point[]> }
const marches = new WeakMap<World, Marches>()
function march(w: World, grid: Ground, u: Point, goal: Point, owner: number, end: string) {
  if (w.units.length < 80 || !('role' in u)) return itinerary(w, grid, u, goal, owner)
  let group = marches.get(w)
  if (!group || group.expires < w.frame) {
    group = { frame: -1, expires: w.frame + 64, left: 0, paths: new Map() }
    marches.set(w, group)
  }
  if (group.frame !== w.frame) {
    group.frame = w.frame
    group.left = 1600
  }
  const prefix = owner + ':' + end + ':'
  const id = prefix + snap(u.x) + ',' + snap(u.z)
  let path = group.paths.get(id)
  if (!path) {
    // While waiting for a search, only take a collision-tested, dry stride.
    if (group.left <= 0) return
    path = itinerary(w, grid, u, goal, owner, group)
    group.paths.set(id, path)
    for (let k = 0; k < Math.min(6, path.length - 1); k++) {
      const leg = prefix + key(path[k])
      if (!group.paths.has(leg)) group.paths.set(leg, path.slice(k + 1))
    }
  }
  return path.slice()
}
function travel(w: World, grid: Ground, u: Point, goal: Point, speed: number, owner: number) {
  let aim = goal
  if (distance(u, goal) > 4 || !grid.crossing(u, goal) || !sight(w, u, goal)) {
    let cache = paths.get(u)
    const end = key({ x: snap(goal.x), z: snap(goal.z) }) + '@' + (routes.get(w) ?? 0)
    if (!cache || cache.end !== end || cache.until < w.frame) {
      const path = march(w, grid, u, goal, owner, end)
      cache = {
        end,
        until: path ? w.frame + 64 : w.frame,
        path: path ?? (cache?.end === end ? cache.path : []),
      }
      paths.set(u, cache)
    }
    // Two abreast can straddle the exact centre of a waypoint indefinitely.
    // Advance once the next leg is clear, but never skip a solid corner.
    while (cache.path.length) {
      const d = distance(cache.path[0], u)
      const exit = cache.path.length === 1 && d < 2 && distance(cache.path[0], goal) > 4
      const next = cache.path[1]
      if (d < 0.53 || exit || (d < 1.88 && next && grid.crossing(u, next) && !sweep(w, u, next, 0.25)))
        cache.path.shift()
      else break
    }
    aim = cache.path[0] || goal
  }
  const d = distance(aim, u) || 1
  const under = grid.get(cell(snap(u.x), snap(u.z)))
  const factor = under?.hp && (under.kind === 'Bridge' || under.kind === 'Road') ? 1.23 : 1
  const step = Math.min(d, (speed * factor) / 5)
  const dx = ((aim.x - u.x) * step) / d,
    dz = ((aim.z - u.z) * step) / d
  const p = { x: u.x + dx, z: u.z + dz }
  const water = !grid.crossing(u, p)
  const block = sweep(w, u, p, 0.22)
  const fort = nearbyForts(w, p).find(
    (t) =>
      t.status !== 'Ruins' &&
      Math.abs(p.x - t.x) < 3.54 &&
      Math.abs(p.z - t.z) < 3.54 &&
      distance(t, p) < distance(t, u),
  )
  if (water || block || fort) {
    if (water && 'role' in u) (u as Unit).state = 'Needs bridge'
    const cache = paths.get(u)
    if (cache) cache.until = Math.min(cache.until, w.frame + 6)
    if (block && !block.scenery && hostile(w, owner, block.owner)) return block
    const choices = [
      { x: u.x + dx, z: u.z },
      { x: u.x, z: u.z + dz },
      { x: u.x - dz, z: u.z + dx },
      { x: u.x + dz, z: u.z - dx },
    ]
    for (const q of choices)
      if (
        distance(u, q) > 0.025 &&
        grid.crossing(u, q) &&
        (!water || distance(q, aim) < distance(u, aim)) &&
        !sweep(w, u, q, 0.22) &&
        (!fort || Math.abs(q.x - fort.x) >= 3.54 || Math.abs(q.z - fort.z) >= 3.54)
      ) {
        u.x = q.x
        u.z = q.z
        break
      }
    return block
  }
  u.x = p.x
  u.z = p.z
  if ('role' in u) (u as Unit).facing = Math.atan2(dx, dz)
}
function civilianLife(w: World, grid: Ground, c: Citizen, formation: Formation) {
  const v = w.v[c.owner]
  if (c.wait > 0) {
    c.wait--
    return
  }
  const threat = formation.find(c, 7, (t) => isFoe(w, c.owner, t), true)
  if (w.events.some((e) => e.kind === 'Storm' && e.owner === c.owner)) {
    const nearest = w.buildings.find(
      (b) => b.kind === 'Shelter' && b.owner === c.owner && b.hp && distance(c, b) <= protection.Shelter,
    )
    if (nearest) {
      c.dest = { x: nearest.x, z: nearest.z + 1.65 }
      if (distance(c, c.dest) < 1) return
    }
  }
  if (threat) c.dest = { x: v.x, z: v.z + 3 }
  if (distance(c, c.dest) < 0.65) {
    const roads = w.buildings.filter(
      (b) => b.kind === 'Road' && b.hp && b.owner === c.owner && !b.public && distance(b, c) < 46,
    )
    const r = rng(w.seed, c.id, w.frame)
    const workplace: Record<string, string> = {
      Forester: 'Woodlot',
      Farmer: 'Farm',
      Mason: 'Quarry',
      Smith: 'Smithy',
      Miner: 'Mine',
      Miller: 'Mill',
      Trader: 'Market',
      Weaver: 'Weaver',
    }
    const sites = w.buildings.filter(
      (b) => b.owner === c.owner && b.hp && !b.planned && b.kind === workplace[c.job],
    )
    const site = sites[Math.floor(r() * sites.length)]
    const next =
      (site && distance(site, c) > 5 && roads.find((b) => distance(b, site) < 4.4)) ||
      roads[Math.floor(r() * roads.length)]
    if (c.job === 'Trader' && w.time % 2 === 0 && roads.length && !gates(w, c.owner).locked) v.gold++
    if (c.job === 'Builder') {
      const site = w.buildings.find(
        (b) => b.owner === c.owner && b.hp < 100 && b.hp > 0 && distance(b, c) < 4.5,
      )
      if (site && v.wood) {
        site.hp = Math.min(100, site.hp + 4)
        v.wood--
      }
    }
    c.dest = next ? { x: next.x + (r() - 0.5) * 1.3, z: next.z + (r() - 0.5) * 1.3 } : { x: v.x, z: v.z + 3 }
    c.wait = Math.floor(r() * 9)
  } else {
    const previous = { x: c.x, z: c.z }
    travel(w, grid, c, c.dest, 1.65, c.owner)
    if (distance(previous, c) < 0.01 && w.frame % 5 === 0) c.dest = { x: c.x, z: c.z }
  }
}
export function defenders(f: Fort) {
  if (f.crown) return Math.max(0, f.crown.army - f.crown.losses)
  return Math.min(16, Math.ceil(f.max / 61) + Math.floor(f.court.pop / 55))
}
function reinforcements(w: World) {
  for (const f of Object.values(w.forts)) {
    if (f.status !== 'Active') continue
    const besieged =
      w.units.some((u) => Math.abs(u.x - f.x) < 30 && enemies(f, u.owner) && distance(u, f) < 30) ||
      w.v.some((v, i) => enemies(f, i) && !v.hero.sneak && distance(v.hero, f) < 30)
    if (!besieged) {
      if (f.mustered && (f.quiet = (f.quiet ?? 0) + 1) >= 90) {
        f.mustered = false
        w.units = w.units.filter((u) => u.post !== f.id)
      }
      continue
    }
    f.quiet = 0
    const deployed = w.units.filter((u) => u.post === f.id && u.hp > 0).length
    if (f.mustered && (!f.crown || w.time % 6 || deployed >= 8)) continue
    f.mustered = true
    for (let n = deployed; n < Math.min(18, defenders(f)); n++) {
      const x = f.x + Math.cos(n * 2) * 5,
        z = f.z + Math.sin(n * 2) * 5
      if (!index(w).land(x, z)) continue
      w.units.push({
        id: ++w.uid,
        post: f.id,
        role: 'Sentry',
        owner: -1,
        hp: 65 + Math.min(75, Math.floor(f.max / 12)),
        enemy: -1,
        x,
        z,
        target: { x, z },
      })
    }
  }
}
function standing(w: World, around: Point[]) {
  const fixed: Point[] = []
  for (const f of Object.values(w.forts)) {
    if (
      f.status !== 'Active' ||
      f.mustered ||
      !around.some((t) => Math.abs(t.x - f.x) < 12 && Math.abs(t.z - f.z) < 13)
    )
      continue
    fixed.push(...sentries(f, defenders(f)))
  }
  return fixed
}
export function heroMotion(w: World, i: number, p: Point) {
  return walkHero(w, i, p, standing(w, [w.v[i].hero]), (a, b) => !sweep(w, a, b, 0.28))
}
// Remember which bank a traveller came from if a flood takes out a bridge.
// Older saves may contain soldiers already swimming. Bring them ashore on
// the homeward side before indexing the crowd, never along their attack vector.
const bank = new WeakMap<Point, Point>()
function checkFooting(w: World, grid: Ground, t: Unit | Citizen) {
  if (grid.land(t.x, t.z)) {
    const b = grid.get(cell(snap(t.x), snap(t.z)))
    if (b?.kind !== 'Bridge' && b?.kind !== 'Drawbridge') {
      let here = bank.get(t)
      if (!here) {
        here = { x: t.x, z: t.z }
        bank.set(t, here)
      }
      here.x = t.x
      here.z = t.z
    }
    return
  }
  const last = bank.get(t)
  const home = w.v[t.owner] ?? ('post' in t && t.post ? w.forts[t.post] : undefined)
  let dry = last && grid.land(last.x, last.z) ? last : undefined
  if (!dry) {
    const heading = home ? Math.atan2(home.z - t.z, home.x - t.x) : 0
    for (let r = 1; r <= 36 && !dry; r++)
      for (let i = 0; i < 16; i++) {
        const a = heading + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 8
        const p = { x: t.x + r * Math.cos(a), z: t.z + r * Math.sin(a) }
        if (grid.land(p.x, p.z) && !obstacle(w, p, 0.34)) {
          dry = p
          break
        }
      }
    if (!dry && home) dry = { x: home.x, z: home.z + 5 }
  }
  if (dry) {
    t.x = dry.x
    t.z = dry.z
    paths.delete(t)
  } else if ('hp' in t) t.hp = 0
}
function motion(w: World, second: boolean) {
  const grid = index(w)
  if (second) reinforcements(w)
  for (const v of w.v) {
    const h = v.hero
    h.energy = Math.min(100, (h.energy ?? 100) + (h.block ? 0 : 2))
    if ((h.energy ?? 0) < 8) h.block = false
  }
  for (const t of w.units) checkFooting(w, grid, t)
  for (const t of w.citizens) checkFooting(w, grid, t)
  const formation = new Formation(w.units)
  projectiles(w, formation)
  const resolveCrowd = crowd(
    w,
    standing(w, [...w.units, ...w.citizens]),
    (a, b, r) =>
      grid.crossing(a, b) &&
      !sweep(w, a, b, Math.min(r, 0.34)) &&
      !nearbyForts(w, b).some(
        (t) =>
          t.status !== 'Ruins' &&
          Math.abs(b.x - t.x) < 3.54 &&
          Math.abs(b.z - t.z) < 3.54 &&
          distance(b, t) < distance(a, t),
      ),
  )
  for (const c of w.citizens) civilianLife(w, grid, c, formation)
  const active = Object.values(w.forts).filter((f) => f.status === 'Active')
  const masks = w.v.map((_, i) => w.v.reduce((bits, _, j) => (hostile(w, i, j) ? bits | (2 << j) : bits), 1))
  for (let pos = 0; pos < w.units.length; pos++) {
    const u = w.units[pos]
    if (u.hp <= 0) continue
    u.id ??= ++w.uid
    const i = u.owner,
      base = w.v[i],
      spec = troops[u.role as Troop] ?? troops.Guard,
      arch = !!spec.range,
      siege = spec.tier >= 2,
      fort = u.post ? w.forts[u.post] : null
    const friendly = i >= 0
    const fights = (j: number) => (friendly ? hostile(w, i, j) : isFoe(w, j, u))
    const enemy = formation.find(
      u,
      arch ? spec.range : 9,
      (t) => t.hp > 0 && (friendly ? isFoe(w, i, t) : t.owner >= 0 && fights(t.owner)),
      false,
      false,
      friendly ? masks[i] : ~1,
    )
    const victim = w.v.find((v, j) => fights(j) && distance(u, v.hero) < (v.hero.sneak ? 2 : 7))
    const strong = friendly
      ? active.find(
          (f) =>
            Math.abs(f.x - u.x) < (arch ? spec.range : 6.3) &&
            (!f.crown || !defenders(f)) &&
            enemies(f, i) &&
            distance(f, u) < (arch ? spec.range : 6.3),
        )
      : undefined
    const home = base ? { x: base.x, z: base.z + 4 } : u.target
    if (friendly && distance(u, home) < 8 && second) u.hp = Math.min(spec.hp, u.hp + 6)
    if (friendly && u.hp <= 13 && u.order !== 'Hold') u.order = 'Withdraw'
    if (u.order === 'Withdraw' && u.hp >= 55) u.order = 'Patrol'
    let aim: Point = u.target,
      pace = spec.speed
    const ready = w.frame >= (u.cooldown || 0)
    const strike = (b: Building) => {
      u.state = 'Breach'
      if (!ready) return
      if (masonry(b) || ['Moat', 'Canal', 'Drawbridge'].includes(b.kind)) return
      if (b.kind === 'Gate') {
        breach(w, b)
        u.cooldown = w.frame + 5
        return
      }
      if (['Keep', 'Treasury', 'Storehouse'].includes(b.kind)) loot(w, b, 18, base ? i : undefined)
      b.hp = Math.max(0, b.hp - (siege ? spec.power : 13))
      u.cooldown = w.frame + 5
    }
    if (
      siege &&
      grid.inSiegeRange(u) &&
      u.order !== 'Withdraw' &&
      (u.order === 'March' || !friendly || enemy)
    ) {
      const goal = enemy ?? victim?.hero ?? u.target
      const d = distance(u, goal) || 1
      const scale = Math.min(1, spec.range / d)
      const hit = sweep(w, u, { x: u.x + (goal.x - u.x) * scale, z: u.z + (goal.z - u.z) * scale }, 0.06)
      if (
        hit &&
        (wall(hit) || masonry(hit)) &&
        (hit.district ? friendly && enemies(w.forts[hit.district], i) : !hit.scenery && fights(hit.owner))
      ) {
        u.state = 'Siege'
        u.facing = Math.atan2(goal.x - u.x, goal.z - u.z)
        if (ready) {
          shoot(w, i, u, { x: goal.x - u.x, z: goal.z - u.z }, spec.power, spec.range + 2, false, true)
          u.cooldown = w.frame + spec.delay
        }
        continue
      }
    }
    if (u.order === 'Withdraw') {
      aim = home
      u.state = 'Retreat'
    } else if (fort && distance(u, fort) > 14) {
      aim = u.target
      u.state = 'Regroup'
    } else if (enemy || victim) {
      aim = enemy || victim!.hero
      const d = distance(aim, u)
      if (d < (arch ? spec.range : u.role === 'Pikeman' ? 2.8 : 1.95) && sight(w, u, aim)) {
        u.state = 'Fight'
        u.facing = Math.atan2(aim.x - u.x, aim.z - u.z)
        if (ready) {
          if (arch)
            shoot(w, i, u, { x: aim.x - u.x, z: aim.z - u.z }, spec.power, spec.range + 2, false, siege)
          else if (enemy) hitUnit(w, enemy, friendly ? spec.power : fort ? 17 : 13)
          else harm(w, victim!, 12)
          u.cooldown = w.frame + spec.delay
        }
        continue
      }
      u.state = 'Pursue'
    } else if (strong && sight(w, u, strong)) {
      u.state = 'Siege'
      if (ready) {
        if (arch)
          shoot(
            w,
            i,
            u,
            { x: strong.x - u.x, z: strong.z - u.z },
            siege ? spec.power : 27,
            spec.range + 2,
            false,
            siege,
          )
        else damageFort(w, strong, i, 13)
        u.cooldown = w.frame + spec.delay
      }
      continue
    } else {
      let target: Building | undefined
      if (!friendly || base.relations.includes('Hostile')) {
        for (let x = snap(u.x) - 3; x <= snap(u.x) + 3 && !target; x += 3)
          for (let z = snap(u.z) - 3; z <= snap(u.z) + 3; z += 3) {
            const t = grid.get(cell(x, z))
            if (
              t &&
              !t.scenery &&
              solid(t) &&
              !masonry(t) &&
              !['Moat', 'Canal', 'Gate', 'Drawbridge'].includes(t.kind) &&
              fights(t.owner) &&
              distance(t, u) < (t.kind === 'Keep' ? 3.75 : 2.55) &&
              sight(w, u, t)
            ) {
              target = t
              break
            }
          }
      }
      if (target) {
        strike(target)
        continue
      }
      if (fort) {
        aim = {
          x: fort.x + Math.sin(w.frame * 0.04 + u.id) * 6,
          z: fort.z + Math.cos(w.frame * 0.04 + u.id) * 6,
        }
        pace = 1.7
        u.state = 'Sentry'
      } else if (!friendly) {
        const plunder =
          w.buildings.find(
            (b) =>
              b.hp &&
              b.owner === u.enemy &&
              ['Treasury', 'Storehouse'].includes(b.kind) &&
              distance(u, b) < 40,
          ) ||
          w.buildings.find(
            (b) =>
              solid(b) &&
              b.owner === u.enemy &&
              ['Market', 'Workshop'].includes(b.kind) &&
              distance(b, u) < 13,
          )
        aim = plunder || u.target
        u.state = 'Raid'
      } else if (u.order === 'Patrol') {
        const corners = [
          [-9, 6],
          [9, 6],
          [9, -6],
          [-9, -6],
        ]
        const [x, z] = corners[(Math.floor(w.frame / 45) + u.id) % 4]
        aim = { x: base.x + x, z: base.z + z }
        pace = 2.3
        u.state = 'Patrol'
      } else u.state = distance(u, aim) < 1 ? 'Hold' : 'March'
    }
    if (distance(u, aim) > 0.5) {
      const x = u.x,
        z = u.z
      const block = travel(w, grid, u, aim, pace, i)
      formation.moved(pos, x, z)
      if (block && !block.scenery && solid(block) && fights(block.owner)) {
        if (masonry(block) || ['Moat', 'Canal', 'Drawbridge'].includes(block.kind)) u.state = 'Blocked'
        else strike(block)
      }
    }
  }
  resolveCrowd()
  if (second) {
    formation.rebuild()
    for (const b of w.buildings)
      if (b.hp && tower(b.kind)) {
        const foe = formation.find(
          b,
          protection[b.kind],
          (u) => isFoe(w, b.owner, u) && sight(w, b, u),
          false,
          true,
        )
        if (foe) hitUnit(w, foe, b.kind === 'Guard Tower' ? 36 : 20)
      }
    for (const f of active)
      if (f.status === 'Active') {
        const near = formation.find(f, 19, (u) => enemies(f, u.owner))
        if (near) hitUnit(w, near, 13 + Math.min(25, Math.floor(f.max / 65)))
        else
          for (const [j, v] of w.v.entries())
            if (enemies(f, j) && !v.hero.sneak && distance(v.hero, f) < 25) harm(w, v, 13)
      }
  }
  w.units = w.units.filter(
    (u) =>
      u.hp > 0 &&
      (u.owner !== -1 ||
        (u.post
          ? w.forts[u.post]?.status === 'Active'
          : w.events.some((e) => e.kind === 'Raid' && e.owner === u.enemy))),
  )
}
