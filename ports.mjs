import assert from 'node:assert/strict'
import { realm, act, tick, migrate, key, covers, level, lot, cottages } from './src/world.ts'
import { forecast, joinWalls, war } from './src/economy.ts'
import { sail, modelOf, shipId, berthOf, statsFor, proceeds } from './src/fleet.ts'
import { masonry } from './src/ramparts.ts'
import { warn } from './src/raids.ts'

function sample(port = false) {
  const w = realm(
    'Riverfall',
    ['West', 'East'],
    port
      ? [
          { x: -33, z: 33 },
          { x: 99, z: 33 },
        ]
      : [],
  )
  const v = w.v[0]
  v.gold = v.wood = 6000
  const at = (x, z) => w.buildings.find((b) => b.x === x && b.z === z)
  const build = (value, x, z, endX = x, endZ = z) => act(w, 0, { type: 'build', value, x, z, endX, endZ })
  const order = (type, j, value, i = 0) => act(w, i, { type, x: -15, z: 39, j, value })
  if (port) {
    v.residents = 30
    act(w, 0, { type: 'buy', x: 0, z: 33 })
    build('Canal', -6, 39, -12, 39)
    build('Harbor', -15, 39)
    assert.equal(at(-15, 39).kind, 'Harbor')
  }
  return { w, v, at, build, order, port: at(-15, 39) }
}
{
  const { w, at, build, v } = sample()
  build('Watchtower', -78, -12)
  build('Guard Tower', -78, 12)
  build('Gate', -78, 0)
  const gold = v.gold
  build('Wall', -78, -12, -78, 12)
  assert.equal(gold - v.gold, 6 * 18)
  assert(at(-78, 0).turn)
  build('Wall', -78, -12, -60, -12)
  const tower = at(-78, -12)
  assert(masonry(tower) && covers(tower, { x: -76.56, z: -12 }) && covers(tower, { x: -78, z: -10.6 }))
  assert(!covers(tower, { x: -79.35, z: -12 }))
  build('Guard Tower', -69, -12)
  assert.equal(at(-69, -12).links, 3)
  assert.equal(w.buildings.filter((b) => b.x === -69 && b.z === -12).length, 1)
  const arm = at(-75, -12)
  arm.hp = 0
  joinWalls(w)
  assert(!covers(tower, { x: -76.56, z: -12 }))
  act(w, 0, { type: 'repair', x: -75, z: -12 })
  assert(covers(tower, { x: -76.56, z: -12 }))
  arm.owner = 1
  joinWalls(w)
  assert(!covers(tower, { x: -76.56, z: -12 }))
  build('Remove', -78, -9)
  assert(!masonry(tower))
  const district = Object.values(w.forts).find((f) => f.crown?.rank === 5)
  assert(cottages(district).some((b) => b.kind === 'Watchtower' && b.links))
  console.log('PASS tower endpoints, corner collision, ownership, gates, replacement, destruction and repair')
}
{
  const { w, build, at } = sample()
  w.land['-99,-33'] = 0
  build('Wall', -96, -36)
  assert.equal(at(-96, -36).kind, 'Wall')
  const before = w.buildings.length
  build('Garrison', -99, -33)
  assert.equal(w.buildings.length, before)
  console.log('PASS village templates cannot stack towers on existing walls')
}
{
  const { w, v, port, order } = sample(true)
  const gold = v.gold
  order('commission', 0, 'Cog|ore', 1)
  order('commission', 2, 'Cog|ore')
  order('commission', 0, 'Cog|gold')
  order('commission', 0, 'invalid')
  assert.equal(v.gold, gold)
  order('commission', 0, 'Cog|ore')
  order('commission', 0, 'Cutter')
  order('commission', 1, 'Galleon|food')
  assert.equal(v.gold, gold - 410)
  assert.equal(port.fleet.length, 2)
  const [c, g] = port.fleet
  v.stock.ore = 8
  v.stock.food = 31
  sail(w)
  assert.equal(c.load, 5)
  assert.equal(g.load, undefined)
  v.stock.food = 32
  w.time++
  sail(w)
  assert.equal(v.stock.food, 20)
  assert.equal(g.load, 12)
  order('shipExport', c.uid, 'cloth')
  order('upgradeShip', c.uid, undefined, 1)
  assert.equal(c.tier, 1)
  c.hp = 75
  order('upgradeShip', c.uid)
  order('upgradeShip', c.uid)
  assert.equal(c.hp, statsFor('Cog', 3).hp - 25)
  order('repairShip', c.uid)
  const after = v.gold
  order('upgradeShip', c.uid)
  assert.equal(c.tier, 3)
  assert.equal(c.hp, statsFor('Cog', 3).hp)
  assert.equal(c.load, 5)
  assert.equal(c.cargo, 'ore')
  assert.equal(c.export, 'cloth')
  for (let j = 0; j < 24; j++) {
    w.time++
    sail(w)
  }
  assert.equal(v.gold, after + proceeds('ore', 5) + proceeds('food', 12))
  assert.equal(v.stock.shipments, 2)
  const copy = migrate(JSON.parse(JSON.stringify(w)))
  assert.deepEqual(copy.buildings.find((b) => key(b) === key(port)).fleet, port.fleet)
  order('retireShip', c.uid)
  order('commission', 0, 'Cutter')
  order('retireShip', c.uid)
  assert.deepEqual(port.fleet.map(modelOf), ['Galleon', 'Cutter'])
  order('retireShip', g.uid)
  order('commission', 1, 'War Galley')
  const [cutter, galley] = port.fleet
  assert.equal(berthOf(cutter), 0)
  assert.equal(berthOf(galley), 1)
  order('upgradeShip', galley.uid)
  const enemy = { owner: -1, enemy: 0, x: port.x, z: port.z, hp: 200 }
  w.units = [enemy]
  sail(w)
  assert.equal(enemy.hp, 200 - 24 - 49)
  const rival = { ...port, owner: 1, hp: 0, fleet: [{ ...cutter, hp: 60 }] }
  w.buildings.push(rival)
  v.relations[1] = 'Hostile'
  rival.hp = 100
  sail(w)
  assert.equal(rival.fleet[0].hp, 60 - 16 - 33)
  sail(w)
  assert.equal(rival.fleet.length, 0)
  v.wood = 0
  order('upgradeShip', cutter.uid)
  assert.equal(cutter.tier, 1)
  console.log(
    'PASS dual trade and war fleets, food reserve, cargo at refit, upgrades, ownership, repair and combat',
  )
}
{
  const { w, port, order, v } = sample(true)
  // A legacy ship with a full hold is still worth exactly five goods.
  const legacy = { kind: 'Trader', hp: 100, index: 2, x: -9, z: 39, back: false, cargo: 'ore' }
  port.export = 'ore'
  port.fleet = [legacy]
  order('upgradeShip', shipId(legacy))
  const before = v.gold
  for (let j = 0; j < 19; j++) {
    w.time++
    sail(w)
  }
  assert.equal(v.gold - before, proceeds('ore', 5))
  assert.equal(legacy.tier, 2)
  assert.equal(modelOf(legacy), 'Cog')
  console.log('PASS old campaign fleet migration')
}
{
  const { w, v, build } = sample()
  w.time = 269
  for (const f of Object.values(w.forts)) f.court.ties = ['Allied', 'Allied']
  const f = w.forts['c-66,-99']
  assert(f)
  war(w, 0, f, true)
  f.court.cooldown = 0
  build('Watchtower', -69, -3)
  tick(w)
  assert.equal(v.warning.id, f.id)
  assert.equal(v.warning.at, 320)
  assert(!w.events.some((e) => e.kind === 'Raid'))
  const peace = migrate(JSON.parse(JSON.stringify(w)))
  for (const j of [-2, -2, -2, -3]) act(peace, 0, { type: 'envoy', value: f.id, j })
  tick(peace)
  assert(!peace.v[0].warning && /peace restored/.test(peace.v[0].stock.alarm))
  const routed = migrate(JSON.parse(JSON.stringify(w)))
  routed.forts[f.id].crown.losses = routed.forts[f.id].crown.army
  routed.v[0].warning.at = routed.time + 1
  tick(routed)
  assert(!routed.events.some((e) => e.kind === 'Raid'))
  const saved = migrate(JSON.parse(JSON.stringify(w)))
  for (let j = 0; j < 50; j++) tick(saved)
  const event = saved.events.find((e) => e.kind === 'Raid' && e.owner === 0)
  assert.equal(event.court, f.id)
  assert(event.source.includes(f.name) && event.source.includes('North'))
  const force = saved.units.filter((u) => u.enemy === 0 && u.owner === -1 && !u.post)
  assert(force.length)
  assert(force.every((u) => level(saved, u) >= 0.8 && saved.land[lot(u)] !== 0 && u.z < v.z))
  assert(!saved.v[0].warning)
  console.log(
    'PASS advance notice, saved raid, truce cancellation, named attackers from the north and dry entry',
  )
}
{
  const { w, v, build } = sample()
  build('Gate', -66, 9)
  const gate = { x: -66, z: 9 }
  warn(w, 0, { gate, at: 15, reason: 'test' })
  act(w, 0, { type: 'gate', ...gate })
  tick(w)
  assert(!v.warning && !v.stock.visitors && v.stock.alarm.includes('stopped'))
  act(w, 0, { type: 'gate', ...gate })
  warn(w, 0, { gate, at: 16, reason: 'test' })
  for (let j = 0; j < 15; j++) tick(w)
  assert(v.stock.visitors === 1 && v.raidLog[0].message.includes('open gate'))
  const isolated = realm('North', ['Safe'])
  isolated.forts = {}
  for (let t = 0; t < 599; t++) tick(isolated)
  assert(!isolated.events.length && !isolated.v[0].raidLog)
  assert.equal(forecast(isolated).in, 1)
  tick(isolated)
  assert(isolated.events.some((e) => e.kind === 'Wildfire'))
  const four = realm('North', ['a', 'b', 'c', 'd'])
  const seen = four.v.map(() => new Set())
  for (let t = 0; t < 16; t++) {
    four.time = t * 600
    const next = forecast(four)
    assert.equal(next.in, 600)
    assert.notEqual(next.kind, 'Raid')
    seen[next.i].add(next.kind)
  }
  assert(seen.every((s) => s.size === 4))
  console.log('PASS gate warnings, infiltration, no unprovoked timer raids, slower weather across four seats')
}
