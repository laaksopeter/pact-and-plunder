import { realm, act, stats, preview, tick, lot, decode } from './src/world.ts'
import { administration } from './src/realms.ts'
import assert from 'node:assert/strict'
// A solo growth playthrough. All sites and resources must be acquired through gameplay.
const w = realm('Riverfall', ['Hawthorn'], [{ x: -33, z: 33 }]),
  v = w.v[0]
const call = (type, obj = {}) => act(w, 0, { type, ...obj })
const build = (value, x, z, ex = x, ez = z) =>
  call('build', { value, x: v.x + x, z: v.z + z, endX: v.x + ex, endZ: v.z + ez })
build('Well', -3, 3)
build('Watchtower', 3, -3)
build('Quarry', 9, -3)
build('Farm', 3, 3)
build('Farm', 9, 3)
build('House', -9, 3)
build('House', -3, -3)
build('House', 3, 6)
// Buy toward the northwest first, before the border town can take the corner.
const targets = [
  '-33,0',
  '-33,66',
  '-33,-33',
  '-33,99',
  '-66,33',
  '-66,0',
  '-66,-33',
  '-99,-33',
  '-132,-33',
  '-132,0',
  '-132,33',
  '-99,0',
  '-99,33',
]
const towns = ['-33,0', '-33,66']
for (let t = 0; t <= 9000; t++) {
  if (t === 120) call('pledge', { value: v.offer, j: 1 })
  if (t === 150) {
    build('Market', -6, 6)
    build('Workshop', 6, 6)
    build('Road', 6, 9, -9, 9)
    build('Market', -9, 6)
    build('Road', -12, 9, -12, 3)
  }
  if (t === 300) {
    build('Hall', -9, 12)
    build('House', -6, 12, 6, 12)
  }
  if (t % 30 === 0) {
    call('repairAll')
    if (v.arrivals?.length) call('asylum', { j: 1 })
    for (const id of towns)
      if (w.land[id] === 0 && !w.buildings.some((b) => lot(b) === id))
        call('build', { value: 'Citadel', ...decode(id) })
    for (const base of [-33, 99])
      if (
        w.land['-33,' + base] === 0 &&
        !w.buildings.some((b) => lot(b) === '-33,' + base) &&
        v.gold > 5200
      ) {
        const z = base - 33
        build('Outpost', 0, z)
        for (const delta of [-3, 3]) build('Road', 0, z + delta, 0, z + delta * 5)
        for (const d of [-12, -3, 6, 15]) {
          for (const side of [-1, 1]) build('Road', 3 * side, z + d, 15 * side, z + d)
          build('House', -15, z + d - 3, -6, z + d - 3)
          build('House', 6, z + d - 3, 15, z + d - 3)
          build('Market', -3, z + d - 3)
          build('Well', 3, z + d - 3)
          if (d < 15) build('Watchtower', -6, z + d + 3)
          for (const x of [-12, 9, 12]) if (d < 15) build('Farm', x, z + d + 3)
        }
      }
    if (targets.length && !administration(w, 0).reason) {
      const k = targets[0]
      assert(!w.domains[k], 'Lost the planned site to ' + w.domains[k])
      call('buy', decode(k))
      if (w.land[k] === 0) targets.shift()
    }
    if (!targets.length && !preview(w, 0, 'Kingdom', { x: -99, z: 0 }).reason) {
      break
    }
  }
  if (t % 1800 === 0) console.log(t, stats(w, 0))
  tick(w)
}

assert.equal(targets.length, 0)
const start = stats(w, 0)
assert.equal(start.plots, 14)
assert(w.time >= 5400 && w.time <= 9000)
const p = { x: -99, z: 0 },
  plan = preview(w, 0, 'Kingdom', p)
assert.equal(plan.reason, '')
const count = w.buildings.length,
  gold = v.gold,
  timber = v.wood
call('build', { value: 'Kingdom', ...p, j: 1 })
assert.equal(w.buildings.length, count + 441)
assert.equal(v.gold, gold - plan.gold)
assert.equal(v.wood, timber - plan.wood)
assert.equal(stats(w, 0).pop, start.pop)
console.log('PASS solo kingdom', w.time, start)
