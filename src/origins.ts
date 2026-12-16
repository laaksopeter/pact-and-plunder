import { distance, level, key, type Point, type World } from './world.ts'
import { sovereign, capitals } from './realms.ts'

export const width = 73,
  height = 53
export const at = (x: number, z: number) => ({ x: (x - 36) * 33, z: (z - 24) * 33 })
export function siteReason(w: World, i: number, p: Point) {
  if (Math.abs(p.x) > 1188 || Math.abs(p.z - 66) > 858) return 'Beyond the founding map'
  if (!p.x) return 'River · choose dry ground'
  const edge = Math.max(Math.abs(p.x), Math.abs(p.z - 66))
  if (edge > 495 && edge < 726) return 'Mountain belt · choose level ground'
  if (w.v.some((v, j) => j !== i && distance(v, p) < 99)) return 'Leave 99 m between keeps'
  const court = sovereign(w, p)
  if (court?.crown && court.crown.rank >= 4) return court.name + ' · occupied'
  const strong = Object.values(w.forts).find((f) => f.crown && f.crown.rank >= 4 && distance(f, p) < 110)
  if (strong) return 'Too close to ' + strong.name
  // The two established city capitals are permanent even before scouts discover them.
  for (const [x, z, rank] of capitals)
    if (rank < 4 && distance({ x: x * 33, z: z * 33 }, p) < 90) return 'Settled region'
  if (level(w, p) < 0.8) return 'Choose dry ground'
  return ''
}
export function suggestion(w: World, i: number, band: number) {
  const x = (i % 2 === 0 ? -1 : 1) * [2, 12, 29][band],
    z = i >= 2 ? 1 : -1
  const start = { x: x * 33, z: 66 + z * [2, 12, 18][band] * 33 }
  for (let k = 0; k < 12; k++) {
    for (let a = -k; a <= k; a++)
      for (let b = -k; b <= k; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== k) continue
        const p = { x: start.x + a * 33, z: start.z + b * 33 }
        if (!siteReason(w, i, p) && w.domains?.[key(p)] === undefined) return p
      }
  }
  return { x: w.v[i].x, z: w.v[i].z }
}
