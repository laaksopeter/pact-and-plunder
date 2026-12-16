import assert from 'node:assert/strict'
import { realm, act, tick, migrate, courtStores } from './src/world.ts'
import { theftTick } from './src/theft.ts'
function scenario(relation, nature, food = false) {
  const w = realm('Riverfall', ['Hawthorn', 'Hazel'])
  const f = Object.values(w.forts).find((f) => f.name.startsWith('Dawnmere'))
  const v = w.v[0],
    h = v.hero,
    c = f.court
  const call = (type, j) => act(w, 0, { type, j })
  c.nature = nature
  c.ties[0] = relation
  c.trust[0] = 60
  c.routes[0] = 'food'
  c.wealth = 400
  c.grain = 88
  const p = courtStores(f)[Number(food)]
  Object.assign(h, { x: p.x, z: p.z + 2 })
  return { w, v, h, f, c, call }
}
{
  const { w, v, h, f, c, call } = scenario('Allied', 'Guarded')
  call('interact')
  assert(!h.carry)
  call('sneak')
  call('interact')
  assert.equal(h.carry, 'Gold 120')
  assert.equal(c.wealth, 280)
  tick(w)
  assert(h.pursuit.risk > 0)
  const copy = migrate(JSON.parse(JSON.stringify(w)))
  assert.equal(copy.v[0].hero.pursuit.risk, h.pursuit.risk)
  for (let n = 0; n < 8; n++) {
    act(w, 0, { type: 'move', x: h.x + (n < 3 ? 2 : 0), z: h.z + (n < 3 ? 0 : 2.7) })
    tick(w)
  }
  assert(!h.pursuit, JSON.stringify(h))
  assert.equal(h.carry, 'Gold 120')
  assert.equal(c.ties[0], 'Allied')
  assert.equal(c.trust[0], 60)
  assert(!v.demand)
  Object.assign(h, { x: v.x, z: v.z + 3 })
  const gold = v.gold
  call('interact')
  assert.equal(v.gold, gold + 120)
  call('interact')
  assert.equal(v.gold, gold + 120)
  console.log('PASS allied escape, delivery, save and load', f.name)
}
function catchHero(relation, nature, food = false) {
  const game = scenario(relation, nature, food)
  const { w, v, f, h, c, call } = game
  if (relation === 'Allied') v.patron = f.id
  call('sneak')
  call('interact')
  assert(h.carry)
  for (let i = 0; i < 12 && !v.demand; i++) {
    w.time++
    theftTick(w, 0)
  }
  assert(!h.carry && v.demand && !h.pursuit)
  assert.equal(c.grain, 88)
  assert.equal(c.wealth, 400)
  assert(c.trust[0] < 60 && !c.routes[0] && v.reputation < 0)
  assert(!v.patron)
  return game
}
{
  const { v, c, call } = catchHero('Allied', 'Hospitable', true)
  assert.equal(c.ties[0], 'Neutral')
  const before = v.gold,
    amount = v.demand.gold
  v.gold = 0
  call('restitution', 1)
  assert(v.demand)
  v.gold = before
  call('restitution', 1)
  call('restitution', 1)
  assert.equal(v.gold, before - amount)
  assert.equal(c.wealth, 400 + amount)
  assert(!v.demand && !v.reprisal)
  console.log('PASS confiscation, broken alliance and single restitution payment')
}
{
  const { v, w, call } = catchHero('Hostile', 'Warlike')
  assert(v.demand.gold > catchHero('Hostile', 'Hospitable').v.demand.gold)
  assert(v.demand.gold > catchHero('Allied', 'Warlike').v.demand.gold)
  call('restitution', 0)
  assert(v.reprisal)
  for (let j = 0; j < 30; j++) tick(w)
  assert(w.events.some((t) => t.kind === 'Raid' && t.owner === 0))
  assert(!v.reprisal)
  const other = catchHero('Hostile', 'Guarded')
  other.w.time = other.v.demand.due
  theftTick(other.w, 0)
  assert(other.v.reprisal)
  console.log('PASS hostile refusal and timeout, temperament-based fine and raid')
}
{
  const { v, h, w, call } = scenario('Allied', 'Mercantile'),
    other = w.v[1]
  v.relations[1] = other.relations[0] = 'Allied'
  const x = other.x + 7,
    z = other.z + 7
  w.buildings.push({ x, z, kind: 'Storehouse', owner: 1, hp: 100, tier: 1 })
  Object.assign(h, { x, z: z + 2 })
  other.wood = 800
  call('sneak')
  call('interact')
  assert.equal(other.wood, 760)
  for (let i = 0; i < 12; i++) theftTick(w, 0)
  assert.equal(other.wood, 800)
  assert.equal(v.relations[1], 'Neutral')
  assert.equal(other.relations[0], 'Neutral')
  const gold = other.gold,
    amount = v.demand.gold
  call('restitution', 1)
  assert.equal(other.gold, gold + amount)
  console.log('PASS player vault restitution to the correct village')
}
