import { realm, act, tick, defenders, distance } from './src/world.ts'
// Controlled comparison. Fund a veteran company on a fresh map and time the
// march, the first mobilization and the fall of the capital separately.
const [name = 'Dawnmere', size = '80', duration = '900', deployment = 'home'] = process.argv.slice(2)
const w = realm('Riverfall', ['Hawthorn']),
  v = w.v[0]
const f = Object.values(w.forts).find((t) => t.name.startsWith(name + ' '))
const call = (type, params = {}) => act(w, 0, { type, ...params })
const n = Number(size)
if (
  !f ||
  !Number.isInteger(n) ||
  n < 3 ||
  n > 200 ||
  !Number.isInteger(Number(duration)) ||
  Number(duration) < 1 ||
  !['gate', 'home'].includes(deployment)
)
  throw Error('Choose a Riverfall capital, 3–200 soldiers, a positive duration and home or gate')
Object.assign(v, { gold: 500000, wood: 20000, residents: 5 * n })
v.stock.stone = 10000
v.stock.food = 10000
for (let i = 0; i < Math.ceil((n - 8) / 18); i++) {
  const p = { x: v.x - 15 + (i % 11) * 3, z: v.z - 15 + Math.floor(i / 11) * 3 }
  call('build', { value: 'Barracks', ...p })
  call('barracks', p)
  call('barracks', p)
}
for (let k = 3; k < n; k++) call('recruit', { value: k % 3 ? 'Pikeman' : 'Cannon' })
if (w.units.length !== n) throw Error('Check staging')
if (deployment === 'gate')
  w.units.forEach((u, j) => {
    u.x = f.x + ((j % 8) - 4) * 0.75
    u.z = f.z + 46 + Math.floor(j / 8)
  })
f.court.ties[0] = 'Neutral'
let reinforcements = 0
const initial = {
  n,
  capital: f.name,
  army: defenders(f),
  hp: f.hp,
  distance: Math.round(distance(v, f)),
  deployment,
}
call('march', { x: f.x, z: f.z })
let contact = null,
  breach = null
const report = () => {
  const units = w.units.filter((u) => u.owner === 0)
  return {
    time: w.time,
    reinforcements,
    contact,
    breach,
    left: units.length,
    reserve: defenders(f),
    hp: f.hp,
    status: f.status,
    closest: Math.round(Math.min(...units.map((u) => distance(f, u)))),
  }
}
console.log(JSON.stringify(initial))
for (let i = 0; i < Number(duration) && f.status === 'Active'; i++) {
  if (i > 0 && i % 150 === 0 && process.env.RESUPPLY) {
    const left = w.units.filter((u) => u.owner === 0).length
    for (let k = left; k < n; k++) {
      call('recruit', { value: k % 3 ? 'Pikeman' : 'Cannon' })
    }
    reinforcements += w.units.filter((u) => u.owner === 0).length - left
    call('march', { x: f.x, z: f.z })
  }
  tick(w)
  if (f.mustered && !contact) contact = w.time
  if (!defenders(f) && !breach) breach = w.time
  if (w.time % 60 === 0) console.log(JSON.stringify(report()))
  if (!process.env.RESUPPLY && !w.units.some((u) => u.owner === 0 && u.order === 'March')) break
}
console.log(JSON.stringify({ ...initial, ...report() }))
