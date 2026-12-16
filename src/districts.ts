import { connectRamparts, tower } from './ramparts.ts'
import { geography, coastPoint } from './geography.ts'
import { type Fort, type Building, type Kind, type Point, decode, key, lot, rng } from './world.ts'

// Deterministic scenery, shared by the renderer, physics, and the grid used for pathfinding.
// Saves and peer updates carry borders and census figures instead of thousands of houses.
const cache = new WeakMap<Fort, { stamp: string; sites: Building[] }>()
export function radius(f: Fort) {
  return [9, 14, 15, 24, 33, 42][f.crown?.rank ?? 0]
}
export function districts(f: Fort, stores: Building[]) {
  const c = f.crown!,
    size = radius(f) / 3,
    stamp = c.rank + ';' + c.plots.join('|') + ';' + Math.floor(f.court.pop / 100)
  const old = cache.get(f)
  if (old?.stamp === stamp) return old.sites
  const sites = stores.slice()
  const random = rng('quarters', f.x, f.z)
  const plots = new Set(c.plots)
  function add(p: Point, kind: Kind, tier = 1, turn = false) {
    if (
      !plots.has(lot(p)) ||
      (f.terrainKey ? geography(f.terrainKey).height(p.x, p.z) !== 1 : Math.abs(p.x) < 5)
    )
      return
    sites.push({
      x: p.x,
      z: p.z,
      kind,
      owner: -1,
      tier,
      hp: kind === 'Wall' || tower(kind) ? (f.breaches?.[key(p)] ?? 100) : 100,
      district: f.id,
      scenery: true,
      turn,
      open: kind === 'Gate',
    })
  }
  const boulevard = f.x > 0 ? 5 : 4
  for (let dx = -size; dx <= size; dx++)
    for (let dz = -size; dz <= size; dz++) {
      const x = Math.abs(dx),
        z = Math.abs(dz),
        d = Math.max(x, z)
      if (d < 2 || (x === 2 && dx === -2 * dz)) continue
      const p = { x: f.x + dx * 3, z: f.z + dz * 3 }
      if (d === size) {
        add(
          p,
          !dx || !dz ? 'Gate' : x === z || ((x + z) % 5 === 0 && x > 1 && z > 1) ? 'Watchtower' : 'Wall',
          2,
          x === size,
        )
      } else if (dx % boulevard === 0 || dz % 4 === 0 || d === size - 1 || d === 2 || (f.x > 0 && d === 7)) {
        add(p, 'Road')
      } else {
        const roll = random()
        if (d >= size - 3 && roll < 0.32) add(p, 'Farm')
        else if (roll < 0.09) add(p, 'Market')
        else if (roll < 0.12) add(p, 'Well')
        else if (roll < 0.17) add(p, 'Workshop')
        else if (roll < 0.205) add(p, 'Hall')
        else if (roll < 0.78 + Math.min(0.2, Math.floor(f.court.pop / 100) * 0.006))
          add(p, 'House', 1 + Math.floor(random() * (c.rank > 2 ? 3 : 2)))
      }
    }
  for (const k of c.posts) {
    const p = decode(k)
    if (Math.max(Math.abs(p.x - f.x), Math.abs(p.z - f.z)) < radius(f) + 12) continue
    add(p, 'Outpost')
    for (let i = -3; i <= 3; i++)
      for (let j = -1; j <= 1; j++) {
        if (!i && !j) continue
        add(
          { x: p.x + i * 3, z: p.z + j * 3 },
          !j ? 'Road' : i === 3 ? 'Farm' : i === -3 ? 'Workshop' : i === 0 && j < 0 ? 'Watchtower' : 'House',
          1,
        )
      }
  }
  if (c.port) {
    const p = decode(c.port)
    if (f.terrainKey) {
      const q = coastPoint(f.terrainKey, p)
      if (q)
        for (const [dx, dz] of [
          [-3, 0],
          [3, 0],
          [0, -3],
          [0, 3],
        ]) {
          const bank = { x: q.x + dx, z: q.z + dz }
          if (
            lot(bank) === c.port &&
            geography(f.terrainKey).height(bank.x, bank.z) === 1 &&
            !sites.some((t) => t.x === bank.x && t.z === bank.z)
          ) {
            add(bank, 'Harbor')
            break
          }
        }
    } else add({ x: Math.sign(f.x) * 6, z: p.z }, 'Harbor')
  }
  connectRamparts(sites)
  cache.set(f, { stamp, sites })
  return sites
}
