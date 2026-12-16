import {
  type Point,
  type World,
  type Fort,
  key,
  lot,
  decode,
  distance,
  rng,
  level,
  notify,
  stats,
  SIZE,
  frontier,
} from './world.ts'
import { enemies } from './economy.ts'

export const radiusOfProtection = 440
export const isRemote = (p: Point) => Math.max(Math.abs(p.x), Math.abs(p.z - 66)) >= 700
export const onTradeRoad = (p: Point) => Math.max(Math.abs(p.x), Math.abs(p.z - 66)) <= 198
export const buffer = (w: World, p: Point) => (w.wide && isRemote(p) ? 200 : 90)
export function inReach(w: World, p: Point, f: Fort) {
  return !w.wide || distance(p, f) <= radiusOfProtection
}
export const ranks = ['Hamlet', 'Village', 'Town', 'City', 'Kingdom', 'Empire']
const population = [30, 80, 200, 500, 1500, 5000, 9600],
  soldiers = [5, 12, 30, 75, 200, 600, 1250]
const extent = [1, 2, 5, 12, 30, 80, 104]
const pigments = ['#968057', '#719658', '#52887d', '#b1584e', '#7158a0', '#b98233']
export type Crown = {
  rank: number
  years: number
  color: string
  plots: string[]
  posts: string[]
  port?: string
  army: number
  losses: number
  links: Record<string, string>
  capacity: number
}
export function title(n: number) {
  return ranks.filter((_, i) => n >= population[i]).at(-1) ?? 'Settlement'
}
const neighbors = (p: Point) =>
  [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ].map(([x, z]) => ({ x: p.x + x * SIZE, z: p.z + z * SIZE }))
export function sovereign(w: World, p: Point) {
  const id = w.domains?.[lot(p)]
  return id ? w.forts[id] : undefined
}
export function claim(w: World, f: Fort, id: string) {
  const c = f.crown!
  if (!w.domains || w.domains[id] || w.land[id] !== undefined) return
  w.domains[id] = f.id
  c.plots.push(id)
  const p = decode(id)
  if (!p.x && !c.port) c.port = id
  if (c.plots.length >= 5 && p.x && distance(f, p) >= 63 && c.posts.every((k) => distance(p, decode(k)) > 58))
    c.posts.push(id)
}
function strip(w: World, f: Fort, id: string) {
  delete w.domains![id]
  const c = f.crown!
  c.plots = c.plots.filter((k) => k !== id)
  c.posts = c.posts.filter((k) => k !== id)
  if (c.port === id) c.port = undefined
}
export function release(w: World, f: Fort) {
  if (!f.crown) return
  for (const id of [...f.crown.plots]) strip(w, f, id)
  for (const id of Object.keys(f.crown.links)) if (w.forts[id]?.crown) delete w.forts[id].crown!.links[f.id]
  f.crown.links = {}
  for (const v of w.v) {
    if (v.patron === f.id) delete v.patron
    if (v.offer === f.id) delete v.offer
  }
}
function eligible(w: World, p: Point) {
  return (
    !w.domains![key(p)] &&
    w.land[key(p)] === undefined &&
    (p.x === 0 || level(w, p) > 0.8) &&
    !w.v.some((v) => distance(v, p) < 75) &&
    !w.buildings.some((b) => b.public && lot(b) === key(p))
  )
}
function connect(a: Fort, b: Fort, tie: string) {
  a.crown!.links[b.id] = tie
  b.crown!.links[a.id] = tie
}
// A survey beyond the original valley establishes only the newly visited site.
// Keep free lots near a founding seat available for the player's first expansions.
export function discovered(w: World, f: Fort) {
  if (!w.domains || !w.chronicle) {
    w.forts[f.id] = f
    return
  }
  if (!eligible(w, f) || w.v.some((v) => distance(v, f) < buffer(w, v))) return
  seat(w, f, Math.floor(rng(w.seed + 'frontier', f.x, f.z)() * 3))
}
function seat(w: World, f: Fort, rank: number, count?: number) {
  const r = rng(w.seed + 'dynasty', f.x, f.z)
  const between = (a: number[], n = rank) => a[n] + Math.floor(r() * (a[n + 1] - a[n]))
  const pop = between(population),
    army = between(soldiers),
    territory = count ?? between(extent)
  f.court.pop = pop
  f.court.grain = 50 + Math.floor(50 * r())
  f.court.wealth = 100 + pop * 2
  f.crown = {
    rank,
    years: Math.floor(9 + r() * 80 + rank * rank * 12),
    color: pigments[rank],
    army,
    losses: 0,
    plots: [],
    posts: [],
    links: {},
    capacity: Math.ceil(pop * 1.65),
  }
  f.court.capacity = f.crown.capacity
  f.name = f.name.split(' ')[0] + ' ' + ranks[rank]
  f.max = f.hp = 100 + army * 12 + rank * 50
  w.forts[f.id] = f
  claim(w, f, key(f))
  const pending = [{ x: f.x, z: f.z }],
    seen = new Set([key(f)])
  for (let i = 0; i < pending.length && f.crown.plots.length < territory; i++) {
    for (const p of neighbors(pending[i])) {
      if (seen.has(key(p))) continue
      seen.add(key(p))
      if (eligible(w, p)) pending.push(p)
    }
    pending.splice(
      i + 1,
      pending.length,
      ...pending.slice(i + 1).sort((a, b) => distance(a, f) - distance(b, f)),
    )
    if (pending[i + 1]) claim(w, f, key(pending[i + 1]))
  }
}
export const capitals = [
  [-11, 3, 5, 'Veyr'],
  [11, 0, 5, 'Solenne'],
  [-2, -9, 4, 'Alderreach'],
  [2, 12, 4, 'Dawnmere'],
  [5, -6, 3, 'Harrow'],
  [-5, 9, 3, 'Cairn'],
] as const

