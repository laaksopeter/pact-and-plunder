export type Point = { x: number; z: number }
export const names = ['Harborkeep', 'Ironvale', 'Greenford', 'Ashwick']
export const colors = ['#338fa4', '#c44938', '#719840', '#8b66a7']
export const prices = {
  Road: 4,
  House: 35,
  Workshop: 60,
  Market: 65,
  Well: 25,
  Watchtower: 70,
  Wall: 18,
  Bridge: 45,
}
export type Kind = keyof typeof prices | 'Keep'
export type Building = Point & { kind: Kind; owner: number; hp: number; tier: number }
export type Fort = Point & {
  id: string
  name: string
  hp: number
  max: number
  owner: number
  status: 'Active' | 'Defeated' | 'Annexed' | 'Ruins'
}
export type Unit = Point & { owner: number; hp: number; target: Point; enemy: number }
export type EventKind = 'Wildfire' | 'Flood' | 'Earthquake' | 'Raid' | 'Aid'
export type Hazard = Point & { kind: EventKind; end: number; owner: number }
export type Village = Point & {
  name: string
  gold: number
  wood: number
  hero: Point & { hp: number; carry: string; mounted: boolean }
  relations: string[]
}
export type World = {
  seed: string
  v: Village[]
  buildings: Building[]
  forts: Record<string, Fort>
  units: Unit[]
  events: Hazard[]
  rocks: Point[]
  time: number
  news: string
  seq: number
  sound: string
}
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const snap = (n: number) => Math.round(n / 3) * 3
export const chunk = (n: number) => Math.floor((n + 24) / 48)
export function murmur(s: string) {
  const bytes = new TextEncoder().encode(s)
  let h = 0,
    i = 0
  while (i < bytes.length) {
    const n = bytes.length - i
    let k = bytes[i++] | (bytes[i++] << 8) | (bytes[i++] << 16) | (bytes[i++] << 24)
    k = Math.imul(k, 0xcc9e2d51)
    k = Math.imul((k << 15) | (k >>> 17), 0x1b873593)
    h ^= k
    if (n >= 4) h = (Math.imul((h << 13) | (h >>> 19), 5) + 0xe6546b64) | 0
  }
  h ^= bytes.length
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}
export function rng(seed: string, x: number, z: number) {
  let a = murmur(JSON.stringify([seed, x, z]))
  return () => {
    let t = (a += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const phase = new Map<string, number>()
export function terrain(seed: string, x: number, z: number) {
  if (!phase.has(seed)) phase.set(seed, (murmur(seed) % 628) / 100)
  const a = phase.get(seed)!,
    d = Math.abs(x),
    r = Math.max(0, Math.abs(z - 18) - 30)
  const bank = Math.abs(x - Math.min(10, r * 0.12) * Math.sin(z * 0.04 + a)) - 4
  const coast = Math.min(1, Math.max(0, (Math.max(d, r) - 62) / 38))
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
export function frontier(seed: string, i: number, j: number): Fort | null {
  if (!i && (j === 0 || j === 1)) return null
  const rand = rng(seed, i, j),
    n = Math.floor(rand() * 3)
  const x = i * 48 + (i ? Math.floor(rand() * 5) * 3 - 6 : 15),
    z = j * 48 + Math.floor(rand() * 5) * 3 - 6
  if (terrain(seed, x, z) < 0.5) return null
  const hp = [90, 150, 220][n]
  return {
    id: i + ',' + j,
    x,
    z,
    hp,
    max: hp,
    status: 'Active',
    owner: -1,
    name: ['Bandit Camp', 'Iron Fortress', 'Rival Citadel'][n],
  }
}
export function explore(w: World, p: Point, r = 2) {
  for (let i = chunk(p.x) - r; i <= chunk(p.x) + r; i++)
    for (let j = chunk(p.z) - r; j <= chunk(p.z) + r; j++) {
      const f = frontier(w.seed, i, j)
      if (f && !w.forts[f.id]) w.forts[f.id] = f
    }
}
export function realm(seed: string, labels: string[]): World {
  const w: World = {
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
    const x = i % 2 ? 18 : -18,
      z = i >= 2 ? 36 : 0
    w.v.push({
      x,
      z,
      name,
      gold: 480,
      wood: 140,
      hero: { x, z: z + 8, hp: 100, carry: '', mounted: false },
      relations: labels.map(() => 'Neutral'),
    })
    function add(kind: Kind, a: number, b: number) {
      w.buildings.push({ x: x + a, z: z + b, owner: i, hp: 100, kind, tier: 1 })
    }
    add('Keep', 0, 0)
    add('House', -6, 3)
    add('House', 6, 3)
    add('Workshop', -6, -3)
    add('Market', 6, -3)
    for (let t = -9; t <= 9; t += 3) if (t) add('Road', 0, t)
    for (let t = -12; t <= 12; t += 3) if (t) add('Road', t, 0)
    for (let k = 0; k < 3; k++) recruit(w, i)
  })
  for (const z of labels.length > 2 ? [0, 36] : [0])
    for (const x of [-3, 0, 3]) w.buildings.push({ x, z, kind: 'Bridge', owner: z ? 2 : 0, tier: 3, hp: 100 })
  if (labels.length > 2)
    for (const x of [-18, ...(labels.length === 4 ? [18] : [])])
      for (let z = 12; z <= 24; z += 3)
        w.buildings.push({ x, z, kind: 'Road', owner: x < 0 ? 0 : 1, hp: 100, tier: 1 })
  explore(w, w.v[0], 4)
  return w
}
function recruit(w: World, i: number) {
  const v = w.v[i],
    x = v.x - 2 - (w.units.filter((u) => u.owner === i).length % 5),
    z = v.z + 5
  w.units.push({ x, z, hp: 60, owner: i, target: { x, z }, enemy: -1 })
}
export function income(w: World, i: number) {
  let gold = 3,
    wood = 2
  for (const b of w.buildings)
    if (b.hp > 0 && b.owner === i) {
      if (b.kind === 'House' || b.kind === 'Market') gold += b.tier * (b.kind === 'Market' ? 3 : 2)
      if (b.kind === 'Workshop') wood += b.tier * 3
    }
  for (const f of Object.values(w.forts))
    if (f.owner === i && f.status === 'Annexed') {
      gold += 14
      wood += 7
    }
  return { gold, wood }
}
export function threat(w: World) {
  const scores = w.v.map(
    (v, i) => v.gold + income(w, i).gold * 16 + w.units.filter((u) => u.owner === i).length * 30,
  )
  const sorted = [...scores].sort((a, b) => b - a)
  return sorted[0] > sorted[1] * 1.65 ? scores.indexOf(sorted[0]) : -1
}
export function requirements(w: World, b: Building) {
  return (['Road', 'Well', 'Market', 'Watchtower'] as Kind[]).map((k, i) =>
    w.buildings.some(
      (t) => t.hp > 0 && t.owner === b.owner && t.kind === k && distance(t, b) <= [4.4, 11, 15, 16][i],
    ),
  )
}
export function notify(w: World, msg: string, sound = 'horn') {
  w.news = msg
  w.seq++
  w.sound = sound
}
function trigger(w: World, i: number, kind: EventKind, p: Point = w.v[i]) {
  const v = w.v[i],
    r = rng(w.seed, w.time, w.seq)
  let { x, z } = p
  if (kind === 'Wildfire') {
    const b = w.buildings.find((b) => b.owner === i && b.hp && b.kind === 'House') || v
    x = b.x
    z = b.z
  }
  if (kind === 'Flood') {
    x = 0
    for (const b of w.buildings) if (b.kind === 'Bridge' && b.tier < 3 && Math.abs(b.z - z) < 24) b.hp = 0
  }
  if (kind === 'Earthquake') {
    for (const b of w.buildings)
      if (distance(b, v) < 30) b.hp = Math.max(0, b.hp - (b.kind === 'Wall' ? 70 : 12))
    for (let k = 0; k < 9; k++) w.rocks.push({ x: x + 8 + r() * 9, z: z + r() * 16 - 8 })
  }
  if (kind === 'Raid')
    for (let k = 0; k < 5; k++)
      w.units.push({ x: x - 16 - k, z: z - 9 + r() * 6, hp: 40, owner: -1, target: { x, z }, enemy: i })
  w.events.push({ kind, x, z, end: w.time + 45, owner: i })
  notify(
    w,
    kind === 'Aid' ? v.name + ' calls for aid!' : kind + ' at ' + v.name + '!',
    kind === 'Earthquake' || kind === 'Flood' ? 'thunder' : kind === 'Wildfire' ? 'fire' : 'horn',
  )
}
function damageFort(w: World, f: Fort, i: number, n: number) {
  f.hp = Math.max(0, f.hp - n)
  if (!f.hp) {
    f.owner = i
    f.status = 'Defeated'
    notify(w, f.name + ' has fallen. Decide its fate.')
  }
}
function hostile(w: World, i: number, j: number) {
  return i !== j && (i < 0 || j < 0 || w.v[i].relations[j] === 'Hostile')
}
export type Command = { type: string; x?: number; z?: number; value?: string; j?: number }
export function act(w: World, i: number, c: Command) {
  const v = w.v[i]
  if (!v) return
  const p = { x: c.x ?? v.x, z: c.z ?? v.z },
    h = v.hero,
    j = c.j ?? -1,
    k = c.value ?? ''
  if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) return
  const b = w.buildings.find((b) => distance(b, p) < 0.1)
  const f = Object.hasOwn(w.forts, k) ? w.forts[k] : undefined
  switch (c.type) {
    case 'explore':
      explore(w, p)
      break
    case 'visit':
      if (
        !h.carry &&
        (w.v.some((t, j) => distance(t, p) < 1 && (j === i || v.relations[j] === 'Allied')) ||
          Object.values(w.forts).some((t) => t.status === 'Annexed' && t.owner === i && distance(t, p) < 1))
      ) {
        h.x = p.x
        h.z = p.z + 8
      }
      break
    case 'move':
      if (distance(h, p) <= 5) {
        h.x = p.x
        h.z = p.z
      }
      break
    case 'mount':
      h.mounted = !h.mounted
      break
    case 'build': {
      if (
        !Object.hasOwn(prices, k) ||
        b ||
        snap(p.x) !== p.x ||
        snap(p.z) !== p.z ||
        Object.values(w.forts).some((t) => distance(t, p) < 6 && t.status !== 'Ruins')
      )
        return
      const kind = k as keyof typeof prices,
        cost = prices[kind],
        timber = Math.ceil(cost / 4)
      if (terrain(w.seed, p.x, p.z) < 0.4 !== (kind === 'Bridge'))
        return notify(w, 'Bridges span water. Other plots require dry land.', '')
      if (v.gold < cost || v.wood < timber) return notify(w, 'More gold or timber needed.', '')
      v.gold -= cost
      v.wood -= timber
      w.buildings.push({ ...p, kind, hp: 100, tier: 1, owner: i })
      notify(w, kind + ' built', 'build')
      break
    }
    case 'repair':
      if (b && b.owner === i && b.hp < 100 && v.wood >= 5) {
        v.wood -= 5
        b.hp = 100
        notify(w, 'Repaired ' + b.kind, 'build')
      }
      break
    case 'recruit':
      if (v.gold >= 40) {
        recruit(w, i)
        v.gold -= 40
        notify(w, 'Militia recruited')
      }
      break
    case 'march':
      {
        let rank = 0
        for (const u of w.units)
          if (u.owner === i) {
            u.target = { x: p.x + ((rank % 5) - 2) * 0.89, z: p.z + Math.floor(rank / 5) * 0.87 }
            rank++
          }
      }
      notify(w, 'Militia on the march')
      break
    case 'fate':
      if (f?.owner === i && f.status === 'Defeated') {
        f.status = j === 1 ? 'Annexed' : 'Ruins'
        if (j !== 1) {
          v.gold += 450
          v.wood += 120
        }
        notify(
          w,
          j === 1 ? 'Tribute secured' : 'Stronghold razed · +450 gold, +120 timber',
          j === 1 ? 'gold' : 'thunder',
        )
      }
      break
    case 'relation':
      if (w.v[j] && j !== i && ['Allied', 'Neutral', 'Hostile'].includes(k)) {
        w.v[j].relations[i] = v.relations[j] = k
        notify(w, v.name + ' & ' + w.v[j].name + ' · ' + k)
      }
      break
    case 'event':
      if (['Raid', 'Flood', 'Earthquake', 'Wildfire', 'Aid'].includes(k))
        trigger(w, i, k as EventKind, k === 'Aid' ? p : v)
      break
    case 'attack': {
      const range = k === 'Bow' ? 22 : 4
      const hit = (t: Point) =>
        distance(h, t) < range &&
        ((t.x - h.x) * p.x + (t.z - h.z) * p.z > distance(h, t) * 0.64 || distance(t, h) < 1.2)
      const u = w.units.find((u) => u.hp > 0 && hostile(w, i, u.owner) && hit(u))
      const fort = Object.values(w.forts).find((t) => t.status === 'Active' && hit(t))
      const victim = w.v.find((a, j) => hostile(w, i, j) && hit(a.hero))
      const structure = w.buildings.find((a) => a.hp && hostile(w, i, a.owner) && hit(a))
      if (u) u.hp -= 30
      else if (fort) damageFort(w, fort, i, 20)
      else if (victim) victim.hero.hp -= 20
      else if (structure) structure.hp = Math.max(0, structure.hp - 25)
      if (!fort || fort.hp) notify(w, u || fort || victim || structure ? 'Strike landed' : 'Attack', 'clash')
      break
    }
    case 'interact': {
      const fire = w.events.find((e) => e.kind === 'Wildfire' && distance(e, h) < 5)
      const bridge = w.buildings.find((b) => b.kind === 'Bridge' && b.hp < 100 && distance(b, h) < 5)
      const victim = w.v.findIndex((a, j) => hostile(w, i, j) && distance(a, h) < 5)
      if (fire && h.carry === 'Water') {
        w.events = w.events.filter((e) => e !== fire)
        h.carry = ''
        notify(w, 'Fire extinguished', 'build')
      } else if (bridge) {
        bridge.hp = 100
        notify(w, 'Bridge repaired', 'build')
      } else if (h.carry.startsWith('Gold') && distance(v, h) < 5) {
        v.gold += Number(h.carry.split(' ')[1])
        h.carry = ''
        notify(w, 'Chest delivered', 'gold')
      } else if (victim >= 0 && !h.carry) {
        const t = w.v[victim],
          loot = Math.min(t.gold, 120)
        t.gold -= loot
        h.carry = 'Gold ' + (loot + (victim === threat(w) ? 150 : 0))
        notify(w, 'Return the chest to your keep', 'gold')
      } else if (h.carry === 'Water') {
        h.carry = ''
        notify(w, 'Bucket set down', '')
      } else if (
        !h.carry &&
        (terrain(w.seed, h.x, h.z) < 1 ||
          w.buildings.some((b) => b.kind === 'Well' && b.hp && distance(b, h) < 4))
      ) {
        h.carry = 'Water'
        notify(w, 'Bucket filled', '')
      } else notify(w, 'Move closer to a well, river, fire, bridge or keep', '')
    }
  }
}
export function tick(w: World) {
  w.time++
  w.events = w.events.filter((e) => e.end > w.time)
  if (w.time % 155 === 0)
    trigger(
      w,
      Math.floor(w.time / 155) % w.v.length,
      (['Earthquake', 'Raid', 'Wildfire', 'Flood'] as const)[Math.floor(w.time / 155) % 4],
    )
  for (const e of [...w.events])
    if (e.kind === 'Wildfire') {
      for (const b of w.buildings) if (distance(e, b) < 2) b.hp = Math.max(0, b.hp - 3)
      if (w.time % 9 === 0 && w.events.length < 25) {
        const n = w.buildings.find(
          (b) =>
            b.hp &&
            distance(e, b) < 7 &&
            !['Road', 'Bridge'].includes(b.kind) &&
            !w.events.some((t) => distance(t, b) < 1),
        )
        if (n) w.events.push({ ...e, x: n.x, z: n.z })
      }
    }
  for (const b of w.buildings)
    if (b.hp && ['House', 'Workshop', 'Market'].includes(b.kind)) {
      const [road, water, trade, guards] = requirements(w, b),
        tier = road && water ? (trade && guards ? 3 : 2) : 1
      if (tier > b.tier) {
        b.tier++
        notify(w, b.kind + ' upgraded to ' + (b.tier === 2 ? 'Stone' : 'Grand Guild'), 'gold')
      }
    }
  w.v.forEach((v, i) => {
    if (w.time % 6 === 0) {
      const gain = income(w, i)
      v.gold += gain.gold
      v.wood += gain.wood
    }
    if (v.hero.hp <= 0) {
      Object.assign(v.hero, { x: v.x, z: v.z + 4, hp: 100, carry: '' })
      notify(w, v.name + ' hero returns to the keep')
    }
    if (distance(v.hero, v) < 6) v.hero.hp = Math.min(100, v.hero.hp + 4)
  })
  for (const u of w.units) {
    if (u.hp <= 0) continue
    const foe = w.units.find((t) => t.hp > 0 && hostile(w, u.owner, t.owner) && distance(u, t) < 6)
    const siege =
      u.owner >= 0 && Object.values(w.forts).some((t) => t.status === 'Active' && distance(t, u) < 5.5)
    const aim = foe || (siege ? u : u.target),
      d = distance(u, aim),
      step = Math.min(d, 2.6)
    if (foe && d < 2.5) {
      foe.hp -= 12
      continue
    }
    if (d > 1) {
      u.x += ((aim.x - u.x) * step) / d
      u.z += ((aim.z - u.z) * step) / d
    }
    if (u.owner >= 0) {
      const f = Object.values(w.forts).find((f) => f.status === 'Active' && distance(u, f) < 6)
      if (f) {
        damageFort(w, f, u.owner, 12)
        u.hp -= 6
      }
    }
    const victim = w.v.find((v, j) => hostile(w, u.owner, j) && distance(v.hero, u) < 2.5)
    if (victim) victim.hero.hp -= 8
    const target = w.buildings.find(
      (b) => b.hp > 0 && b.kind !== 'Road' && hostile(w, u.owner, b.owner) && distance(b, u) < 3,
    )
    if (target) {
      target.hp = Math.max(0, target.hp - 10)
      if (target.kind === 'Keep') {
        const v = w.v[target.owner],
          n = Math.min(12, v.gold)
        v.gold -= n
        if (u.owner >= 0) w.v[u.owner].gold += n
      }
    }
    if (
      w.buildings.some(
        (b) => b.hp && b.kind === 'Watchtower' && hostile(w, u.owner, b.owner) && distance(b, u) < 12,
      )
    )
      u.hp -= 24
  }
  w.units = w.units.filter(
    (u) => u.hp > 0 && (u.owner !== -1 || w.events.some((e) => e.kind === 'Raid' && e.owner === u.enemy)),
  )
  for (const f of Object.values(w.forts))
    if (f.status === 'Active') for (const v of w.v) if (distance(v.hero, f) < 10) v.hero.hp -= 5
}
