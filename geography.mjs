import assert from 'node:assert/strict'
import { realm, migrate, key, lot, mapSeed, level, cottages, terrain, act } from './src/world.ts'
import { geography } from './src/geography.ts'
import { siteReason, suggestion, bySea } from './src/origins.ts'
import { channel } from './src/expansion.ts'

const names = ['Coastal', 'Trade', 'Frontier', 'Remote']
const extent = [],
  seats = new Set()
const num = Number(process.env.MAPS || 24)
for (let i = 0; i < num; i++) {
  const seed =
    ['Riverfall', 'Elves', 'Snow', 'North', 'Birch', 'tides-test-204', 'tides-test-202'][i] ?? 'world-' + i
  const w = realm(seed, names)
  const g = geography(mapSeed(w))
  const courts = Object.values(w.forts)
  assert.equal(new Set(courts.map((f) => f.crown.rank)).size, 6, seed)
  const powers = courts.filter((f) => f.crown.rank >= 4)
  assert.equal(powers.length, 4)
  assert.equal(powers.filter((f) => f.crown.rank === 5).length, 2)
  const signature = powers.map(key).join('/')
  seats.add(signature)
  for (const f of courts) {
    assert.equal(w.domains[key(f)], f.id)
    if (f.crown.rank === 5) assert(f.crown.plots.length >= 80, seed)
    if (f.crown.rank >= 4)
      assert(
        cottages(f).some((b) => b.kind === 'Gate'),
        seed,
      )
    for (const b of cottages(f)) assert(level(w, b) >= 0.4, seed + ' ' + key(b))
  }
  const coast = suggestion(w, 0, 3),
    remote = suggestion(w, 3, 2)
  assert(bySea(w, coast), seed)
  assert.equal(siteReason(w, 0, coast), '')
  assert.equal(siteReason(w, 3, remote), '')
  const starts = [coast, w.v[1], suggestion(w, 2, 1), remote]
  const custom = realm(seed, names, starts)
  assert.equal(
    Object.values(custom.forts)
      .filter((f) => f.crown.rank >= 4)
      .map(key)
      .join('/'),
    signature,
  )
  for (const b of custom.buildings) {
    if (!b.public) assert.equal(level(custom, b), 1, seed + ' ' + key(b))
    else assert.equal(level(custom, b) < 0.4, b.kind === 'Bridge')
  }
  const saved = migrate(JSON.parse(JSON.stringify(custom)))
  let wet = 0,
    mountains = 0
  for (let x = -1188; x <= 1188; x += 33)
    for (let z = -792; z <= 924; z += 33) {
      const h = level(w, { x, z })
      assert.equal(level(saved, { x, z }), h)
      if (h < 0.4) wet++
      if (h > 3) mountains++
    }
  extent.push(wet)
  assert(wet > 100 && mountains > 10, seed)
  let west = Infinity,
    east = -Infinity
  for (let z = -792; z <= 924; z += 3) {
    const x = g.river(z)
    assert(level(w, { x, z }) < 0)
    west = Math.min(west, x)
    east = Math.max(east, x)
  }
  assert(east - west > 70)
}
assert(seats.size === num)
if (num >= 4) assert(Math.max(...extent) - Math.min(...extent) > 500)
console.log('Worlds', num, 'water plots', Math.min(...extent), 'to', Math.max(...extent), 'of 3869')
// Try a real harbor where the former straight shipping line would have hit land.
{
  const w = realm('Birch', ['Fleet'])
  const g = geography(mapSeed(w))
  const v = w.v[0]
  let tested = false
  for (let z = -525; z <= 525 && !tested; z += 3) {
    const x = 3 * Math.round(g.river(z) / 3)
    for (let k = x - 18; k < x + 18; k += 3) {
      const p = { x: k, z }
      if (level(w, p) !== 1 || level(w, { x: k + 3, z }) >= 0.4) continue
      w.land[lot(p)] = w.land[lot({ x: k + 3, z })] = 0
      const route = channel(w, 0, p)
      if (
        route.length !== 13 ||
        !route.some((t) => t.x !== route[0].x) ||
        !route.some((_, j) => level(w, { x: route[0].x, z: route[0].z + 3 * j }) >= 0.4)
      )
        continue
      act(w, 0, { type: 'build', value: 'Harbor', ...p })
      const harbor = w.buildings.find((b) => b.kind === 'Harbor' && key(b) === key(p))
      if (!harbor) continue
      act(w, 0, { type: 'launch', value: 'timber', ...p })
      assert.equal(harbor.fleet?.length, 1)
      assert(route.every((t) => level(w, t) < 0.4))
      assert(v.gold < 460)
      tested = true
      break
    }
  }
  assert(tested)
}
// Saves predating the new generator still sample the original coordinates.
{
  const w = realm('Riverfall', ['Classic'])
  delete w.geography
  const saved = migrate(JSON.parse(JSON.stringify(w)))
  assert.equal(mapSeed(saved), 'marches:age:Riverfall')
  for (let x = -985; x < 1100; x += 17)
    assert.equal(level(saved, { x, z: 110 }), terrain('marches:age:Riverfall', x, 110))
}
console.log(
  'PASS seeded geography, capital sites, four starting positions, water routes and save compatibility',
)
