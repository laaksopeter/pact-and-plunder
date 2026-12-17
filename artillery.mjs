// Node 24. Exercise the actual recruit, march, collision and siege code without WebGL.
import assert from 'node:assert/strict'
import { GameClock, simulate } from './src/gameClock.ts'
import { Ground } from './src/ground.ts'
import { realm, act, step, level, snap, key, distance, migrate } from './src/world.ts'

for (const speed of [1, 3, 10]) {
  const clock = new GameClock()
  let frame = 0
  for (let ms = 0; ms <= 10000; ms += 16) {
    const n = clock.due(ms, frame, speed)
    assert(n >= 0 && n <= 4)
    frame += n
  }
  assert(Math.abs(frame - speed * 50) <= 2)
  assert(clock.due(999999, frame, speed) <= 4)
  assert.equal(clock.due(1000000, frame, 0), 0)
  assert.equal(clock.due(1000100, frame, 10), 0)
  assert.equal(clock.due(1000140, frame, 10), 2)
  assert.equal(clock.due(1000150, frame, 1), 0)
}

const channel = { x: 0, z: 0, hp: 100, kind: 'Moat' }
const grid = new Ground([channel], () => 1)
const pass = () => grid.crossing({ x: -3, z: 0 }, { x: 3, z: 0 })
assert(!pass())
channel.kind = 'Canal'
assert(!pass())
channel.kind = 'Drawbridge'
assert(!pass())
channel.open = true
assert(pass())
channel.planned = true
assert(!pass())
channel.planned = false
channel.hp = 0
assert(!pass())

function river(role, z = 18, count = 1) {
  const w = realm('Riverfall', ['West', 'East'])
  w.citizens = []
  w.units = Array.from({ length: count }, (_, i) => ({
    x: -18 - (i % 5) * 2,
    z: z + Math.floor(i / 5) * 2,
    order: 'March',
    role,
    hp: 100,
    owner: role === 'Raider' ? -1 : 0,
    id: ++w.uid,
    enemy: 1,
    target: { x: 21, z },
  }))
  if (role === 'Raider') w.events.push({ kind: 'Raid', owner: 1, x: 21, z, end: 240 })
  return w
}
function dry(w, u) {
  if (level(w, u) < 0)
    assert(
      w.buildings.some(
        (b) => b.kind === 'Bridge' && b.hp && !b.planned && b.x === snap(u.x) && b.z === snap(u.z),
      ),
    )
}
for (const [role, z, count] of [
  ['Cannon', 18, 25],
  ['Guard', 96, 1],
  ['Raider', 16, 1],
]) {
  const w = river(role, z, count)
  let deck = false
  for (let i = 0; i < 420; i++) {
    step(w)
    for (const u of w.units) {
      dry(w, u)
      if (Math.abs(u.x) < 1.5 && Math.abs(u.z) < 1.5) deck = true
    }
    if (w.units.every((u) => u.x > 6)) break
  }
  assert(deck && w.units.length === count && w.units.every((u) => u.x > 6))
}
for (const gap of ['absent', 'broken']) {
  const w = river('Guard')
  const middle = w.buildings.find((b) => b.kind === 'Bridge' && b.x === 0)
  if (gap === 'absent') w.buildings = w.buildings.filter((b) => b.kind !== 'Bridge')
  if (gap === 'broken') middle.hp = 0
  act(w, 0, { type: 'march', x: 0, z: 18 })
  assert.match(w.news, /dry land/)
  for (let i = 0; i < 90; i++) {
    step(w)
    dry(w, w.units[0])
    assert(w.units[0].x < -1.5)
  }
  assert.equal(w.units[0].state, 'Needs bridge')
}
{
  const w = river('Cannon', 0)
  const u = w.units[0],
    mid = w.buildings.find((b) => b.kind === 'Bridge' && b.x === 0)
  for (let n = 0; n < 50 && u.x < -1; n++) step(w)
  assert(Math.abs(u.x) < 1)
  mid.hp = 0
  step(w)
  assert(u.x < -4)
  mid.hp = 100
  for (let n = 0; n < 130; n++) step(w)
  assert(u.x > 6)
}
{
  // Open sea, including a pre-update save with a unit already in the water.
  const w = river('Guard')
  w.buildings = []
  const u = w.units[0]
  Object.assign(u, { x: -651, z: -750, target: { x: -600, z: -750 } })
  assert(level(w, u) < 0 && level(w, u.target) > 0)
  const old = migrate(structuredClone(w))
  for (let n = 0; n < 130; n++) {
    step(old)
    dry(old, old.units[0])
  }
}
console.log('PASS clock, water, bridges, interrupted crossings, legacy saves and raiders')

const w = realm('Riverfall', ['Riverford'])
const v = w.v[0],
  fort = Object.values(w.forts).find((f) => f.name === 'Solenne Empire')
w.units = []
Object.assign(v, { gold: 500000, wood: 50000, residents: 3000 })
v.stock.stone = v.stock.food = 10000
for (let i = 0; i < 28; i++)
  w.buildings.push({
    kind: 'Barracks',
    owner: 0,
    x: -105 - 3 * (i % 7),
    z: -18 + 3 * Math.floor(i / 7),
    tier: 3,
    hp: 100,
  })
for (let i = 0; i < 500; i++) act(w, 0, { type: 'recruit', value: 'Cannon' })
assert.equal(w.units.length, 500)
assert.equal(new Set(w.units.map(key)).size, 500)
for (const u of w.units) dry(w, u)
fort.court.ties[0] = 'Neutral'
act(w, 0, { type: 'march', x: fort.x, z: fort.z })
assert(w.units.every((u) => u.order === 'March'))
function benchmark(world, label, steps) {
  const times = []
  let shots = 0
  for (let i = 0; i < steps; i++) {
    const start = performance.now()
    step(world)
    times.push(performance.now() - start)
    shots = Math.max(shots, world.bolts.length)
  }
  const mean = times.reduce((a, b) => a + b) / steps
  console.log(label, {
    steps,
    meanMs: +mean.toFixed(2),
    p95Ms: +times.sort((a, b) => a - b)[Math.ceil(steps * 0.95) - 1].toFixed(2),
    shots,
  })
  return shots
}
const siege = structuredClone(w)
const nearest = () => Math.min(...w.units.map((t) => distance(t, fort)))
const before = nearest()
benchmark(w, '500 cannon march', 150)
assert(nearest() < before - 35)
siege.units.forEach((u, i) =>
  Object.assign(u, { x: fort.x + ((i % 25) - 12) * 1.8, z: fort.z + 44 + Math.floor(i / 25) * 1.8 }),
)
assert(benchmark(siege, '500 cannon siege', 100) > 200)
assert(Object.keys(siege.forts[fort.id].breaches).length)
const frame = siege.frame
simulate(siege, 4, true, 0)
assert.equal(siege.frame, frame + 1)

if (process.env.FULL_CROSSING) {
  const w = river('Cannon', 30, 500)
  act(w, 0, { type: 'march', x: 36, z: 48 })
  for (let j = 0; j < 2700; j++) {
    step(w)
    for (const u of w.units) dry(w, u)
    if (w.units.every((u) => u.x > 5)) break
  }
  const across = w.units.filter((u) => u.x > 5).length
  console.log('Full bridge crossing', across, 'in', w.frame, 'steps')
  assert.equal(across, 500)
}
