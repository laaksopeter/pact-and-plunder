import { geography, tidal } from './geography'
import { terrain } from './world'

// The three maps use different extents, but sample the same shore and channel equations as the 3D mesh.
export function waterSheet(
  seed: string,
  cx: number,
  cz: number,
  spanX: number,
  spanZ: number,
  pixels: number,
) {
  const layer = document.createElement('canvas')
  layer.width = pixels
  layer.height = Math.round((pixels * spanZ) / spanX)
  const ctx = layer.getContext('2d')!
  const img = ctx.createImageData(layer.width, layer.height)
  const g = tidal(seed) ? geography(seed) : null
  const step = spanX / pixels
  for (let row = 0; row < layer.height; row++) {
    const z = cz + ((row + 0.5) / layer.height - 0.5) * spanZ
    for (let col = 0; col < pixels; col++) {
      const x = cx + ((col + 0.5) / pixels - 0.5) * spanX
      const sea = g ? g.coast(x, z) : Infinity
      const river = g ? g.riverBank(x, z) : terrain(seed, x, z)
      const d = Math.min(sea, river)
      if (d > Math.max(3, step * 0.44)) continue
      const i = (col + row * pixels) * 4
      if (d > 0.4) {
        img.data[i] = 240
        img.data[i + 1] = 217
        img.data[i + 2] = 158
        img.data[i + 3] = sea < river ? 172 : 75
      } else if (river < sea) {
        img.data[i] = 90
        img.data[i + 1] = 182
        img.data[i + 2] = 215
        img.data[i + 3] = 250
      } else {
        const shallow = Math.exp(d / 36)
        const ripple = 2 * Math.sin(0.038 * x + Math.sin(z * 0.053)) + 3 * Math.sin(z * 0.082 + x * 0.032)
        const white = d > -4 ? 43 : 0
        img.data[i] = 18 + 54 * shallow + ripple + white
        img.data[i + 1] = 62 + 111 * shallow + ripple + white
        img.data[i + 2] = 88 + 95 * shallow + ripple + white
        img.data[i + 3] = 255
      }
    }
  }
  ctx.putImageData(img, 0, 0)
  return layer
}
