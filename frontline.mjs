import assert from 'node:assert/strict'
import { realm, act, step, tick, migrate, distance, key, heroMotion, cottages } from './src/world.ts'
import { joinWalls, caravanPeriod } from './src/economy.ts'
import { isRemote } from './src/realms.ts'
import { siteReason, suggestion } from './src/origins.ts'

function arena(open = true, role = 'Guard', count = 1) {
  const w = realm('Riverfall', ['West', 'East'])
  const v = w.v[1]
  const x = v.x
  const z = v.z
  w.citizens = []
  w.units = []
  w.buildings = w.buildings.filter((b) => b.kind === 'Keep')
  w.v[1].hero.z += 50
  act(w, 0, { type: 'relation', value: 'Hostile', j: 1 })
  const add = (x, z, kind, turn) =>
    w.buildings.push({ x, z, kind, turn, tier: 1, owner: 1, hp: 100, open: kind === 'Gate' && open })
  for (let d = -12; d <= 12; d += 3) {
    for (const s of [-12, 12]) {
      add(x + d, z + s, d === 0 && s === 12 ? 'Gate' : 'Wall', false)
      if (Math.abs(d) < 12) add(x + s, z + d, 'Wall', true)
    }
  }
  joinWalls(w)
  for (let n = 0; n < count; n++)
    w.units.push({
      x: x - 22 - n,
      z,
      id: ++w.uid,
      owner: 0,
      hp: 100,
      role,
      order: 'March',
      enemy: 1,
      target: { x, z },
    })
  return {
    w,
    gate: w.buildings.find((b) => b.kind === 'Gate'),
    walls: w.buildings.filter((b) => b.kind === 'Wall'),
  }
}
for (const open of [true, false]) {
  const { w, gate, walls } = arena(open, 'Guard', 6)
  let arrived = false,
    through = false
  for (let k = 0; k < 60 * 5; k++) {
    step(w)
    if (w.units.some((u) => distance(u, gate) < 1.4)) through = true
    if (w.units.some((u) => distance(u, w.v[1]) < 6)) {
      arrived = true
      break
    }
  }
  console.log(
    'Gate',
    open,
    'entered',
    arrived,
    'at',
    w.time,
    'gate',
    gate.hp,
    'position',
    w.units[0]?.x,
    w.units[0]?.z,
  )
  assert(arrived && through)
  assert(walls.every((t) => t.hp === 100))
  assert(open ? gate.hp === 100 : w.time >= 32)
}
for (const role of ['Archer', 'Pikeman', 'Cannon', 'Catapult']) {
  const { w, walls, gate } = arena(false, role)
  gate.kind = 'Wall'
  for (let k = 0; k < 27; k++) tick(w)
  console.log(role, Math.min(...walls.map((t) => t.hp)), w.units[0]?.state)
  assert.equal(
    walls.some((t) => !t.hp),
    role === 'Cannon' || role === 'Catapult',
  )
  if (role === 'Archer' || role === 'Pikeman') assert(walls.every((t) => t.hp === 100))
}
{
  const { w, gate, walls } = arena(true, 'Guard')
  w.units[0].owner = -1
  w.units[0].role = 'Raider'
  w.events.push({ kind: 'Raid', owner: 1, x: 66, z: 0, end: 45 })
  let reached = false
  for (let n = 0; n < 100; n++) {
    step(w)
    if (distance(w.units[0], gate) < 1.2) reached = true
  }
  assert(reached && walls.every((b) => b.hp === 100))
}
{
  const play = realm('Riverfall', ['West'])
  act(play, 0, { type: 'event', value: 'Earthquake' })
  assert(play.rocks.length)
  const w = migrate(JSON.parse(JSON.stringify(play)))
  const stone = w.v[0].stock.stone
  act(w, 0, { type: 'clearDebris' })
  assert(!w.rocks.length && w.v[0].stock.stone > stone)
  for (let t = 0; t < 61; t++) tick(play)
  assert(!play.rocks.length)
  play.rocks.push({ x: 0, z: 0 })
  assert(!migrate(play).rocks.length)
}
{
  const w = realm('Riverfall', ['West'])
  const h = w.v[0].hero
  Object.assign(w.citizens[0], { x: h.x, z: h.z + 1 })
  assert(heroMotion(w, 0, { x: h.x, z: h.z + 4 }).z < h.z + 1)
  const actors = [...w.units, ...w.citizens]
  for (const t of actors) Object.assign(t, { x: -76, z: 12, wait: 60 })
  for (let n = 0; n < 6; n++) step(w)
  let min = Infinity
  for (let k = 0; k < 180; k++) {
    step(w)
    for (const a of actors) for (const b of actors) if (a !== b) min = Math.min(min, distance(a, b))
  }
  console.log('Tightest spacing', min)
  assert(min > 0.67)
}
{
  const w = realm('Riverfall', ['West'])
  const p = suggestion(w, 0, 2)
  assert(isRemote(p) && !siteReason(w, 0, p))
  const remote = realm(w.seed, ['West'], [p])
  const crowns = Object.values(remote.forts).filter((t) => t.crown.rank >= 4)
  assert(crowns.length === 4 && crowns.every((t) => siteReason(remote, 0, t)))
  assert(!remote.buildings.some((t) => t.public))
  assert(Object.values(remote.forts).every((f) => distance(p, f) >= 200))
  assert(crowns.every((f) => caravanPeriod(remote, p, f) >= 60))
  for (let j = 0; j < 120; j++) tick(remote)
  assert(!remote.v[0].offer)
  assert.equal(remote.land[key(p)], 0)
}
{
  // Passing a neutral town must not funnel a whole army into its keep.
  const w = realm('Riverfall', ['West'])
  w.units = []
  const f = Object.values(w.forts).find((t) => t.x === 165 && t.z === 0)
  for (let k = 0; k < 40; k++) {
    const role = k % 3 ? 'Pikeman' : 'Cannon'
    w.units.push({
      x: 105 - (k % 10) * 2,
      z: Math.floor(k / 10) * 2,
      id: ++w.uid,
      role,
      hp: 100,
      order: 'March',
      owner: 0,
      enemy: -1,
      target: { x: 240, z: 0 },
    })
  }
  for (let n = 0; n < 80; n++) tick(w)
  const through = w.units.filter((t) => t.x > 185).length
  console.log('Column past Briarwick', through)
  assert(through >= 34 && !f.breaches)
}
{
  const w = realm('Riverfall', ['West'])
  const f = Object.values(w.forts).find((t) => t.name === 'Solenne Empire')
  f.court.ties[0] = 'Hostile'
  const b = cottages(f).find((t) => t.kind === 'Wall' && t.x === f.x - 42 && Math.abs(f.z - t.z) < 10)
  w.units = [
    {
      x: b.x - 7,
      z: b.z,
      id: ++w.uid,
      role: 'Cannon',
      hp: 100,
      order: 'March',
      owner: 0,
      enemy: -1,
      target: { x: b.x + 4, z: b.z },
    },
  ]
  for (let n = 0; n < 27; n++) tick(w)
  assert.equal(f.breaches?.[key(b)], 0)
  const saved = migrate(JSON.parse(JSON.stringify(w)))
  assert.equal(cottages(saved.forts[f.id]).find((t) => key(t) === key(b))?.hp, 0)
}
{
  const { w, gate, walls } = arena(false, 'Cannon', 8)
  gate.kind = 'Wall'
  for (let n = 0; n < 5; n++) tick(w)
  assert(walls.every((t) => t.hp > 0))
}
console.log('PASS gate routing, walls, debris, crowded streets, distant starts and army movement')
