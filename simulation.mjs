import assert from 'node:assert/strict'
import {
  step,
  preview,
  stats,
  footprint,
  lot,
  survey,
  connected,
  distance,
  migrate,
  act,
  chunk,
  explore,
  income,
  murmur,
  names,
  realm,
  rng,
  terrain,
  threat,
  tick,
} from './src/world.ts'
assert.equal(murmur('hello'), 613153351)
const a = rng('test', -1, 4),
  b = rng('test', -1, 4)
for (let k = 0; k < 100; k++) assert.equal(a(), b())
assert.equal(chunk(-25), -1)
const w = realm('Riverfall', names)
assert.deepEqual(w, realm('Riverfall', names))
assert(Object.keys(w.forts).length > 25)
const count = Object.keys(w.forts).length
explore(w, { x: 456000, z: -447000 })
assert(Object.keys(w.forts).length > count)
assert.equal(terrain('Riverfall', 18, 0), 1)
const before = income(w, 0)
act(w, 0, { type: 'build', value: 'Well', x: -69, z: 3 })
tick(w)
const house = w.buildings.find((b) => b.kind === 'House')
assert.equal(house.tier, 2)
act(w, 0, { type: 'build', value: 'Watchtower', x: -69, z: -3 })
tick(w)
assert.equal(house.tier, 3)
assert(income(w, 0).gold > before.gold)
act(w, 0, { type: 'event', value: 'Wildfire' })
for (let i = 0; i < 10; i++) tick(w)
assert(w.events.length > 1)
act(w, 0, { type: 'buy', x: -33, z: 0 })
act(w, 0, { type: 'buy', x: 0, z: 0 })
act(w, 0, { type: 'build', value: 'Bridge', x: 0, z: 9 })
act(w, 0, { type: 'event', value: 'Flood' })
assert.equal(w.buildings.at(-1).hp, 0)
Object.assign(w.v[0].hero, { x: 0, z: 9 })
act(w, 0, { type: 'interact' })
assert.equal(w.buildings.at(-1).hp, 100)
act(w, 0, { type: 'event', value: 'Earthquake' })
assert(w.rocks.length > 0)
act(w, 0, { type: 'event', value: 'Raid' })
assert(w.units.some((u) => u.owner === -1))
w.v[1].gold = 6000
assert.equal(threat(w), 1)
act(w, 0, { type: 'relation', value: 'Hostile', j: 1 })
Object.assign(w.v[0].hero, { x: 66, z: 1 })
act(w, 0, { type: 'interact' })
assert.match(w.v[0].hero.carry, /Gold 270/)
Object.assign(w.v[0].hero, { x: -66, z: 1 })
act(w, 0, { type: 'interact' })
assert.equal(w.v[0].hero.carry, '')
console.log('PASS: seed, exploration, tiers, economy, disaster effects, raid, bounty and chest')

const city = realm('Riverfall', names)
const home = city.v[0]
for (const v of city.v) {
  assert(Object.values(city.forts).every((f) => distance(f, v) >= 90))
  assert(city.v.every((t) => t === v || distance(t, v) >= 132))
}
const site = { x: -99, z: 0 }
assert.equal(survey(city, 0, site).linked, true)
assert(preview(city, 0, 'House', site).reason)
const gold = home.gold
act(city, 0, { type: 'buy', x: -132, z: 0 })
assert.equal(home.gold, gold)
act(city, 0, { type: 'buy', ...site })
assert.equal(home.gold, gold - 125)
act(city, 1, { type: 'buy', ...site })
assert.equal(city.land[lot(site)], 0)
assert(preview(city, 1, 'House', site).reason)
act(city, 0, { type: 'build', value: 'Road', x: -105, z: 0, endX: -93, endZ: 0 })
act(city, 0, { type: 'build', value: 'House', x: -105, z: 3, endX: -93, endZ: 3 })
assert.equal(stats(city, 0).waiting, 5)
const cStart = structuredClone(city.citizens),
  uStart = structuredClone(city.units)
