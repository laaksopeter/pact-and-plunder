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
assert(!w.events.some((e) => e.kind === 'Wildfire'))
assert.match(w.v[0].stock.alarm, /prevented wildfire/)
// Stage a mature village for the river crossing.
Object.assign(w.v[0], { residents: 75, gold: 1500, wood: 500 })
w.v[0].stock.stone = 12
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
home.residents = 30
home.gold = 1200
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
assert.equal(stats(city, 0).beds, 28)
assert.equal(stats(city, 0).pop, 30)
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
invasion.v[0].residents = 40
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

import { output, resources, profiles, gates, region, forecast } from './src/economy.ts'
const born = () => realm('Riverfall', names.slice(0, 2))
const place = (w, k, x, z, extra = {}) => act(w, 0, { type: 'build', value: k, x, z, ...extra })
const wait = (w, n) => {
  for (let j = 0; j < n; j++) tick(w)
}
const disaster = (w, value) => act(w, 0, { type: 'event', value })
const farm = (w) => w.buildings.find((b) => b.kind === 'Farm')
const river = born()
disaster(river, 'Flood')
assert.equal(farm(river).hp, 55)
place(river, 'Ditch', -75, -6)
disaster(river, 'Flood')
assert.equal(farm(river).hp, 55)
assert.match(river.v[0].stock.alarm, /1 protected/)
const storm = born()
place(storm, 'Shelter', -69, 3)
disaster(storm, 'Storm')
assert.equal(storm.buildings.filter((b) => b.owner === 0 && b.hp < 100).length, 0)
assert.equal(storm.events.length, 0)
disaster(storm, 'Earthquake')
assert.equal(farm(storm).hp, 100)
const blaze = born()
disaster(blaze, 'Wildfire')
wait(blaze, 10)
assert(blaze.events.length >= 2)
place(blaze, 'Well', -69, -3)
tick(blaze)
assert.equal(blaze.events.length, 0)
const hungry = born()
farm(hungry).hp = 0
hungry.v[0].stock.food = 1
wait(hungry, 6)
assert(hungry.v[0].stock.hungry)
place(hungry, 'House', -69, -3)
wait(hungry, 6)
assert.equal(stats(hungry, 0).waiting, 1)
act(hungry, 0, { type: 'repair', x: -75, z: -3 })
wait(hungry, 10)
assert.equal(stats(hungry, 0).waiting, 0)
assert.equal(hungry.v[0].stock.hungry, false)
console.log('PASS protection radii, prevention, fire spread, hunger and recovery')

const guild = born()
const st = guild.v[0].stock
place(guild, 'Mine', -69, -3)
place(guild, 'Quarry', -69, 3)
place(guild, 'Smithy', -63, -3)
place(guild, 'Weaver', -63, 3)
place(guild, 'Woodlot', -63, 6)
place(guild, 'Mill', -60, 12)
assert.equal(output(guild, 0).idle, 1)
wait(guild, 6)
assert(st.arms === 4 && st.cloth === 1 && st.stone >= 10)
const cash = guild.v[0].gold
act(guild, 0, { type: 'recruit' })
assert(st.arms === 3 && guild.v[0].gold === cash - 25)
const totals = {}
for (let n = 0; n < 150; n++) {
  const g = realm('land' + n, ['A'])
  place(g, 'Woodlot', -69, 3)
  place(g, 'Mine', -69, -3)
  const a = resources(g, g.v[0])
  totals[a.area] = output(g, 0)
}
assert(totals.Forest.timber > totals.Meadow.timber)
assert(totals.Highlands.ore > totals.Meadow.ore)
assert(totals.Farmland.harvest > totals.Highlands.harvest)
let mountain = false
for (let x = 231; x < 3000; x += 33) if (resources(guild, { x, z: 0 }).ore === 3) mountain = true
assert(mountain)
console.log('PASS terrain-dependent yields, staffing, road access, mine, quarry, forge, arms, weaving')
const gateTown = born(),
  p = { x: -66, z: 6 }
