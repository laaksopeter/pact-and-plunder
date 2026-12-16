// Run with Node 24. No browser, live account or campaign file required.
import assert from 'node:assert/strict'
import { realm, names, act, step, distance, key, lot, level, cottages, snap } from './src/world.ts'
import { troops, layout, army } from './src/expansion.ts'
import { Formation } from './src/spatial.ts'
import { FigureBatch } from './src/figures.ts'
import { roster, changes, applyChanges, animate, replicate, unpack, enableDeltas } from './src/replication.ts'

const sample = [
  { x: 0.1, z: 0 },
  { x: -0.1, z: 0 },
  { x: 5, z: 0 },
]
const grid = new Formation(sample)
const p = { x: 0, z: 0 }
assert.equal(
  grid.find(p, 1, () => true),
  sample[0],
)
assert.equal(
  grid.find(p, 1, () => true, true),
  sample[0],
)
assert.equal(
  grid.find(p, 5, (u) => u === sample[2]),
  undefined,
)
assert.equal(
  grid.find(p, 5, (u) => u === sample[2], false, true),
  sample[2],
)
sample[0].x = 10
grid.moved(0, 0.1, 0)
assert.equal(
  grid.find(p, 1, () => true),
  sample[1],
)
assert.equal(
  grid.find(sample[0], 1, () => true),
  sample[0],
)

const batch = new FigureBatch(false)
for (const n of [60000, 30, 8271]) {
  batch.count = 0
  for (let i = 0; i < n; i++) batch.add(i, 1, 0, 0.4, 0.5, 0.6, '#924051', 1, 0, 0)
  batch.upload()
  assert.equal(
    batch.group.children.reduce((sum, m) => sum + m.count, 0),
    n,
  )
}
batch.dispose()

const base = realm('Riverfall', names)
base.units = []
const used = new Set([...base.buildings, ...Object.values(base.forts).flatMap(cottages)].map(key))
for (const [i, v] of base.v.entries()) {
  let cells
  for (let x = -20; x < 21 && !cells; x++)
    for (let z = -10; z < 15; z++) {
      const plan = layout('Kingdom', { x: x * 33, z: z * 33 }, false).cells
      if (plan.every((b) => !used.has(key(b)) && !base.domains[lot(b)] && level(base, b) === 1)) {
        cells = plan
        break
      }
    }
  assert(cells)
  let houses = 0
  for (const t of cells) {
    const kind = t.kind === 'House' && houses++ < 27 ? 'Barracks' : t.kind
    base.land[lot(t)] = i
    base.buildings.push({
      ...t,
      kind,
      tier: kind === 'Barracks' || kind === 'House' ? 3 : 1,
      owner: i,
      hp: 100,
      open: kind === 'Gate',
    })
    used.add(key(t))
  }
  v.residents = 2600
  assert(army(base, i).cap >= 500)
}
const fort = Object.values(base.forts).find((f) => f.name === 'Solenne Empire')
assert(fort)
const parity = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)))
const snapshot = () => structuredClone(base)
function deploy(mode) {
  const w = snapshot()
  const siege = mode === 'siege'
  if (siege) w.forts[fort.id].court.ties = names.map(() => 'Hostile')
  for (const [i, v] of w.v.entries()) {
    v.relations = names.map((_, j) => (mode === 'battle' && i < 2 !== j < 2 ? 'Hostile' : 'Neutral'))
    let slot = 0
    for (let j = 0; j < 500; j++) {
      let x, z
      do {
        const k = slot++
        x = (siege ? fort.x : -52) + (i % 2 ? 1 : -1) * (0.75 + 1.26 * (k % 25))
        z = (siege ? fort.z + 56 : 66) + (i < 2 ? -1 : 1) * (2.6 + 1.26 * Math.floor(k / 25))
        assert(k < 10000)
      } while (used.has(key({ x: snap(x), z: snap(z) })) || level(w, { x, z }) < 0.45)
      const role =
        j % 40 === 39
          ? 'Cannon'
          : j % 40 === 19
            ? 'Catapult'
            : j % 5 === 4
              ? 'Archer'
              : j % 5 === 3
                ? 'Pikeman'
                : 'Guard'
      const target = siege ? { x: fort.x, z: fort.z } : { x, z: 66 + (i < 2 ? 5 : -5) }
      w.units.push({
        owner: i,
        id: ++w.uid,
        role,
        hp: troops[role].hp,
        x,
        z,
        order: 'March',
        target,
        enemy: -1,
      })
    }
  }
  return w
}

for (const mode of ['battle', 'siege', 'march']) {
  const w = deploy(mode)
  assert.equal(w.units.length, 2000)
  if (mode === 'march') for (let i = 0; i < 4; i++) act(w, i, { type: 'march', x: fort.x, z: fort.z })
  let copy = structuredClone(w.units)
  const times = []
  for (let n = 0; n < 30; n++) {
    const start = performance.now()
    step(w)
    times.push(performance.now() - start)
    const display = n % 5 !== 4
    const delta = changes(roster(copy, false), roster(w.units, display), display)
    copy = applyChanges(copy, JSON.parse(JSON.stringify(delta)))
    assert.equal(copy.length, w.units.length)
    if (!display) parity(copy, w.units)
    else assert(copy.every((u, i) => distance(u, w.units[i]) < 0.006))
  }
  assert(w.units.every((u) => Number.isFinite(u.x + u.z)))
  if (mode === 'battle') assert(w.units.length < 2000)
  const sorted = times.slice().sort((a, b) => a - b)
  console.log(mode, {
    start: 2000,
    remaining: w.units.length,
    meanMs: Math.round(times.reduce((a, b) => a + b) / times.length),
    p95Ms: Math.round(sorted[28]),
    overBudget: times.filter((n) => n > 200).length,
  })
}

// Force one peer to skip updates and then catch up on its own baseline.
const world = deploy('battle')
function peer() {
  const messages = []
  const c = {
    open: true,
    dataChannel: { bufferedAmount: 0 },
    send: (packet) => messages.shift()(packet),
    receive: () => new Promise((resolve) => messages.push(resolve)).then(unpack),
    close: () => assert.fail('Unexpected disconnect'),
  }
  enableDeltas(c)
  return c
}
const a = peer(),
  b = peer()
const send = (motion = false) => replicate([a, b], world, {}, true, false, motion)
send()
const [{ w: left }, { w: right }] = await Promise.all([a.receive(), b.receive()])
b.dataChannel.bufferedAmount = 500000
for (let i = 0; i < 4; i++) {
  step(world)
  send(true)
  const packet = await a.receive()
  left.units = applyChanges(left.units, packet.delta)
  animate(left, packet)
  assert.equal(left.bolts.length, world.bolts.length)
}
b.dataChannel.bufferedAmount = 0
step(world)
send()
const packets = await Promise.all([a.receive(), b.receive()])
for (const [packet, local] of [
  [packets[0], left],
  [packets[1], right],
]) {
  parity(applyChanges(local.units, packet.w.delta), world.units)
}
console.log('PASS formation, batches, battle, siege, march and independent guest recovery')