for (let i = 0; i < 4; i++) tick(city)
assert.equal(stats(city, 0).waiting, 5)
assert(city.citizens.some((c, i) => distance(c, cStart[i]) > 1))
assert(city.units.some((u, i) => distance(u, uStart[i]) > 2))
act(city, 0, { type: 'build', value: 'Outpost', x: -108, z: 0 })
assert(connected(city, 0).has('-105,0'))
act(city, 0, { type: 'tax', j: 8 })
for (let i = 0; i < 10; i++) tick(city)
assert.equal(stats(city, 0).waiting, 0)
assert.equal(stats(city, 0).pop, 28)
const low = income(city, 0)
act(city, 0, { type: 'tax', j: 12 })
assert(income(city, 0).gold > low.gold)
act(city, 0, { type: 'build', value: 'Wall', x: -111, z: 0, endX: -111, endZ: 9 })
const row = city.buildings.filter((b) => b.kind === 'Wall')
assert.equal(row.length, 4)
assert.deepEqual(footprint(row[0]), [0.26, 1.5])
act(city, 0, { type: 'rotate', x: -111, z: 0 })
assert.deepEqual(footprint(row[0]), [1.5, 0.26])
act(city, 0, { type: 'build', value: 'Remove', x: -111, z: 0, endX: -111, endZ: 9 })
assert(!city.buildings.some((b) => b.kind === 'Wall'))
const legacy = structuredClone(city)
delete legacy.land
delete legacy.citizens
delete legacy.frame
const restored = migrate(legacy)
tick(restored)
assert.equal(restored.land['-66,0'], 0)
assert(restored.legacy)
console.log(
  'PASS: spacing, purchases, boundary checks, disconnected zoning, population, autonomous movement, economy, roads, walls, removal, migration',
)
const duel = realm('arena', ['A', 'B'])
duel.units = []
act(duel, 0, { type: 'relation', value: 'Hostile', j: 1 })
Object.assign(duel.v[0].hero, { x: -69, z: 12 })
Object.assign(duel.v[1].hero, { x: -63, z: 12 })
act(duel, 0, { type: 'build', value: 'Wall', x: -66, z: 12, j: 1 })
act(duel, 0, { type: 'attack', value: 'Bow', x: 1, z: 0 })
act(duel, 0, { type: 'attack', value: 'Bow', x: 1, z: 0 })
assert.equal(duel.bolts.length, 1)
tick(duel)
assert.equal(duel.v[1].hero.hp, 100)
act(duel, 0, { type: 'build', value: 'Remove', x: -66, z: 12 })
act(duel, 1, { type: 'guard', j: 1 })
act(duel, 0, { type: 'attack', value: 'Bow', x: 1, z: 0 })
step(duel)
assert.equal(duel.v[1].hero.hp, 100)
step(duel)
assert.equal(duel.v[1].hero.hp, 91)
tick(duel)
act(duel, 1, { type: 'guard', j: 0 })
act(duel, 0, { type: 'attack', value: 'Bow', x: 1, z: 0 })
tick(duel)
assert.equal(duel.v[1].hero.hp, 49)
Object.assign(duel.v[1].hero, { x: -67, z: 12 })
act(duel, 0, { type: 'attack', value: 'Sword', x: -1, z: 0 })
tick(duel)
assert.equal(duel.v[1].hero.hp, 49)
act(duel, 0, { type: 'attack', value: 'Sword', x: 1, z: 0 })
assert.equal(duel.v[1].hero.hp, 23)
console.log('PASS: projected bolts, cover, blocking, cooldowns, melee direction')
const invasion = realm('Riverfall', ['Alpha', 'Beta'])
for (let n = 0; n < 6; n++) act(invasion, 0, { type: 'recruit' })
act(invasion, 0, { type: 'siege', x: 66, z: 0 })
assert(!invasion.sieges['66,0'])
act(invasion, 0, { type: 'relation', j: 1, value: 'Hostile' })
act(invasion, 0, { type: 'siege', x: 66, z: 0 })
for (let n = 0; n < 85 && invasion.land['66,0'] === 1; n++) tick(invasion)
assert.equal(invasion.land['66,0'], 0)
assert.equal(invasion.land[lot(invasion.v[1])], 1)
assert(invasion.buildings.some((b) => b.kind === 'Keep' && b.owner === 1 && distance(b, invasion.v[1]) === 0))
act(invasion, 0, { type: 'build', value: 'Well', x: 75, z: 9 })
assert(invasion.buildings.some((b) => b.kind === 'Well' && b.owner === 0 && b.x === 75))
console.log(
  'PASS: war declaration, real-time siege, occupation, relocation and developing conquered territory',
)
