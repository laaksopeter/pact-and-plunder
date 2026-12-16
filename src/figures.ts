import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const palette = new Map<string, T.Color>()
const capacity = 4096

// Instanced meshes cannot grow in place. Add reusable pages on demand so a
// crowded formation never takes the last slot from a hero or a projectile.
export class FigureBatch {
  private pages: T.InstancedMesh[] = []
  private geometry: T.BufferGeometry
  private material: T.Material
  group = new T.Group()
  count = 0

  constructor(detailed: boolean) {
    this.geometry = detailed ? new RoundedBoxGeometry(1, 1, 1, 1, 0.21) : new T.BoxGeometry()
    this.material = detailed ? new T.MeshStandardMaterial({ flatShading: true }) : new T.MeshLambertMaterial()
  }

  add(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    tint: string,
    cs: number,
    sn: number,
    tilt: number,
  ) {
    const page = Math.floor(this.count / capacity),
      i = this.count++ % capacity
    let m = this.pages[page]
    if (!m) {
      m = new T.InstancedMesh(this.geometry, this.material, capacity)
      m.frustumCulled = false
      m.receiveShadow = true
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
        T.DynamicDrawUsage,
      )
      this.group.add(m)
      this.pages.push(m)
    }
    // Yaw then pitch, written directly to the instance buffer. All rigid
    // parts of a figure reuse one pair of yaw values.
    const a = m.instanceMatrix.array,
      j = i * 16
    const c = tilt ? Math.cos(tilt) : 1,
      s = tilt ? Math.sin(tilt) : 0
    a[j] = cs * width
    a[j + 1] = 0
    a[j + 2] = -sn * width
    a[j + 4] = sn * s * height
    a[j + 5] = c * height
    a[j + 6] = cs * s * height
    a[j + 8] = sn * c * depth
    a[j + 9] = -s * depth
    a[j + 10] = cs * c * depth
    a[j + 12] = x
    a[j + 13] = y
    a[j + 14] = z
    let color = palette.get(tint)
    if (!color) {
      color = new T.Color(tint)
      palette.set(tint, color)
    }
    m.setColorAt(i, color)
  }

  upload() {
    for (let i = 0; i < this.pages.length; i++) {
      const m = this.pages[i]
      m.count = Math.max(0, Math.min(capacity, this.count - i * capacity))
      m.visible = !!m.count
      if (!m.count) continue
      for (const attr of [m.instanceMatrix, m.instanceColor!]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, m.count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }

  dispose() {
    for (const mesh of this.pages) mesh.dispose()
    this.geometry.dispose()
    this.material.dispose()
  }
}