// Establish the great powers first. Smaller seats fill gaps around them and leave the founding valley open.
export function found(w: World) {
  const initial = Object.values(w.forts)
  w.domains = {}
  w.chronicle = []
  w.forts = {}
  const majors: Fort[] = []
  for (const [n, [x, z, rank, name]] of capitals.entries()) {
    const f = frontier('age:' + w.seed, x, z)!
    seat(w, f, rank)
    f.name = name + ' ' + ranks[rank]
    f.crown!.color = ['#9e3c4a', '#3a708b', '#8262a7', '#429076', '#b2843d', '#6977b3'][n]
    majors.push(f)
  }
  const others = initial.sort(
    (a, b) => Math.abs(a.x) + Math.abs(a.z - 66) - Math.abs(b.x) - Math.abs(b.z - 66),
  )
  let n = 0
  for (const f of others) {
    if (!eligible(w, f) || w.v.some((v) => distance(v, f) < buffer(w, v))) continue
    const rank = [0, 1, 0, 2, 1, 2, 0, 3][n++ % 8]
    seat(w, f, rank)
  }
  const [west, east, north, south, port, ridge] = majors
  connect(west, east, 'Rivalry')
  connect(west, north, 'Alliance')
  connect(east, south, 'Alliance')
  connect(north, port, 'War')
  connect(south, ridge, 'War')
  connect(port, east, 'Trade')
  connect(west, ridge, 'Trade')
  const courts = Object.values(w.forts)
  for (const f of courts.slice(6)) {
    const nearest = courts.filter((t) => t !== f).sort((a, b) => distance(a, f) - distance(b, f))
    const b = nearest.find((t) => !f.crown!.links[t.id])
    if (b)
      connect(
        f,
        b,
        ['Trade', 'Rivalry', 'Alliance', 'War'][Math.floor(rng(w.seed + 'pacts', f.x, f.z)() * 4)],
      )
  }
  w.chronicle.push(
    'The imperial succession divided Veyr and Solenne 86 years ago.',
    'Alderreach and Harrow dispute the northern passes.',
    'Dawnmere broke the peace with Cairn last winter.',
  )
}
export function borders(w: World, f: Fort) {
  const fringe = new Set<string>()
  for (const k of f.crown!.plots)
    for (const p of neighbors(decode(k)))
      if (!w.domains![key(p)] && w.land[key(p)] === undefined) fringe.add(key(p))
  return [...fringe]
}
function record(w: World, msg: string) {
  w.chronicle = [msg, ...(w.chronicle ?? [])].slice(0, 10)
}
function campaign(w: World, f: Fort, enemy: Fort) {
  const a = f.crown!,
    b = enemy.crown!
  const roll = rng(w.seed + f.id + enemy.id, w.time, 0)
  const support = (c: Crown) =>
    Object.keys(c.links).reduce(
      (n, k) => n + (c.links[k] === 'Alliance' ? w.forts[k].crown!.army * 0.1 : 0),
      0,
    )
  if ((a.army + support(a)) * (0.65 + roll()) < b.army + support(b)) return
  const nearest = b.plots
    .filter((id) => id !== key(enemy))
    .sort((p, q) => distance(f, decode(p)) - distance(f, decode(q)))[0]
  if (nearest) {
    strip(w, enemy, nearest)
    claim(w, f, nearest)
    b.army = Math.max(3, Math.round(b.army * 0.94))
    record(w, f.name + ' took ' + nearest + ' from ' + enemy.name + '.')
  } else {
    const id = key(enemy)
    release(w, enemy)
    claim(w, f, id)
    if (!a.posts.includes(id)) a.posts.push(id)
    enemy.hp = 0
    enemy.status = 'Ruins'
    f.court.wealth += enemy.court.wealth
    record(w, f.name + ' conquered ' + enemy.name + '.')
    return true
  }
}
export function politics(w: World, onFall: (f: Fort, alive: boolean) => void) {
  if (!w.domains || w.time % 60) return
  for (const v of w.v) {
    const f = v.patron ? w.forts[v.patron] : null
    if (!f) continue
    if (f.status !== 'Active' || enemies(f, w.v.indexOf(v)) || v.gold < 20) {
      delete v.patron
      notify(w, 'Protection ended · ' + f.name)
    } else {
      v.gold -= 20
      f.court.wealth += 20
    }
  }
  const courts = Object.values(w.forts).filter((f) => f.status === 'Active' && f.crown)
  const r = rng(w.seed + 'crowns', w.time, 0)
  for (const f of courts) {
    const c = f.crown!
    if (f.status !== 'Active' || f.mustered) continue
    if (c.losses > 0) c.losses = Math.max(0, c.losses - Math.max(1, Math.floor(c.army / 100)))
    const trade = Object.values(c.links).filter((t) => t === 'Trade').length + (c.port ? 2 : 0)
    f.court.wealth += trade * 10
    f.court.grain = Math.min(100, (f.court.grain ?? 0) + trade)
    if (
      w.time % 300 === 0 &&
      r() < 0.36 &&
      f.court.wealth >= 160 &&
      c.plots.length < extent[c.rank + 1] + 6
    ) {
      const possible = borders(w, f).filter(
        (k) => eligible(w, decode(k)) && Math.abs(decode(k).x) < 510 && Math.abs(decode(k).z - 66) < 480,
      )
      if (possible.length) {
        const target = possible[Math.floor(r() * possible.length)]
        claim(w, f, target)
        f.court.wealth -= 160
        c.capacity += 44
        f.court.capacity = c.capacity
        record(w, f.name + ' purchased land at ' + target + '.')
      }
    }
    if (w.time % 600 === 0) {
      for (const [id, tie] of Object.entries(c.links)) {
        const foe = w.forts[id]
        if (!foe || foe.status !== 'Active' || foe.mustered) continue
        if (tie === 'Rivalry' && r() < 0.09) {
          connect(f, foe, 'War')
          record(w, f.name + ' declared war on ' + foe.name + '.')
        } else if (tie === 'War' && r() < 0.4 && campaign(w, f, foe)) onFall(foe, r() < 0.65)
      }
    }
    if (c.rank < 5 && f.court.pop >= population[c.rank + 1] && c.plots.length >= extent[c.rank + 1]) {
      c.rank++
      c.capacity = Math.max(c.capacity, Math.ceil(f.court.pop * 1.65))
      f.court.capacity = c.capacity
      f.name = f.name.split(' ')[0] + ' ' + ranks[c.rank]
      record(w, f.name + ' was proclaimed at ' + key(f) + '.')
    }
    if (c.army < Math.floor(f.court.pop * 0.13) && f.court.wealth > 40) {
      c.army++
      f.court.wealth -= 15
    }
  }
  for (const [i, v] of w.v.entries()) {
    if (w.time === 120 && !v.patron) {
      const patron = courts
        .filter((f) => f.status === 'Active' && f.crown!.rank >= 4 && !enemies(f, i) && inReach(w, v, f))
        .sort((a, b) => distance(v, a) - distance(v, b))[0]
      if (patron) {
        v.offer = patron.id
        patron.court.ties[i] ??= 'Neutral'
        notify(w, patron.name + ' offers protection · Frontier')
      }
    }
  }
}
export function pledge(w: World, i: number, f: Fort, accept: boolean) {
  const v = w.v[i]
  if (!accept) {
    if (v.patron === f.id) {
      delete v.patron
      f.court.trust[i] = (f.court.trust[i] ?? 0) - 10
    }
    if (v.offer === f.id) delete v.offer
    return notify(w, 'Your court remains independent.')
  }
  if (!inReach(w, v, f)) return notify(w, 'Too far from the capital for protection')
  if (v.patron || !f.crown || f.crown.rank < 4 || f.status !== 'Active' || enemies(f, i) || v.gold < 20)
    return
  v.patron = f.id
  delete v.offer
  f.court.ties[i] ??= 'Neutral'
  v.gold -= 20
  f.court.wealth += 20
  notify(w, 'Under the protection of ' + f.name)
}
export function administration(w: World, i: number) {
  const { pop, plots } = stats(w, i),
    v = w.v[i]
  const halls = w.buildings.filter((b) => b.owner === i && b.hp && b.kind === 'Hall').length
  const limit = 3 + halls * 10
  const need = 30 + (plots - 1) * 45
  const timber = 25 + plots * 5,
    stone = 2 * plots
  const reason =
    pop < need
      ? 'Reach ' + need + ' residents'
      : plots >= limit
        ? 'Build a hall for more plots'
        : v.stock.hungry
          ? 'Restore food supplies'
          : v.wood < timber || v.stock.stone < stone
            ? 'More timber or stone needed'
            : ''
  return { limit, need, timber, stone, reason, halls }
}
export function settlers(w: World, i: number) {
  const v = w.v[i],
    { pop, beds, jobs } = stats(w, i)
  const count = pop < 80 ? 1 : pop < 500 ? 2 : pop < 1500 ? 3 : pop < 3000 ? 5 : 6
  if (!v.residents || w.time % 30 || v.stock.hungry || v.stock.morale < 35 || pop >= beds) return
  if ((jobs < pop / 2 || v.tax === 12) && w.time % 60) return
  v.residents += Math.min(count, beds - pop)
}
