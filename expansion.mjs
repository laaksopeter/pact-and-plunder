import assert from 'node:assert/strict'
import {
  realm,
  tick,
  act,
  preview,
  prices,
  key,
  stats,
  solid,
  defenders,
  cottages,
  migrate,
  connected,
} from './src/world.ts'
import { army, channel } from './src/expansion.ts'
import { known, collapse, threshold, develop } from './src/frontier.ts'
import { theme } from './src/music.ts'
import { protectedBy } from './src/economy.ts'

function game(custom = false) {
  const w = realm(
    'Riverfall',
    ['West', 'East'],
    custom
      ? [
          { x: -33, z: 33 },
          { x: 99, z: 33 },
        ]
      : [],
  )
  const v = w.v[0]
  v.gold = v.wood = 5000
  const call = (type, args = {}) => act(w, 0, { type, ...args })
  const build = (value, x, z, endX = x, endZ = z) => call('build', { value, x, z, endX, endZ })
  const at = (x, z) => w.buildings.find((b) => b.x === x && b.z === z)
  const wait = (n) => {
    while (n-- > 0) tick(w)
  }
  return { w, v, call, build, at, wait }
}
{
  const { w, v, call, build, at } = game()
  act(w, 1, { type: 'build', value: 'Gate', x: 51, z: 0, j: 1 })
  assert.equal(at(51, 0).owner, 1)
  assert.equal(at(51, 0).kind, 'Gate')
  build('Remove', -51, 0)
  assert(!at(-51, 0))
  build('Remove', -48, 0)
  assert(at(-48, 0).public)
  build('Ditch', -78, -12, -72, -6)
  assert.equal(w.buildings.filter((b) => b.kind === 'Ditch').length, 5)
  assert(at(-72, -9).turn)
  call('rotate', { x: -72, z: -9 })
  assert.equal(at(-72, -9).turn, false)
  build('Moat', -75, 12, -57, 12)
  assert(solid(at(-66, 12)))
  build('Drawbridge', -66, 12)
  assert(connected(w, 0).has('-66,12'))
  call('gate', { x: -66, z: 12 })
  assert(solid(at(-66, 12)) && !connected(w, 0).has('-66,12'))
  build('Remove', -66, 12)
  assert.equal(at(-66, 12).kind, 'Moat')
  at(-66, 0).hp = 12
  at(-60, 3).hp = 0
  at(66, 0).hp = 10
  v.wood = 7
  call('repairAll')
  assert.equal(v.wood, 2)
  assert.equal(at(-60, 3).hp, 100)
  assert.equal(at(-66, 0).hp, 12)
  v.wood = 50
  call('repairAll')
  assert.equal(at(-66, 0).hp, 100)
  assert.equal(at(66, 0).hp, 10)
}
{
  const { w, v, call, build, at, wait } = game()
  assert(preview(w, 0, 'Hamlet', { x: -75, z: 9 }).reason)
  v.residents = 30
  call('buy', { x: -99, z: 0 })
  const plan = preview(w, 0, 'Hamlet', { x: -99, z: 0 })
  assert(!plan.reason)
  assert.equal(plan.gold, Math.ceil(plan.cells.reduce((sum, b) => sum + prices[b.kind], 0) * 1.3))
  const before = v.gold
  build('Hamlet', -99, 0)
  assert.equal(v.gold, before - plan.gold)
  assert.equal(at(-99, 0).kind, 'Outpost')
  assert.equal(stats(w, 0).beds, 16)
  assert.equal(stats(w, 0).pop, 30)
  assert(connected(w, 0).has('-96,0'))
  build('Garrison', -96, 0)
  assert.equal(v.gold, before - plan.gold)
  build('District', -72, 6, -69, 9)
  assert.equal(new Set(w.buildings.filter((b) => b.planned).map((b) => b.kind)).size, 3)
  build('Well', -75, -9)
  assert(protectedBy(w, { x: -57, z: -9 }, 0, 'Well'))
  wait(3)
  assert.equal(stats(w, 0).waiting, 3)
}
{
  const { w, v, call, build, at, wait } = game(true)
  assert.equal(key(v), '-33,33')
  assert.equal(new Set(w.buildings.map(key)).size, w.buildings.length)
  v.residents = 30
  call('buy', { x: 0, z: 33 })
  build('Canal', -6, 39, -12, 39)
  build('Harbor', -15, 39)
  const dock = at(-15, 39)
  assert.equal(dock.kind, 'Harbor')
  assert(channel(w, 0, dock).length > 3)
  call('launch', { x: -15, z: 39, value: 'ore' })
  call('launch', { x: -15, z: 39, j: 1 })
  assert.equal(dock.fleet.length, 2)
  v.stock.ore = 10
  wait(20)
  assert.equal(v.stock.shipments, 1)
  assert.equal(v.stock.ore, 5)
  build('Remove', -9, 39)
  assert.equal(channel(w, 0, dock).length, 0)
  wait(40)
  assert.equal(v.stock.shipments, 1)
  assert.equal(
    migrate(JSON.parse(JSON.stringify(w))).buildings.find((b) => b.kind === 'Harbor').fleet.length,
    2,
  )
}
{
  const { w, v, call, build } = game()
  call('recruit', { value: 'Cannon' })
  assert.equal(w.units.length, 6)
  assert.equal(army(w, 0).cap, 4)
  v.residents = 130
  assert.equal(army(w, 0).cap, 8)
  build('Barracks', -75, 9)
  v.stock.stone = 18
  for (const [index, value] of ['Pikeman', 'Catapult', 'Cannon'].entries()) {
    if (index) call('barracks', { x: -75, z: 9 })
    call('recruit', { value })
    assert.equal(w.units.at(-1).role, value)
  }
  assert.equal(army(w, 0).cap, 26)
  assert.equal(v.stock.stone, 0)
  call('relation', { j: 1, value: 'Hostile' })
  act(w, 1, { type: 'build', value: 'Treasury', x: 75, z: 9 })
  act(w, 1, { type: 'build', value: 'Storehouse', x: 57, z: 9 })
  for (const [x, what] of [
    [66, ''],
    [75, 'Gold 120'],
    [57, 'timber 40'],
  ]) {
    Object.assign(v.hero, { x, z: x === 66 ? 3 : 11 })
    call('interact')
    assert.equal(v.hero.carry, what)
    if (what) {
      Object.assign(v.hero, { x: v.x, z: 3 })
      call('interact')
      assert.equal(v.hero.carry, '')
    }
  }
}
{
  const { w, v, call, wait } = game()
  assert(Object.values(w.forts).every((f) => known(w, 0, f) === f.crown.rank >= 4))
  call('scout')
  wait(18)
  assert.equal(Object.keys(v.reports).length, 2)
  const f = w.forts[Object.keys(v.reports)[0]]
  assert(!known(w, 1, f))
  call('train')
  call('train')
  call('scout', { value: f.id })
  wait(v.mission.due - w.time)
  const r = v.reports[f.id]
  assert.equal(r.pop, f.court.pop)
  assert.equal(r.army, defenders(f))
  assert.equal(r.nature, f.court.nature)
  call('envoy', { value: f.id, j: -1 })
  Object.assign(v.hero, { x: f.x - 6, z: f.z + 5 })
  const reserve = f.court.wealth
  call('interact')
  assert.equal(v.hero.carry, 'Gold ' + Math.min(120, reserve))
  assert.equal(f.court.wealth, Math.max(0, reserve - 120))
  Object.assign(v.hero, { x: v.x, z: v.z + 3 })
  call('interact')
  call('envoy', { value: f.id, j: -2 })
  const n = cottages(f).length,
    max = f.max
  for (let t = 60; t <= 240; t += 30) {
    w.time = t
    f.court.grain = 90
    develop(w, f)
  }
  assert(cottages(f).length > n && f.max > max)
  const before = stats(w, 0).pop
  const rep = v.reputation ?? 0
  collapse(w, f, true)
  assert(v.arrivals.length)
  call('asylum', { j: 1 })
  assert(stats(w, 0).pop > before && v.reputation > rep)
  const other = game()
  v.reputation = 40
  other.v.reputation = -40
  assert(threshold(v, f.court) < threshold(other.v, f.court))
  assert.equal(theme(w, 0), 'Town')
  call('event', { value: 'Raid' })
  other.call('event', { value: 'Raid' })
  assert.equal(theme(w, 0), 'Defence')
  assert(w.units.length < other.w.units.length)
  assert(v.stock.raidAfter - w.time > other.v.stock.raidAfter)
  call('event', { value: 'Storm' })
  assert.equal(theme(w, 0), 'Disaster')
}
console.log(
  'PASS construction, templates, zones, bulk repair, fleets, storage, recruitment, scouting, immigration, reputation and adaptive music',
)
