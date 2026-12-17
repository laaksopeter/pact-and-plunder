import { tower, wall } from './ramparts.ts'
import { cell } from './spatial.ts'
import type { Building, Point } from './world.ts'

const sector = (x: number, z: number) => cell(Math.floor(x / 30), Math.floor(z / 30))

// The pathfinder, shortcuts, spawn points and collision pushes must agree about
// water. Keep references to live buildings so damage or repairs take effect immediately.
export class Ground extends Map<number | string, Building> {
  private ramparts = new Set<number | string>()
  private interior = new Map<number | string, boolean>()
  height: (x: number, z: number) => number
  bridges: Building[] = []

  constructor(sites: Building[], height: (x: number, z: number) => number) {
    super()
    this.height = height
    for (const b of sites) {
      this.set(cell(b.x, b.z), b)
      if (b.kind === 'Bridge' || b.kind === 'Drawbridge') this.bridges.push(b)
      if (!wall(b) && !tower(b.kind)) continue
      // A 24 m shot (including the width of the rampart) cannot reach
      // past the eight adjacent 30 m sectors.
      for (let x = -30; x <= 30; x += 30)
        for (let z = -30; z <= 30; z += 30) this.ramparts.add(sector(b.x + x, b.z + z))
    }
  }

  inSiegeRange(p: Point) {
    return this.ramparts.has(sector(p.x, p.z))
  }

  passable(b: Building | undefined, height: number) {
    if (b?.kind === 'Bridge' || b?.kind === 'Drawbridge')
      return !b.planned && b.hp > 0 && (b.kind === 'Bridge' || !!b.open)
    if (b && !b.planned && (b.kind === 'Moat' || b.kind === 'Canal')) return false
    return height >= 0.4
  }

  land(x: number, z: number) {
    const cx = Math.round(x / 3) * 3,
      cz = Math.round(z / 3) * 3
    const id = cell(cx, cz),
      b = this.get(id)
    if (!this.passable(b, this.height(cx, cz))) return false
    if (b && !b.planned && (b.kind === 'Bridge' || b.kind === 'Drawbridge')) return true
    // Off-grid positions at the shore also have to clear the actual waterline.
    let inland = this.interior.get(id)
    if (inland === undefined) {
      inland =
        this.height(cx, cz) >= 1 &&
        this.height(cx - 3, cz) >= 1 &&
        this.height(cx + 3, cz) >= 1 &&
        this.height(cx, cz - 3) >= 1 &&
        this.height(cx, cz + 3) >= 1
      this.interior.set(id, inland)
    }
    return inland || this.height(x, z) >= 0
  }

  crossing(a: Point, b: Point) {
    const dx = b.x - a.x,
      dz = b.z - a.z
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.5)
    for (let i = 1; i < steps; i++)
      if (!this.land(a.x + (dx * i) / steps, a.z + (dz * i) / steps)) return false
    return this.land(b.x, b.z)
  }
}