place(gateTown, 'Wall', -78, -12, { endX: -69, endZ: -12 })
place(gateTown, 'Wall', -78, -12, { endX: -78, endZ: -3 })
const corner = gateTown.buildings.find((b) => b.corner)
assert(corner && corner.x === -78 && corner.z === -12)
place(gateTown, 'Remove', -78, -9)
assert(!corner.corner)
place(gateTown, 'Gate', p.x, p.z)
assert(gates(gateTown, 0).all[0].open)
assert(connected(gateTown, 0).has('-66,9'))
const pact = (i, j) => act(gateTown, i, { type: 'relation', j, value: 'Allied' })
pact(0, 1)
assert.equal(gateTown.v[0].relations[1], 'Neutral')
pact(1, 0)
assert.equal(gateTown.v[0].relations[1], 'Allied')
act(gateTown, 0, { type: 'convoy', j: 1, value: 'timber' })
const initialGold = income(gateTown, 0).gold
Object.assign(gateTown.citizens[0], p)
act(gateTown, 0, { type: 'gate', ...p })
assert(Math.abs(gateTown.citizens[0].z - p.z) > 0.5)
assert(gates(gateTown, 0).locked)
assert(!connected(gateTown, 0).has('-66,9'))
assert(income(gateTown, 0).gold < initialGold)
act(gateTown, 0, { type: 'move', x: -66, z: 4 })
assert.equal(gateTown.v[0].hero.z, 8)
wait(gateTown, 30)
const stocks = gateTown.v[0].stock
assert(stocks.morale < 80 && stocks.favor[1] < 60 && !stocks.shipments)
act(gateTown, 0, { type: 'gate', ...p })
act(gateTown, 0, { type: 'move', x: -66, z: 4 })
// The open gate permits passage, but other residents can deflect the hero past it.
assert(gateTown.v[0].hero.z < 5 && gateTown.v[0].hero.z >= 3.9)
assert(
  gateTown.citizens.every((t) => Math.hypot(t.x - gateTown.v[0].hero.x, t.z - gateTown.v[0].hero.z) >= 0.74),
)
wait(gateTown, 30)
assert.equal(stocks.shipments, 1)
console.log('PASS wall joints, closed gate collision, trade blockade, alliance consent and recovery')
const peace = born()
const courts = Object.values(peace.forts)
const envoy = (f, j) => act(peace, 0, { type: 'envoy', value: f.id, j })
for (const nature of ['Hospitable', 'Warlike']) {
  const f = courts.find((t) => t.court.nature === nature)
  f.court.ties[0] = 'Neutral'
  envoy(f, -2)
  envoy(f, -3)
  assert.equal(f.court.ties[0] === 'Allied', nature === 'Hospitable')
  if (nature === 'Hospitable') {
    envoy(f, 5)
    wait(peace, 30)
    assert.equal(peace.v[0].stock.shipments, 1)
    act(peace, 0, { type: 'march', x: f.x, z: f.z })
    assert.equal(f.court.ties[0], 'Allied')
  }
}
const prior = born()
for (const v of prior.v) delete v.stock
for (const f of Object.values(prior.forts)) delete f.court
migrate(prior)
tick(prior)
assert.equal(prior.v[0].stock.food, 84)
assert(Object.values(prior.forts).every((f) => !!f.court))
console.log('PASS ruler decisions, neutral protection, diplomatic trade and save migration')

const bend = born()
place(bend, 'Wall', -78, -12, { endX: -72, endZ: -6 })
assert.equal(bend.buildings.filter((b) => b.kind === 'Wall').length, 5)
assert.equal(bend.buildings.filter((b) => b.corner).length, 1)
const bGate = bend.buildings.find((b) => b.kind === 'Wall' && b.turn && !b.corner)
place(bend, 'Gate', bGate.x, bGate.z)
assert(gates(bend, 0).all[0].turn)
console.log('PASS L-shaped wall gesture and gate alignment')
