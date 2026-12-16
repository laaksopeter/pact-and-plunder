import assert from 'node:assert/strict'
import {
  act,
  realm,
  stats,
  tick,
  lot,
  preview,
  prices,
  key,
  cottages,
  defenders,
  explore,
  migrate,
} from './src/world.ts'
import { administration, politics, settlers, title } from './src/realms.ts'
import { army } from './src/expansion.ts'
import { known } from './src/frontier.ts'

const create = () => realm('Riverfall', ['Hawthorn'])
function check(w) {
  const claimed = new Set()
  for (const f of Object.values(w.forts)) {
    const c = f.crown
    assert(c)
    if (f.status === 'Active') assert(c.plots.includes(key(f)))
    for (const k of c.plots) {
      assert.equal(w.domains[k], f.id)
      assert.equal(w.land[k], undefined)
      assert(!claimed.has(k))
      claimed.add(k)
    }
    for (const id of c.posts) assert(c.plots.includes(id))
    for (const [id, tie] of Object.entries(c.links)) assert.equal(w.forts[id].crown.links[f.id], tie)
    for (const building of cottages(f)) assert.equal(w.domains[lot(building)], f.id)
  }
  assert.equal(claimed.size, Object.keys(w.domains).length)
}
for (const seed of ['Riverfall', 'Other', 'Pass', 'Delta']) {
  const w = realm(seed, ['A', 'B', 'C', 'D'])
  const initial = Object.values(w.forts)
  assert.equal(new Set(initial.map((f) => f.crown.rank)).size, 6)
  assert.equal(initial.filter((f) => f.crown.rank === 5).length, 2)
  for (const f of initial) {
    assert.equal(title(f.court.pop), f.name.split(' ').at(-1))
    assert.equal(known(w, 0, f), f.crown.rank >= 4)
    if (f.crown.rank === 5) {
      assert(f.crown.plots.length >= 80 && f.court.pop >= 5000 && defenders(f) >= 600)
      assert(f.crown.posts.length > 0 && cottages(f).some((b) => b.kind === 'Gate'))
    }
  }
  check(w)
  explore(w, { x: 594, z: 0 })
  check(w)
}
{
  const w = create(),
    v = w.v[0]
  assert.equal(stats(w, 0).pop, 8)
  assert.equal(stats(w, 0).plots, 1)
  assert.equal(w.units.length, 3)
  assert.equal(army(w, 0).cap, 4)
  act(w, 0, { type: 'build', value: 'House', x: -75, z: 3 })
  for (let n = 0; n < 29; n++) tick(w)
  assert.equal(stats(w, 0).pop, 8)
  assert.equal(stats(w, 0).beds, 12)
  tick(w)
  assert.equal(v.residents, 9)
  w.time = 60
  v.stock.hungry = true
  settlers(w, 0)
  assert.equal(v.residents, 9)
  v.stock.hungry = false
  const next = { type: 'buy', x: -99, z: 0 }
  const before = [v.gold, v.wood, v.stock.stone]
  act(w, 0, next)
  assert.deepEqual([v.gold, v.wood, v.stock.stone], before)
  assert.equal(stats(w, 0).plots, 1)
  v.residents = 30
  act(w, 0, next)
  assert.equal(stats(w, 0).plots, 2)
  assert.deepEqual([v.gold, v.wood, v.stock.stone], [before[0] - 125, before[1] - 30, before[2] - 2])
  assert.equal(administration(w, 0).need, 75)
  w.land['-99,33'] = 0
  v.residents = 120
  assert.match(administration(w, 0).reason, /hall/)
  act(w, 0, { type: 'build', value: 'Hall', x: -78, z: 12 })
  assert.equal(administration(w, 0).limit, 13)
  assert.equal(army(w, 0).cap, 8)
  const old = create()
  delete old.v[0].residents
  delete old.domains
  delete old.chronicle
  migrate(old)
  assert.equal(army(old, 0).cap, 8)
  assert.equal(stats(old, 0).pop, stats(old, 0).beds)
}
{
  const w = create(),
    v = w.v[0]
  for (let n = 0; n < 120; n++) tick(w)
  const patron = v.offer
  assert(patron)
  const gold = v.gold
  act(w, 0, { type: 'pledge', value: patron, j: 1 })
  assert.equal(v.patron, patron)
  assert.equal(v.gold, gold - 20)
  w.time = 2100
  const unprotected = structuredClone(w)
  delete unprotected.v[0].patron
  for (const t of [unprotected, w]) act(t, 0, { type: 'event', value: 'Raid' })
  assert.equal(unprotected.units.length - w.units.length, 4)
  v.gold = 19
  politics(w, () => {})
  assert(!v.patron)
}
{
  const w = create(),
    court = Object.values(w.forts).find((f) => f.crown.rank === 5)
  const initialPlots = Object.keys(w.domains).length
  let wars = 0
  for (let n = 60; n <= 7200; n += 60) {
    w.time = n
    politics(w, () => {})
    if (n % 600 === 0) check(w)
    if (w.chronicle.some((s) => /took |conquered /.test(s))) wars++
  }
  assert(wars > 0)
  assert(Object.keys(w.domains).length > initialPlots)
  assert(court.crown.plots.length >= 80)
  const remaining = court.crown.plots.slice()
  court.status = 'Defeated'
  court.owner = 0
  act(w, 0, { type: 'fate', value: court.id, j: 1 })
  for (const k of remaining) assert.equal(w.land[k], 0)
  check(w)
}
{
  const w = realm('Riverfall', ['Hawthorn'], [{ x: -33, z: 33 }]),
    v = w.v[0],
    p = { x: -99, z: 0 }
  const plan = preview(w, 0, 'Kingdom', p)
  assert.match(plan.reason, /3 × 3/)
  const lots = new Set(plan.cells.map(lot))
  assert.equal(lots.size, 9)
  for (const k of lots) {
    assert(!w.domains[k])
    w.land[k] = 0
  }
  const start = w.buildings.length
  const build = () => act(w, 0, { type: 'build', value: 'Kingdom', ...p, j: 1 })
  build()
  assert.equal(w.buildings.length, start)
  assert.equal(plan.gold, Math.ceil(plan.cells.reduce((n, t) => n + prices[t.kind], 0) * 1.3))
  v.gold = plan.gold
  v.wood = plan.wood
  build()
  assert.equal(w.buildings.length, start + 441)
  assert.equal(new Set(w.buildings.map(key)).size, w.buildings.length)
  assert.equal(v.gold + v.wood, 0)
  assert.equal(stats(w, 0).pop, 8)
  assert.equal(w.buildings.filter((b) => b.kind === 'Gate' && b.open).length, 4)
  assert(w.buildings.some((b) => b.royal && b.kind === 'Outpost'))
  build()
  assert.equal(w.buildings.length, start + 441)
}
for (let n of [4, 12]) {
  const w = realm('Riverfall', ['A']),
    v = w.v[0]
  const call = (type, args) => act(w, 0, { type, ...args })
  call('scout')
  for (let t = 0; t < 18; t++) tick(w)
  let f = w.forts[Object.keys(v.reports)[0]]
  if (n > 4) {
    Object.assign(v, { residents: 130, gold: 14000 })
    v.stock.stone = 24
    const p = { x: -78, z: 12 }
    call('build', { value: 'Barracks', ...p })
    call('barracks', p)
    call('barracks', p)
  }
  for (let j = 3; j < n; j++) call('recruit', { value: n === 4 ? 'Archer' : j % 3 ? 'Pikeman' : 'Cannon' })
  call('march', { x: f.x, z: f.z })
  for (let i = 0; i < 130 && f.status === 'Active'; i++) tick(w)
  assert.equal(f.status, n === 4 ? 'Active' : 'Defeated')
}
console.log('PASS world generation, borders, population, protection, conquest, plans and garrisons')
