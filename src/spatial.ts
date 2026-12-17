import type { Point, Unit } from './world.ts'

// Pair coordinates exactly in the normal map range. Distant expeditions can still
// use the full range allowed by old saves without aliasing another cell.
export function cell(x: number, z: number) {
  return Math.abs(x) < 32768 && Math.abs(z) < 32768 ? x * 65536 + z : x + ',' + z
}

const size = 5
const bucket = (u: Point) => cell(Math.floor(u.x / size), Math.floor(u.z / size))

// The simulation resolves fighters in roster order. Bin roster indices, not IDs,
// so tied targets and the first body struck are independent of grid boundaries.
export class Formation {
  private bins = new Map<number | string, { list: number[]; mask: number }>()
  private owners = 0
  private xs: Float64Array
  private zs: Float64Array
  private units: Unit[]
  constructor(units: Unit[]) {
    this.units = units
    this.xs = new Float64Array(units.length)
    this.zs = new Float64Array(units.length)
    this.rebuild()
  }

  private insert(key: number | string, index: number) {
    const bin = this.bins.get(key),
      mask = 1 << (this.units[index].owner + 1)
    this.owners |= mask
    if (bin) {
      bin.list.push(index)
      bin.mask |= mask
    } else this.bins.set(key, { list: [index], mask })
  }

  rebuild() {
    this.owners = 0
    this.bins.clear()
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i]
      this.xs[i] = u.x
      this.zs[i] = u.z
      this.insert(bucket(u), i)
    }
  }

  moved(i: number, x: number, z: number) {
    const old = cell(Math.floor(x / size), Math.floor(z / size)),
      next = bucket(this.units[i])
    this.xs[i] = this.units[i].x
    this.zs[i] = this.units[i].z
    if (old === next) return
    const list = this.bins.get(old)!.list
    list.splice(list.indexOf(i), 1)
    this.insert(next, i)
  }

  find(p: Point, radius: number, accept: (u: Unit) => boolean, first = false, inclusive = false, mask = -1) {
    if (!(this.owners & mask)) return
    let best = radius * radius,
      index = this.units.length
    const px = p.x,
      pz = p.z
    const x1 = Math.floor((p.x + radius) / size),
      z1 = Math.floor((p.z + radius) / size)
    for (let x = Math.floor((p.x - radius) / size); x <= x1; x++) {
      for (let z = Math.floor((p.z - radius) / size); z <= z1; z++) {
        const bin = this.bins.get(cell(x, z))
        if (!bin || !(bin.mask & mask)) continue
        for (const i of bin.list) {
          if (first && i >= index) continue
          const dx = px - this.xs[i],
            dz = pz - this.zs[i],
            d = dx * dx + dz * dz
          if (
            d > best ||
            (d === best && ((!inclusive && (first || index === this.units.length)) || i >= index))
          )
            continue
          if (!accept(this.units[i])) continue
          index = i
          if (!first) best = d
        }
      }
    }
    return this.units[index] as Unit | undefined
  }
}
