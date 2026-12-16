import { distance, level, key, mapSeed, rng, type Point, type World } from './world.ts'
import { sovereign, isRemote, buffer, onTradeRoad, radiusOfProtection } from './realms.ts'
import { geography } from './geography.ts'

export const width = 73,
  height = 53
export const at = (x: number, z: number) => ({ x: (x - 36) * 33, z: (z - 24) * 33 })
export function siteReason(w: World, i: number, p: Point) {
  if (Math.abs(p.x) > 1188 || Math.abs(p.z - 66) > 858) return 'Beyond the founding map'
  const g = geography(mapSeed(w))
  if (level(w, p) < 0.4)
    return g.coast(p.x, p.z) < 1 ? 'Sea · choose dry ground' : 'River · choose dry ground'
  if (w.v.some((v, j) => j !== i && distance(v, p) < 99)) return 'Leave 99 m between keeps'
  const court = sovereign(w, p)
  if (court?.crown && court.crown.rank >= 4) return court.name + ' · occupied'
  for (const f of Object.values(w.forts)) {
    if ((f.crown?.rank ?? 0) >= 4 && distance(f, p) < Math.max(110, buffer(w, p)))
      return 'Too close to ' + f.name
    if (f.foundingCity && distance(f, p) < buffer(w, p)) return 'Settled region'
  }
  if (!g.flat(p.x, p.z, 12, 3))
    return g.bank(p.x, p.z) < 22 ? 'Move inland to fit your village' : 'Choose level ground'
  return ''
}
export function bySea(w: World, p: Point) {
  const g = geography(mapSeed(w))
  for (let d = 0; d < 12; d++) {
    const a = (d * Math.PI) / 6
    if (
      g.coast(p.x + 44 * Math.cos(a), p.z + 44 * Math.sin(a)) < 0 &&
      g.coast(p.x + 55 * Math.cos(a), p.z + 55 * Math.sin(a)) < 0
    )
      return true
  }
  return false
}
export function suggestion(w: World, i: number, band: number) {
  const fallback = { x: w.v[i].x, z: w.v[i].z }
  const side = i % 2 === 0 ? -1 : 1,
    sign = i >= 2 ? 1 : -1
  const target = { x: side * [66, 396, 957, 759][band], z: 66 + sign * [66, 396, 594, 429][band] }
  const r = rng(w.seed + ' sites', i, band)
  const powers = Object.values(w.forts).filter((f) => (f.crown?.rank ?? 0) >= 4)
  const g = geography(mapSeed(w))
  let best = Infinity,
    pick = fallback
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const p = at(x, y)
      if (band === 0 && !onTradeRoad(p)) continue
      if (band === 1 && (onTradeRoad(p) || isRemote(p))) continue
      if (band === 2 && (!isRemote(p) || powers.some((f) => distance(f, p) <= radiusOfProtection))) continue
      const score = distance(target, p) + (band ? r() * 225 : 0)
      if (score >= best || w.domains?.[key(p)] !== undefined || g.height(p.x, p.z) !== 1) continue
      if (band === 3 && !bySea(w, p)) continue
      if (siteReason(w, i, p)) continue
      best = score
      pick = p
    }
  return pick
}
