import { realm, names, act, stats, step, distance, key, preview, lot } from './src/world.ts'
import { goods, output } from './src/economy.ts'
import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const w = realm('Riverfall', names)
const time = Number(process.env.SECONDS_TO_TEST || 3600)
const records = [],
  timings = [],
  attacks = new Set(),
  events = new Set()
let clashes = 0,
  failures = 0,
  hunger = 0,
  infiltrations = 0
function run(i, t) {
  const v = w.v[i],
    s = v.stock,
    d = i % 2 ? 1 : -1
  const call = (type, extra = {}) => act(w, i, { type, ...extra })
  const build = (value, x, z, ex = x, ez = z, j = 0) => {
    const start = { x: v.x + x, z: v.z + z },
      end = { x: v.x + ex, z: v.z + ez }
    const plan = preview(w, i, value, start, end, !!j)
    if (plan.reason) {
      console.log('Rejected', t, i, value, start, plan.reason)
      failures++
      return
    }
    call('build', { value, ...start, endX: end.x, endZ: end.z, j })
  }
  const partner = i ^ 1
  const nearest = Object.values(w.forts)
    .filter((f) => f.status === 'Active')
    .sort((a, b) => distance(v, a) - distance(v, b))
  if (t === 0) {
    call('relation', { j: partner, value: 'Allied' })
    build('Well', -3, 3)
    build('Watchtower', 3, -3)
    for (const [n, k] of ['Mine', 'Quarry', 'Smithy', 'Weaver', 'Mill', 'Farm'].entries())
      build(
        k,
        ...[
          [3, 3],
          [9, -3],
          [-3, -3],
          [9, 3],
          [-9, 3],
          [3, 6],
        ][n],
      )
    build('Gate', -12, 0, -12, 0, 1)
    build('Wall', -12, -3, -12, -12)
    build('Wall', -12, -12, -6, -12)
    build('Woodlot', 3, -6)
    build('Ditch', -6, -6)
    build('Shelter', -3, 6)
  }
  if (t === 5) {
    call('convoy', { j: partner, value: i % 2 ? 'arms' : 'cloth' })
    const f = nearest.find((f) => ['Hospitable', 'Mercantile'].includes(f.court.nature))
    call('envoy', { value: f.id, j: 1 })
  }
  if (t === 150) {
    const f = nearest.find((f) => f.court.routes[i])
    if (f) call('envoy', { value: f.id, j: -3 })
  }
  if (t === 2600) {
    build('Barracks', 9, 9)
    for (let tier = 1; tier < 3; tier++) call('barracks', { x: v.x + 9, z: v.z + 9 })
  }
  if (t === 2700) {
    for (const value of ['Cannon', 'Catapult', 'Pikeman', 'Archer'])
      for (let n = 0; n < 5; n++) call('recruit', { value })
  }
  if (t === 65) for (let j = 0; j < 7; j++) call('recruit', { value: j % 3 ? 'Guard' : 'Archer' })
  if (t === 90 || t === 2720) {
    const f = nearest.find((f) => !f.court.routes[i] && !attacks.has(f.id))
    if (f) {
      attacks.add(f.id)
      call('march', { x: f.x, z: f.z })
    }
  }
  for (const f of Object.values(w.forts))
    if (f.status === 'Defeated' && f.owner === i) call('fate', { value: f.id, j: 1 })
  if (t === 205 || t === 2870) call('patrol')
  if (t % 240 === 40 && t >= 280 && t <= 2440) {
    const n = Math.floor(t / 240),
      dx = d * (1 + ((n - 1) % 3)) * 33,
      dz = Math.floor((n - 1) / 3) * (i < 2 ? -33 : 33)
    if (Object.values(w.forts).some((f) => lot(f) === lot({ x: v.x + dx, z: v.z + dz }))) return
    call('buy', { x: v.x + dx, z: v.z + dz })
    if (w.land[lot({ x: v.x + dx, z: v.z + dz })] !== i) return
    build('Outpost', dx - 12, dz)
    build('Road', dx - 9, dz, dx + 12, dz)
    build('Farm', dx - 9, dz - 3)
    build('Farm', dx - 6, dz - 3)
    build('Farm', dx - 3, dz - 3)
    build('Mill', dx, dz - 3)
    build('Workshop', dx + 3, dz - 3)
    build('Market', dx + 6, dz - 3)
    build('Watchtower', dx, dz + 6)
    build('Well', dx, dz - 6)
    build('Well', dx + 9, dz + 6)
    build('House', dx - 9, dz + 3, dx + 12, dz + 3)
    build('Ditch', dx - 6, dz - 6)
    build('Shelter', dx + 3, dz + 6)
  }
  if (t === 460 || t === 525) {
    const gate = w.buildings.find((b) => b.owner === i && b.kind === 'Gate')
    call('gate', { x: gate.x, z: gate.z })
  }
  if (t % 45 === 0)
    for (const b of w.buildings) if (b.owner === i && b.hp < 100) call('repair', { x: b.x, z: b.z })
  if (s.hungry) {
    hunger++
    if (t % 12 === 0) call('relief')
  }
  assert(
    [v.wood, v.gold, ...goods.map((g) => (g === 'timber' ? v.wood : s[g]))].every(
      (n) => n >= 0 && Number.isFinite(n),
    ),
  )
}
for (let t = 0; t < time; t++) {
  for (let i = 0; i < 4; i++) run(i, t)
  for (let j = 0; j < 5; j++) {
    const start = performance.now()
    step(w)
    timings.push(performance.now() - start)
  }
  if (w.units.some((u) => u.state === 'Fight' || u.state === 'Siege')) clashes++
  // Well and shelter coverage can prevent a scheduled event from leaving a hazard.
  for (const v of w.v) {
    const alarm = v.stock.alarm.toLowerCase()
    for (const kind of ['Wildfire', 'Storm', 'Earthquake', 'Flood'])
      if (alarm.includes(kind.toLowerCase())) events.add(kind)
  }
  for (const e of w.events) events.add(e.kind)
  if (w.time % 300 === 0 || w.time === time) {
    timings.sort((a, b) => a - b)
    const row = {
      seconds: w.time,
      buildings: w.buildings.length,
      residents: w.v.map((_, i) => stats(w, i).pop),
      actors: w.citizens.length + w.units.length,
      annexed: Object.values(w.forts).filter((f) => f.status === 'Annexed').length,
      ships: w.v.map((v) => v.stock.shipments),
      foodPerTick: w.v.map((_, i) => output(w, i).food),
      alliances: Object.values(w.forts).reduce(
        (n, f) => n + f.court.ties.filter((x) => x === 'Allied').length,
        0,
      ),
      clashes,
      hunger,
      failures,
      events: [...events],
      infiltrations: w.v.reduce((n, v) => n + v.stock.visitors, 0),
      meanMs: +(timings.reduce((a, b) => a + b) / timings.length).toFixed(3),
      p95Ms: +timings[Math.floor(timings.length * 0.95)].toFixed(3),
      maxMs: +timings.at(-1).toFixed(3),
      bytes: JSON.stringify(w).length,
    }
    records.push(row)
    console.log(JSON.stringify(row))
    timings.length = 0
    writeFileSync('campaign-results.json', JSON.stringify(records, null, 2))
  }
}
writeFileSync(
  'campaign-save.json',
  JSON.stringify({
    version: 1,
    world: w,
    sha256: createHash('sha256').update(JSON.stringify(w)).digest('hex'),
  }),
)
if (time >= 3600) {
  const last = records.at(-1)
  assert.equal(last.failures, 0)
  assert(last.residents.every((n) => n >= 400))
  assert(last.ships.every((n) => n >= 50))
  assert(last.annexed >= 4 && clashes > 0 && last.alliances >= 2)
  assert(last.events.length >= 4 && last.infiltrations > 0)
  assert.equal(new Set(w.buildings.map(key)).size, w.buildings.length)
  console.log('PASS four-seat extended campaign')
}
