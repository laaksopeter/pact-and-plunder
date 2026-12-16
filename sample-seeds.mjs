import assert from 'node:assert/strict'
import { realm, names, stats, tick } from './src/world.ts'
import { resources } from './src/economy.ts'
import { writeFileSync } from 'node:fs'
const trials = []
for (const seed of [
  'Riverfall',
  'Eastwatch',
  'Mountains',
  'Northwind',
  'Stone',
  'Briar',
  'Winter',
  'Willow',
  'Kings',
  'Salt',
  'Fen',
  'Green',
]) {
  const w = realm(seed, names)
  const attacks = new Map(),
    clashes = new Set()
  for (let t = 0; t < 360; t++) {
    tick(w)
    // A court may recover from a shortage and change temperament after declaring war.
    for (const f of Object.values(w.forts))
      if (f.court.ties.includes('Hostile') && !attacks.has(f.id)) attacks.set(f.id, f.court.nature)
    for (const u of w.units) if (u.state === 'Fight') clashes.add(t)
  }
  const byNature = [...attacks.values()]
  const towns = w.v.map((v, i) => ({
    name: v.name,
    biome: resources(w, v).area,
    residents: stats(w, i).pop,
    gold: v.gold,
    hungry: v.stock.hungry,
    guards: w.units.filter((u) => u.owner === i).length,
    keep: w.buildings.find((b) => b.kind === 'Keep' && b.owner === i).hp,
  }))
  trials.push({ seed, byNature, clashSeconds: clashes.size, towns })
}
const flat = trials.flatMap((t) => t.towns)
const counts = {}
for (const role of trials.flatMap((t) => t.byNature)) counts[role] = (counts[role] || 0) + 1
console.log({
  seeds: trials.length,
  attackingLeaders: counts,
  seats: flat.length,
  hungry: flat.filter((t) => t.hungry).length,
  wiped: flat.filter((t) => !t.keep).length,
  guardsLeft: flat.reduce((n, t) => n + t.guards, 0),
  minGold: Math.min(...flat.map((t) => t.gold)),
})
assert(flat.filter((t) => !t.keep).length <= 4)
assert(counts.Warlike > counts.Guarded && !counts.Hospitable && !counts.Mercantile)
writeFileSync('openings.json', JSON.stringify(trials, null, 2))
