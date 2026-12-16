import type { Building } from './world.ts'

export const tower = (kind: string) => kind === 'Watchtower' || kind === 'Guard Tower'
export const wall = (b: Building) => b.kind === 'Wall' || b.kind === 'Gate'
export const masonry = (b: Building) => b.kind === 'Wall' || (tower(b.kind) && !!b.links)
export const directions = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

// Each tower owns the last metre of every connecting wall. Use the same arms for
// the mesh, hero colliders and simulation. Never span a gap or close a gateway.
export function connectRamparts(sites: Building[]) {
  const map = new Map<string, Building>()
  for (const b of sites) {
    if (!wall(b) && !tower(b.kind)) continue
    if (b.kind === 'Wall') b.corner = false
    if (tower(b.kind)) b.links = 0
    if (b.hp && !b.planned) map.set(b.x + ',' + b.z, b)
  }
  // A gate in a continuous parapet should face across its span, even when
  // the player placed the gate before dragging a wall through it.
  for (const b of map.values()) {
    if (b.kind !== 'Gate') continue
    const [e, w, s, n] = directions.map(([dx, dz]) => {
      const t = map.get(b.x + dx * 3 + ',' + (b.z + dz * 3))
      return !!t && t.owner === b.owner && t.district === b.district && t.kind !== 'Gate'
    })
    if ((e && w) !== (s && n)) b.turn = s && n
  }
  function neighbor(b: Building, dx: number, dz: number) {
    const n = map.get(b.x + dx * 3 + ',' + (b.z + dz * 3))
    if (!n || n.owner !== b.owner || n.district !== b.district) return
    if (n.kind === 'Gate' && !!n.turn !== !!dz) return
    return n
  }
  for (const b of map.values()) {
    if (b.kind !== 'Wall') continue
    const x = neighbor(b, 1, 0) || neighbor(b, -1, 0)
    const z = neighbor(b, 0, 1) || neighbor(b, 0, -1)
    b.corner = !!x && !!z
    if (!b.corner && directions.some(([dx, dz]) => tower(neighbor(b, dx, dz)?.kind ?? ''))) b.turn = !!z
  }
  for (const b of map.values()) {
    if (!tower(b.kind)) continue
    for (const [i, [dx, dz]] of directions.entries()) {
      const n = neighbor(b, dx, dz)
      if (!n) continue
      b.links = (b.links ?? 0) | (1 << i)
    }
  }
}
