import { directions, tower } from './ramparts'
import { geography, tidal } from './geography'
import { sentries } from './crowd'
import { known } from './frontier'
import { region } from './economy'
import * as T from 'three'
import { lot, cottages, defenders, rng, terrain, mapSeed, colors, type World, type Point } from './world'
const stone = '#bfa991',
  slate = '#283e52',
  dark = '#443131',
  wood = '#835037',
  gold = '#ffbf51',
  red = '#b53122'
// Sample world coordinates so the ripples continue across bends and tile boundaries.
export const tide = { value: 0 }
const mats = new Map<string, T.MeshStandardMaterial>()
function material(key: string) {
  if (!mats.has(key)) {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const ctx = c.getContext('2d')!,
      r = rng('grain', 0, 0)
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 64, 64)
    for (let i = 0; i < 800; i++) {
      ctx.fillStyle = 'rgba(40,26,15,' + r() * 0.16 + ')'
      ctx.fillRect(r() * 64, r() * 64, 3, 2)
    }
    const map = new T.CanvasTexture(c)
    mats.set(
      key,
      new T.MeshStandardMaterial({
        transparent: key === 'shadow',
        opacity: key === 'shadow' ? 0.32 : 1,
        depthWrite: key !== 'shadow',
        flatShading: true,
        roughness: key === 'water' ? 0.36 : 0.96,
        map: key === 'water' ? null : map,
        emissive: key === 'lit' ? '#ff9423' : '#000',
        emissiveIntensity: 1.4,
      }),
    )
    if (key === 'water')
      mats.get(key)!.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = tide
        shader.vertexShader =
          'varying vec2 vFlow;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n vFlow=(modelMatrix*instanceMatrix*vec4(position,1.)).xz;',
          )
        shader.fragmentShader =
          'uniform float uTime; varying vec2 vFlow;\n' +
          shader.fragmentShader.replace(
            '#include <color_fragment>',
            `
        #include <color_fragment>
        vec2 uvW = vFlow * vec2(2.9, 7.8);
        float roll = sin(uvW.x + sin(uvW.y*0.68) + uTime * 0.73);
        float wave = cos(uvW.y + 0.67 * roll + uTime) + 0.44 * sin(uvW.x * 1.6 - uvW.y * 0.65 - uTime * 1.1);
        float sheen = smoothstep(1.23,1.44,wave) * smoothstep(-0.16,0.7,roll);
        diffuseColor.rgb *= 1.0 + 0.08 * roll + 0.1 * wave;
        diffuseColor.rgb += vec3(0.21,0.35,0.31)*sheen;
      `,
          )
      }
  }
  return mats.get(key)!
}
const shapes = {
  water: new T.BoxGeometry(),
  shadow: new T.CylinderGeometry(0.5, 0.5, 1, 9),
  box: new T.BoxGeometry(),
  lit: new T.BoxGeometry(),
  pine: new T.ConeGeometry(0.5, 1, 7),
  spire: new T.ConeGeometry(0.5, 1, 10),
  shaft: new T.CylinderGeometry(0.5, 0.5, 1, 10),
  rock: new T.DodecahedronGeometry(0.5, 0),
  roof: new T.ConeGeometry(0.707, 1, 4).rotateY(Math.PI / 4),
  wheel: new T.TorusGeometry(0.44, 0.07, 5, 10),
}
type Shape = keyof typeof shapes
const temp = new T.Object3D()
export class Batch {
  data = new Map<Shape, [T.Matrix4, T.Color, number][]>()
  add(
    key: Shape,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ry = 0,
    rz = 0,
    rx = 0,
  ) {
    if (!this.data.has(key)) this.data.set(key, [])
    temp.position.set(x, y, z)
    temp.rotation.set(rx, ry, rz)
    temp.scale.set(w, h, d)
    temp.updateMatrix()
    // Lay out a district's silhouettes first, then trim and fine details.
    // Distance changes now only change a draw count, never rebuild geometry.
    const span = Math.max(w, h, d)
    const size = span < 0.65 ? 2 : span < 1.22 || key === 'shadow' || key === 'wheel' ? 1 : 0
    this.data.get(key)!.push([temp.matrix.clone(), new T.Color(color), size])
  }
  group(sector = 0) {
    const group = new T.Group()
    // Keep each batch's bounding sphere local, so a single visible roof
    // doesn't force the renderer to draw every other district.
    for (const [key, all] of this.data) {
      const bins = new Map<number, typeof all>()
      if (!sector || all.length < 40) bins.set(0, all)
      else
        for (const item of all) {
          const e = item[0].elements
          const id = Math.floor(e[12] / sector) * 1024 + Math.floor(e[14] / sector)
          const bin = bins.get(id)
          if (bin) bin.push(item)
          else bins.set(id, [item])
        }
      for (const items of bins.values()) {
        const mesh = new T.InstancedMesh(shapes[key], material(key), items.length)
        if (sector) {
          items.sort((a, b) => a[2] - b[2])
          const first = (n: number) => {
            const i = items.findIndex((item) => item[2] >= n)
            return i < 0 ? items.length : i
          }
          mesh.userData.ranges = [items.length, first(2), first(1)]
        }
        items.forEach(([m, c], i) => {
          mesh.setMatrixAt(i, m)
          mesh.setColorAt(i, c)
        })
        if (sector && key !== 'water') mesh.layers.set(1)
        mesh.castShadow = !!sector && key !== 'shadow' && key !== 'lit' && key !== 'water'
        mesh.receiveShadow = key !== 'shadow' && key !== 'lit'
        group.add(mesh)
      }
    }
    return group
  }
  tree(x: number, y: number, z: number, h: number, n = 0) {
    this.add('shadow', '#21342e', x, y + 0.022, z, h * 0.59, 0.022, h * 0.48, 0.37)
    this.add('box', '#52372b', x, y + h * 0.25, z, h * 0.092, h * 0.5, h * 0.09)
    const palette = [
      ['#143735', '#205047', '#3a6650'],
      ['#203c39', '#315744', '#588052'],
      ['#743a1e', '#bf5a21', '#e69732'],
    ]
    if (n === 2 || Math.sin(x * 71 + z * 39) > 0.87) {
      const leaves = n === 2 ? ['#b6481c', '#d97624', '#ffb338'] : ['#3e6b43', '#62903c', '#98b645']
      for (let k = 0; k < 3; k++) {
        const dx = k === 2 ? 0 : k ? 0.17 : -0.17
        this.add(
          'rock',
          leaves[k],
          x + dx * h,
          y + h * (0.52 + 0.12 * k),
          z + dx * h * 0.38,
          h * 0.64,
          h * 0.69,
          h * 0.65,
          k,
          dx,
        )
      }
      return
    }
    const p = palette[n % 3]
    for (let k = 0; k < 3; k++)
      this.add(
        'pine',
        p[k],
        x,
        y + h * (0.44 + k * 0.19),
        z,
        h * (0.58 - k * 0.108),
        h * (0.57 - k * 0.07),
        h * (0.58 - k * 0.108),
        k * 1.7,
      )
  }
  flag(x: number, y: number, z: number, h: number, c = red) {
    this.add('shaft', dark, x, y + h / 2, z, 0.05 * h, h, 0.05 * h)
    this.add('rock', gold, x, y + h, z, 0.12 * h, 0.16 * h, 0.12 * h)
    for (let k = 0; k < 5; k++)
      this.add(
        'box',
        c,
        x + (0.09 + 0.16 * k) * h,
        y + (0.78 + 0.04 * Math.sin(k * 2)) * h,
        z + 0.06 * h * Math.sin(k),
        0.18 * h,
        h * (0.35 - 0.035 * k),
        0.04 * h,
      )
  }
  tower(x: number, y: number, z: number, h: number, w: number, c = red, cone = true) {
    const a = this.add.bind(this)
    a('shaft', stone, x, y + h / 2, z, w, h, w)
    for (const q of [0.1, 0.72, 0.94, 1])
      a(
        'shaft',
        q === 0.72 ? '#908173' : '#cdb99c',
        x,
        y + h * q,
        z,
        w * (q > 0.8 ? 1.2 : 1.07),
        w * 0.12,
        w * (q > 0.8 ? 1.2 : 1.07),
      )
    for (let i = 0; i < 10; i++) {
      const t = (i * Math.PI) / 5,
        dx = Math.sin(t) * w,
        dz = Math.cos(t) * w
      if (!cone)
        a('box', stone, x + dx * 0.5, y + h + w * 0.16, z + dz * 0.5, w * 0.21, w * 0.31, w * 0.21, t)
      if (i % 2 === 0)
        for (const q of [0.53, 0.83])
          a(
            i % 4 === 0 ? 'lit' : 'box',
            i % 4 === 0 ? gold : dark,
            x + dx * 0.49,
            y + h * q,
            z + dz * 0.49,
            w * 0.11,
            w * 0.3,
            w * 0.06,
            t,
          )
    }
    if (cone) {
      a('spire', slate, x, y + h + w * 0.77, z, w * 1.46, w * 1.57, w * 1.46)
      a('spire', '#3a5262', x, y + h + w * 1.04, z, w * 0.92, w * 1.12, w * 0.92)
      a('shaft', gold, x, y + h + w * 1.47, z, w * 0.1, w * 0.2, w * 0.1)
      this.flag(x, y + h + w * 1.54, z, w * 0.96, c)
    }
  }
  wall(x: number, y: number, z: number, l: number, h: number, turn = false) {
    for (let i = -1; i <= 1; i++) {
      const a = i === 0 ? l : l * 0.18
      this.add(
        'box',
        stone,
        x + (turn ? 0 : i * l * 0.35),
        y + h * (i ? 0.0 : 0.5) + (i ? h : 0),
        z + (turn ? i * l * 0.35 : 0),
        turn ? 0.45 : a,
        i ? 0.48 : h,
        turn ? a : 0.45,
      )
    }
    for (const q of [0.5, 0.92])
      this.add(
        'box',
        q > 0.8 ? '#dfcdb3' : '#a49485',
        x,
        y + h * q,
        z,
        turn ? 0.57 : l,
        0.13,
        turn ? l : 0.57,
      )
    for (const side of [-1, 1]) {
      const d = side * l * 0.25
      this.add(
        'box',
        '#a3907d',
        x + (turn ? 0 : d),
        y + 0.75,
        z + (turn ? d : 0),
        turn ? 0.46 : 0.48,
        0.2,
        turn ? 0.48 : 0.46,
      )
    }
    this.add('box', '#8b7c71', x, y + 0.25, z, turn ? 0.55 : l, 0.5, turn ? l : 0.55)
  }
  house(x: number, y: number, z: number, s: number, t = 1, craft = false, tiles?: string) {
    this.add('shadow', '#282522', x + s * 0.34, y + 0.057, z - s * 0.2, s * 2.69, 0.018, s * 1.9, 0.32)
    const a = this.add.bind(this),
      h = s * (1.12 + t * 0.34),
      c = t === 3 ? slate : craft ? '#733627' : (tiles ?? '#aa4324')
    a('box', t > 1 ? stone : '#edc78e', x, y + h / 2, z, 1.48 * s, h, 1.18 * s)
    for (const dx of [-0.69, 0, 0.69])
      a('box', dark, x + dx * s, y + h * 0.5, z, 0.09 * s, h, 0.09 * s + 1.17 * s)
    for (const dy of [0.08, 0.7, 0.99]) a('box', wood, x, y + h * dy, z, s * 1.54, s * 0.08, s * 1.25)
    for (const dx of [-1, 1]) {
      a('box', c, x + dx * 0.46 * s, y + h + 0.35 * s, z, 1.23 * s, 0.17 * s, 1.59 * s, 0, -dx * 0.72)
      a('lit', gold, x + dx * 0.36 * s, y + h * 0.59, z + 0.62 * s, 0.23 * s, s * 0.25, 0.06 * s)
      a('lit', gold, x + dx * 0.75 * s, y + h * 0.58, z, 0.04 * s, s * 0.26, 0.29 * s)
    }
    a('box', wood, x, y + h + 0.31 * s, z, 0.84 * s, 0.84 * s, 1.19 * s, 0, Math.PI / 4)
    a('box', dark, x, y + 0.55 * s, z + 0.65 * s, 0.52 * s, 1.1 * s, 0.08 * s)
    a('box', '#856559', x + 0.41 * s, y + h + 0.59 * s, z - 0.28 * s, 0.23 * s, 0.95 * s, 0.26 * s)
    a('box', dark, x, y + h + 0.76 * s, z, 0.15 * s, 0.14 * s, 1.68 * s)
    a('box', stone, x + 0.41 * s, y + h + 1.08 * s, z - 0.28 * s, 0.32 * s, 0.13 * s, 0.35 * s)
    a('box', gold, x + 0.16 * s, y + 0.42 * s, z + 0.7 * s, 0.056 * s, 0.06 * s, 0.05 * s)
    for (const q of [-1, 1]) {
      a('box', wood, x + q * 0.38 * s, y + h * 0.59, z + 0.66 * s, 0.035 * s, 0.28 * s, 0.045 * s)
      a('box', dark, x + q * 0.42 * s, y + h * 0.59 - 0.15 * s, z + 0.66 * s, 0.34 * s, 0.06 * s, 0.1 * s)
      a(
        'box',
        wood,
        x + q * 0.47 * s,
        y + h + 0.3 * s,
        z + 0.79 * s,
        1.23 * s,
        0.11 * s,
        0.09 * s,
        0,
        -q * 0.72,
      )
    }
    if (t === 3) this.flag(x, y + h + 0.8 * s, z, 1.2 * s)
  }
  person(x: number, y: number, z: number, c: string) {
    this.add('shadow', '#111722', x + 0.23, y + 0.064, z - 0.13, 1.31, 0.016, 0.64, 0.4)
    this.add('shaft', c, x, y + 0.58, z, 0.5, 0.66, 0.37)
    this.add('shaft', dark, x, y + 0.48, z, 0.53, 0.085, 0.4)
    this.add('box', gold, x, y + 0.48, z + 0.21, 0.11, 0.08, 0.035)
    this.add('rock', c, x, y + 1.27, z - 0.06, 0.15, 0.2, 0.31)
    for (const dx of [-1, 1]) {
      this.add('rock', '#85959b', x + dx * 0.24, y + 0.79, z, 0.25, 0.28, 0.36)
      this.add('box', dark, x + dx * 0.079, y + 1, z + 0.16, 0.036, 0.05, 0.035)
      this.add('shaft', dark, x + dx * 0.11, y + 0.1, z + 0.03, 0.19, 0.2, 0.26)
    }
    for (const dx of [-0.11, 0.11]) this.add('box', dark, x + dx, y + 0.2, z, 0.16, 0.4, 0.18)
    this.add('rock', '#df9a69', x, y + 1, z, 0.38, 0.4, 0.37)
    this.add('shaft', '#536675', x, y + 1.12, z, 0.41, 0.22, 0.41)
    this.add('box', wood, x + 0.32, y + 0.75, z, 0.044, 1.55, 0.044, 0, -0.1)
    this.add('pine', '#bcc6c8', x + 0.41, y + 1.6, z, 0.14, 0.25, 0.14)
    this.add('shaft', c, x - 0.18, y + 0.58, z + 0.22, 0.54, 0.11, 0.54, 0, 0, 1.57)
  }
  horse(x: number, y: number, z: number) {
    this.add('box', wood, x, y + 1, z, 0.65, 0.67, 1.48)
    this.add('box', dark, x, y + 1.32, z, 0.71, 0.22, 0.69)
    this.add('box', wood, x, y + 1.44, z - 0.66, 0.45, 1, 0.52, 0, 0, -0.32)
    this.add('box', wood, x, y + 1.8, z - 0.98, 0.45, 0.42, 0.78)
    this.add('box', dark, x, y + 1.56, z - 0.44, 0.32, 0.91, 0.19, 0, 0, -0.32)
    this.add('box', '#412a21', x, y + 1.76, z - 1.29, 0.46, 0.32, 0.21)
    for (const dx of [-0.17, 0.17]) {
      this.add('pine', wood, x + dx, y + 2.08, z - 0.84, 0.15, 0.3, 0.16)
      this.add('box', '#241f19', x + dx * 1.34, y + 1.9, z - 1, 0.06, 0.075, 0.09)
    }
    this.add('box', dark, x, y + 0.93, z + 0.83, 0.21, 0.88, 0.26, 0, 0, -0.32)
    for (const dx of [-0.22, 0.22])
      for (const dz of [-0.51, 0.51]) this.add('box', dark, x + dx, y + 0.4, z + dz, 0.14, 0.86, 0.16)
  }
  cart(x: number, y: number, z: number) {
    this.add('box', wood, x, y + 0.63, z, 1.6, 0.53, 0.91)
    for (const dz of [-0.54, 0.54]) {
      this.add('wheel', dark, x, y + 0.46, z + dz, 1, 1, 1)
      this.add('box', wood, x, y + 0.46, z + dz, 0.88, 0.08, 0.08)
    }
    for (let i = -1; i <= 1; i++) this.add('rock', '#dc9f4b', x + i * 0.46, y + 0.97, z, 0.63, 0.67, 0.81)
  }
}
export function sky() {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 1152
  const g = c.getContext('2d')!,
    gradient = g.createLinearGradient(0, 0, 0, c.height)
  for (const [i, k] of ['#27485f', '#759098', '#fab878', '#ffdf93', '#db9574', '#829095'].entries())
    gradient.addColorStop([0, 0.17, 0.35, 0.44, 0.57, 1][i], k)
  g.fillStyle = gradient
  g.fillRect(0, 0, c.width, c.height)
  const r = rng('cloud', 1, 0)
  for (let i = 0; i < 55; i++) {
    let x = r() * 2048,
      y = r() * 440
    g.fillStyle = y < 250 ? 'rgba(61,68,90,.22)' : 'rgba(255,222,162,.38)'
    for (let j = 0; j < 7; j++) {
      g.beginPath()
      g.ellipse(x + r() * 190, y + r() * 21, 40 + r() * 150, 5 + r() * 18, 0, 0, 7)
      g.fill()
    }
  }
  const glow = g.createRadialGradient(1030, 380, 30, 1030, 380, 490)
  glow.addColorStop(0, '#fffec4')
  glow.addColorStop(0.2, '#ffd680a0')
  glow.addColorStop(1, '#ff9c5200')
  g.fillStyle = glow
  g.fillRect(0, 0, 2048, 1152)
  g.beginPath()
  g.arc(1030, 380, 62, 0, 7)
  g.fillStyle = '#ffffd8'
  g.fill()
  for (let i = 0; i < 14; i++) {
    const x = 830 + r() * 420,
      y = 150 + r() * 170,
      s = r() * 15 + 4
    g.strokeStyle = '#473b38'
    g.lineWidth = 2.6
    g.beginPath()
    g.moveTo(x - s, y - s * 0.4)
    g.quadraticCurveTo(x - 3, y - 5, x, y + 3)
    g.quadraticCurveTo(x + 3, y - 5, x + s, y - s * 0.61)
    g.stroke()
  }
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  return t
}
export function vista() {
  const b = new Batch(),
    r = rng('Pact', 4, 3)
  for (let i = 0; i < 62; i++) {
    const x = r() * 165 - 80,
      z = -34 - r() * 39,
      h = 9 + r() * 15 - Math.max(0, 10 - Math.abs(x) * 0.7)
    b.add('pine', i % 2 ? '#69617a' : '#53667a', x, -5, z, 15 + r() * 35, 2 * h, 30)
    if (h > 16) b.add('pine', '#efc6aa', x, h * 0.8 - 5, z, 6, h * 0.42, 6)
  }
  for (let i = 0; i < 170; i++) {
    const x = r() * 100 - 50,
      z = -20 - r() * 11,
      y = 1 + Math.sin(x * 0.22) * 1.3 + r() * 1.5
    b.add('rock', '#375353', x, -1, z, 11, 2 * y + 2, 9)
    b.tree(x, y - 0.8, z, 1 + r() * 4)
  }
  function island(x: number, z: number, l: number, h: number, d: number) {
    b.add('rock', '#63564b', x, -2, z, l * 1.1, 2 * h + 4, d * 1.08)
    b.add('shaft', '#798044', x, h - 0.34, z, l, 0.7, d)
    for (let i = 0; i < 40; i++) {
      const t = i * 0.157,
        dx = Math.sin(t) * 0.48 * l,
        dz = Math.cos(t) * 0.48 * d,
        w = r() * 2 + 1
      b.add(
        'rock',
        i % 2 ? '#786857' : '#514b49',
        x + dx,
        h * 0.28 - 1,
        z + dz,
        w + 1,
        h * 1.28 + r() * 2,
        w + 1,
        t,
      )
      if (i % 3 === 0 && !(x === 9 && dz > 3 && Math.abs(dx) < 3))
        b.tree(x + dx, h - 0.74, z + dz, r() * 2.4 + 2, i % 2)
    }
  }
  island(9, -4, 15, 3.5, 12)
  island(3, 2, 9, 1.38, 7)
  island(15, 6, 13, 1.5, 8)
  island(-13, 4, 17, 2, 10)
  b.house(8, 3.6, -5, 3.6, 3)
  b.tower(8, 4, -7, 7, 2.6)
  b.tower(5.6, 3.5, -5, 5.6, 2)
  b.tower(11, 3.5, -5, 6, 2.3)
  for (let i = 0; i < 4; i++) b.wall(5 + i * 2.3, 3.5, -1.2, 2.4, 2.55)
  b.tower(4, 3.5, -1.2, 3.7, 2)
  b.tower(12.7, 3.5, -1.2, 4.2, 2.1)
  b.tower(8.1, 3.5, -0.7, 3.3, 2.25, red, false)
  b.add('box', dark, 8.1, 4.7, 0.43, 1.3, 2.55, 0.28)
  for (const x of [5.5, 10.6]) {
    b.add('box', red, x, 5.4, -0.91, 0.86, 1.7, 0.08)
    b.add('box', gold, x, 5.4, -0.84, 0.35, 0.35, 0.06, 0, 0.785)
  }
  for (const [x, y, z, s] of [
    [0.5, 1.4, 1, 1.5],
    [3, 1.4, 2, 1.7],
    [5.4, 1.4, 3, 1.46],
    [1.2, 1.4, 3.7, 1.22],
    [10, 1.5, 5, 2],
    [13, 1.5, 6.5, 1.7],
    [8, 1.5, 5.7, 1.2],
    [-6, 2, 3, 1.6],
  ])
    b.house(x, y, z, s)
  for (let i = -9; i < 1; i++) {
    b.add('box', stone, i, 1.18, 5, 1.04, 0.55, 1.5)
    if (i % 3 === 0) {
      b.add('shaft', stone, i, 0, 5, 0.92, 3.5, 1.6)
      b.add('lit', gold, i, 1.86, 5.6, 0.21, 0.48, 0.21)
    }
    for (const z of [4.35, 5.65]) b.add('box', stone, i, 1.56, z, 1, 0.3, 0.19)
  }
  for (let i = 0; i < 760; i++) {
    const z = r() * 38 - 14,
      x = r() * 41 - 20
    b.add(
      'box',
      Math.abs(x) < r() * 2.4 ? '#ffe39a' : i % 2 ? '#669598' : '#3e727b',
      x,
      0.025,
      z,
      0.16 + r() * 1.38,
      0.018,
      0.025 + r() * 0.09,
    )
  }
  for (let i = 0; i < 56; i++) {
    const x = (r() > 0.5 ? 1 : -1) * (7 + r() * 8),
      z = 14 + r() * 7
    b.add('rock', '#283636', x, -1, z, 6, 3 + r() * 3, 6)
    b.tree(x, 0.35, z, 2 + r() * 7, i % 2)
  }
  return b.group()
}
// A continuous surface for natural water. The signed distance to land is
// interpolated on the same triangles that the shore and Hero collider use.
function seaMesh(vertices: number[], depths: number[]) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('depthToBank', new T.Float32BufferAttribute(depths, 1))
  geo.computeVertexNormals()
  const sea = new T.MeshStandardMaterial({ roughness: 0.34 })
  sea.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = tide
    shader.vertexShader =
      'attribute float depthToBank; varying float vDepth; varying vec2 vWorld;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvDepth=depthToBank; vWorld=position.xz;',
      )
    shader.fragmentShader =
      'uniform float uTime; varying float vDepth; varying vec2 vWorld;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
     #include <color_fragment>
     float reach=max(0.,-vDepth);
     vec2 seaUV=vWorld*vec2(0.86,1.75);
     float wind=sin(seaUV.x*0.12+seaUV.y*0.23+uTime*0.4);
     float swell=sin(seaUV.y+sin(seaUV.x*0.45)+1.6*wind+uTime*0.92);
     float wash=cos(seaUV.x*1.43-seaUV.y*1.83+uTime*0.79+1.7*swell);
     float crests=sin(seaUV.y*2.85+1.06*wash+uTime*1.34+wind);
     float breaker=smoothstep(0.2,0.89,sin(reach*2.43-uTime*1.45+0.7*wash));
     float foam=(1.-smoothstep(0.04,2.1,reach))*(0.29+0.47*breaker);
     float sheen=smoothstep(0.78,1.,crests)*smoothstep(0.73,1.,swell)*smoothstep(-0.1,0.6,wash)*(0.59+0.4*wind);
     vec3 shelf=mix(vec3(0.063,0.48,0.44),vec3(0.008,0.19,0.26),smoothstep(0.,6.,reach));
     vec3 current=mix(shelf,vec3(0.009,0.068,0.14),smoothstep(4.,40.,reach));
     current*=1.+0.065*crests+0.09*wash+0.086*swell;
     diffuseColor.rgb=mix(current,vec3(0.65,0.89,0.79),foam)+vec3(0.31,0.41,0.4)*sheen;
   `,
      )
  }
  const mesh = new T.Mesh(geo, sea)
  mesh.receiveShadow = true
  return mesh
}
export function landscape(seed: string, i: number, j: number, cleared: string) {
  const b = new Batch(),
    r = rng(seed, i, j),
    geo = new T.BufferGeometry(),
    pos: number[] = [],
    col: number[] = [],
    clear = cleared ? cleared.split(';').map((a) => a.split(',').map(Number)) : []
  const g = tidal(seed) ? geography(seed) : null
  const sea: number[] = [],
    depths: number[] = []
  const sand = new T.Color('#e2cb92'),
    groundTint = new T.Color()
  const x0 = i * 48 - 24,
    z0 = j * 48 - 24
  for (let x = x0; x < x0 + 48; x += 2)
    for (let z = z0; z < z0 + 48; z += 2) {
      const y = terrain(seed, x, z),
        bank = g?.bank(x, z) ?? y,
        t = new T.Color(
          y > 17 ? '#cdc4ad' : y > 7 ? '#827f72' : y > 2 ? '#596f48' : '#88a65d',
        ).multiplyScalar(0.95 + r() * 0.09)
      for (const [a, c] of [
        [0, 0],
        [0, 2],
        [2, 0],
        [2, 0],
        [0, 2],
        [2, 2],
      ]) {
        const elevation = terrain(seed, x + a, z + c)
        pos.push(x + a, elevation, z + c)
        const shore = bank < 12 ? (g?.bank(x + a, z + c) ?? elevation) : bank
        if (bank < 12) {
          sea.push(x + a, 0, z + c)
          depths.push(shore)
        }
        const patch =
          Math.sin((x + a) * 0.68 + Math.sin((z + c) * 0.58)) + Math.cos((z + c) * 0.24 + (x + a) * 0.18)
        const blend = T.MathUtils.smoothstep(shore + patch * 0.3, g ? 1.8 : 0.15, g ? 5.1 : 0.98)
        groundTint.copy(sand).lerp(t, blend)
        col.push(
          groundTint.r * (1 + 0.13 * patch),
          groundTint.g * (1 + 0.07 * patch),
          groundTint.b * (1 - 0.026 * patch),
        )
      }
      if (y < 0.1) r() // keep trees in older realms at their original positions
      if (y < 1) continue
      const chance = r(),
        dx = r(),
        dz = r(),
        h = 2 + r() * 4,
        type = r()
      if (clear.some(([a, b, radius]) => Math.abs(x + dx - a) < radius && Math.abs(z + dz - b) < radius))
        continue
      if (g && bank < 3.8) {
        if (chance < 0.125) b.add('rock', '#918c78', x + dx, y - 0.12, z + dz, 0.51 + dx, 0.65, 0.71 + dz)
        if (type < 0.25)
          for (let n = -1; n <= 1; n++)
            b.add(
              'pine',
              n ? '#7f953d' : '#acb550',
              x + dx + n * 0.14,
              y + 0.26,
              z + dz,
              0.15,
              0.61 + dx * 0.27,
              0.14,
              0,
              n * 0.26,
            )
        continue
      }
      const area = region(seed, { x, z })
      const trees =
        area === 'Forest'
          ? 0.224
          : area === 'Farmland'
            ? 0.055
            : area === 'Highlands' || area === 'Mountains'
              ? 0.06
              : 0.108
      if (chance < trees) b.tree(x + dx, y, z + dz, h, type < 0.12 ? 2 : type < 0.5 ? 0 : 1)
      else if (chance < trees + (['Highlands', 'Mountains'].includes(area) ? 0.09 : 0.024))
        b.add('rock', '#7c796d', x + dx, y, z + dz, 1 + dx, y > 1 ? 1.5 : 0.8, 1 + dz)
      else if (chance > 0.956 && y < 2) {
        for (let n = 0; n < 3; n++) {
          const xx = x + dx + n * 0.21,
            zz = z + dz + Math.cos(n + x) * 0.2
          b.add('pine', '#65933f', xx, y + 0.1, zz, 0.18, 0.35, 0.2, 0, n * 0.3 - 0.28)
          if (type < 0.51)
            b.add('rock', type < 0.2 ? '#fff3c4' : '#f0b940', xx + 0.04, y + 0.22, zz, 0.14, 0.11, 0.14)
        }
      }
    }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  geo.computeVertexNormals()
  const group = b.group(24)
  const ground = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }))
  ground.receiveShadow = true
  ground.layers.set(1)
  group.add(ground)
  if (sea.length) group.add(seaMesh(sea, depths))
  return group
}
export function town(w: World, center: Point, seat = 0) {
  const b = new Batch(),
    height = (x: number, z: number) => terrain(mapSeed(w), x, z)
  const capitals = Object.values(w.forts).filter(
    (f) => known(w, seat, f) && f.status === 'Active' && (f.crown?.rank ?? 0) >= 2,
  )
  const cities = capitals.flatMap((f) =>
    cottages(f).filter((t) => Math.hypot(t.x - center.x, t.z - center.z) < 112),
  )
  const channels = new Set(
    w.buildings
      .filter((a) => a.hp && ['Moat', 'Canal', 'Drawbridge'].includes(a.kind))
      .map((a) => a.x + ',' + a.z),
  )
  function rubble(x: number, y: number, z: number) {
    const r = rng('debris', x, z)
    for (let i = 0; i < 9; i++) {
      const size = 0.17 + r() * 0.45
      b.add(
        'rock',
        i % 2 ? '#978475' : '#665d52',
        x + (r() - 0.5) * 1.9,
        y + size * 0.13,
        z + (r() - 0.5) * 1.8,
        size,
        size * 0.5,
        size * 0.8,
        i,
      )
    }
  }
  for (const a of [...w.buildings, ...cities]) {
    const { x, z, tier: t, kind: k } = a,
      y = height(x, z),
      c = a.scenery ? (w.forts[w.domains?.[lot(a)] ?? '']?.crown?.color ?? red) : colors[a.owner]
    if (Math.hypot(x - center.x, z - center.z) > 110) continue
    if (a.planned) {
      b.add(
        'box',
        k === 'House' ? '#67ca75' : k === 'Market' ? '#4aabdb' : '#f8b83d',
        x,
        y + 0.08,
        z,
        2.87,
        0.11,
        2.87,
      )
      for (const dx of [-1.27, 1.27])
        for (const dz of [-1.27, 1.27]) b.add('box', wood, x + dx, y + 0.29, z + dz, 0.11, 0.56, 0.11)
      continue
    }
    if (!a.hp) {
      rubble(x, y, z)
      continue
    }
    if (k === 'Road') {
      b.add('box', a.public ? '#bc9a73' : '#d3b682', x, y + 0.015, z, 3.02, 0.05, 3.02)
      for (let j = 0; j < 4; j++)
        b.add(
          'box',
          j % 2 ? '#c4a574' : '#cea976',
          x + Math.sin(x + j + z),
          y + 0.05,
          z + Math.cos(z + j),
          0.38,
          0.018,
          0.24,
          j,
        )
    } else if (k === 'Hall') {
      b.house(x, y, z, 1.56, 3)
      b.add('shaft', stone, x, y + 4.18, z, 1.42, 2.65, 1.42)
      b.add('shaft', gold, x, y + 5.42, z, 1.59, 0.16, 1.59)
      b.add('spire', c, x, y + 6.35, z, 2.1, 1.94, 2.1)
      b.flag(x, y + 7.23, z, 1.4, c)
      b.add('lit', gold, x, y + 4.8, z + 0.7, 0.31, 0.56, 0.1)
    } else if (k === 'Outpost' && a.royal) {
      b.add('box', stone, x, y + 2.75, z, 2.55, 5.5, 2.55)
      for (const dy of [0.3, 3.1, 5.5]) b.add('box', '#836856', x, y + dy, z, 2.78, 0.19, 2.78)
      b.add('roof', slate, x, y + 6.55, z, 2.95, 2.16, 2.95)
      b.flag(x, y + 7.4, z, 2.75, c)
      b.add('box', dark, x, y + 0.99, z + 1.29, 1.16, 2, 0.09)
      for (const dx of [-1, 1]) {
        b.add('box', c, x + dx * 0.73, y + 3.34, z + 1.4, 0.51, 1.58, 0.09)
        b.add('lit', gold, x + dx * 0.62, y + 4.62, z + 1.29, 0.34, 0.81, 0.09)
        b.add('lit', gold, x + dx * 1.29, y + 4.62, z, 0.09, 0.81, 0.34)
        for (const dz of [-1, 1]) b.tower(x + dx, y, z + dz, 3.62, 0.97, c)
      }
    } else if (k === 'Outpost') {
      b.house(x, y, z, 1.37, 2)
      b.flag(x, y + 3, z, 1.8, c)
      b.add('box', c, x + 0.55, y + 0.86, z + 0.86, 0.34, 0.8, 0.07)
    } else if (k === 'Keep') {
      b.house(x, y, z, 2.18, 2)
      for (const dx of [-1.8, 1.8])
        for (const dz of [-1.66, 1.66]) b.tower(x + dx, y, z + dz, dz > 0 ? 3.5 : 4.7, 1.32, c)
      b.wall(x, y, z - 1.7, 3.5, 2)
      b.flag(x, y + 4, z, 2, c)
      for (const dx of [-1.8, 1.8]) b.wall(x + dx, y, z, 3.2, 1.8, true)
      const open = (dx: number, dz: number, r = 1.53) =>
        !w.buildings.some((t) => t !== a && Math.hypot(x + dx - t.x, z + dz - t.z) < r)
      if (open(3.8, 2.8)) b.horse(x + 3.8, y, z + 2.8)
      if (open(-4.4, -1.8)) b.cart(x - 4.4, y, z - 1.8)
      for (const [dx, dz] of [
        [-9, 5],
        [9, -5],
        [10, -4],
        [-4, 8],
        [7, 7],
        [4, -7],
      ])
        if (open(dx, dz, 1.94)) b.tree(x + dx, y, z + dz, 2.8 + Math.sin(dx), dz === 7 ? 2 : 1)
    } else if (k === 'Well') {
      b.add('shaft', stone, x, y + 0.48, z, 1.45, 0.95, 1.45)
      b.add('shaft', '#367885', x, y + 0.98, z, 1.12, 0.04, 1.12)
      for (const dx of [-0.65, 0.65]) b.add('box', wood, x + dx, y + 1.3, z, 0.12, 1.35, 0.12)
      b.add('roof', slate, x, y + 2, z, 1.8, 0.63, 1.75)
    } else if (k === 'Farm') {
      b.add('box', '#724a2c', x, y + 0.05, z, 2.95, 0.12, 2.95)
      for (let j = -3; j <= 3; j++)
        for (let n = -3; n <= 3; n++)
          b.add(
            'box',
            (j + n) % 3 ? '#e9b942' : '#ffc855',
            x + j * 0.4,
            y + 0.26,
            z + n * 0.4,
            0.29,
            0.38 + 0.1 * Math.cos(j + z + n),
            0.42,
          )
      for (const q of [-1.38, 1.38]) b.add('box', wood, x, y + 0.28, z + q, 3, 0.12, 0.1)
    } else if (k === 'Moat' || k === 'Canal' || k === 'Drawbridge') {
      b.add('water', k === 'Canal' ? '#288b98' : '#19677b', x, y + 0.045, z, 3, 0.1, 3)
      const r = rng('rushes', x, z)
      for (const [dx, dz] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ]) {
        if (channels.has(x + dx * 3 + ',' + (z + dz * 3))) continue
        if (k === 'Canal' && height(x + dx * 3, z + dz * 3) < 0.4) {
          b.add('water', '#318694', x + dx * 1.86, y - 0.48, z + dz * 1.86, dx ? 0.8 : 3, 1.15, dz ? 0.8 : 3)
          continue
        }
        if (k === 'Drawbridge' && (a.turn ? dx : dz)) continue
        // Exposed banks only. A joining channel or bridge leaves the water uninterrupted.
        const bx = (d: number, t = 0) => x + dx * d + dz * t,
          bz = (d: number, t = 0) => z + dz * d - dx * t
        b.add('water', '#278e94', bx(1.17), y + 0.058, bz(1.17), dx ? 0.66 : 3, 0.09, dz ? 0.66 : 3)
        b.add('water', '#63b7aa', bx(1.28), y + 0.07, bz(1.28), dx ? 0.37 : 3, 0.08, dz ? 0.37 : 3)
        b.add('box', '#635c53', bx(1.39), y + 0.118, bz(1.39), dx ? 0.28 : 3, 0.27, dz ? 0.28 : 3)
        for (let n = -2; n <= 2; n++) {
          const t = n * 0.6
          b.add(
            'box',
            ['#a29078', '#c8b99a', '#ad9e8a'][Math.floor(r() * 3)],
            bx(1.385, t),
            y + 0.25 + r() * 0.035,
            bz(1.385, t),
            dx ? 0.36 : 0.581,
            0.22,
            dz ? 0.36 : 0.581,
            0,
            r() * 0.05,
          )
          if (r() < 0.26) {
            for (let q = -1; q <= 1; q++)
              b.add(
                'pine',
                q ? '#64853d' : '#a2b743',
                bx(1.13, t + q * 0.08),
                y + 0.27,
                bz(1.13, t + q * 0.08),
                0.095,
                0.33 + r() * 0.41,
                0.11,
                0,
                q * 0.35,
              )
          } else if (r() < 0.15) {
            b.add('shaft', '#608b49', bx(0.83, t), y + 0.127, bz(0.83, t), 0.34, 0.03, 0.29)
            b.add('shaft', '#9bb458', bx(0.62, t - 0.16), y + 0.121, bz(0.62, t - 0.16), 0.21, 0.026, 0.19)
            b.add('rock', '#ffdfbd', bx(0.83, t), y + 0.18, bz(0.83, t), 0.14, 0.12, 0.15)
          }
        }
      }
      if (k === 'Drawbridge')
        for (const side of [-1, 1]) {
          const dx = a.turn ? 0 : side * 1.23,
            dz = a.turn ? side * 1.23 : 0
          for (const offset of [-1.29, 1.29]) {
            const bx = x + dx + (a.turn ? offset : 0),
              bz = z + dz + (a.turn ? 0 : offset)
            b.add('shaft', wood, bx, y + 0.64, bz, 0.22, 1.28, 0.22)
            for (const q of [0.36, 1.12]) b.add('shaft', slate, bx, y + q, bz, 0.26, 0.12, 0.26)
            b.add('shaft', gold, bx, y + 1.3, bz, 0.22, 0.06, 0.22)
          }
          b.add('box', dark, x + dx, y + 0.94, z + dz, a.turn ? 2.62 : 0.095, 0.1, a.turn ? 0.095 : 2.62)
          b.add(
            'box',
            slate,
            x + dx * 0.87,
            y + (a.open ? 0.25 : 1.62),
            z + dz * 0.87,
            a.turn && a.open ? 3 : 0.13,
            a.open ? 0.07 : 3,
            !a.turn && a.open ? 3 : 0.13,
          )
        }
      if (k === 'Drawbridge')
        for (let n = -4; n <= 4; n++) {
          const t = a.open ? n * 0.34 : 0
          b.add(
            'box',
            n % 2 ? wood : '#b88653',
            x + (a.turn ? t : 0),
            y + (a.open ? 0.17 : 1.6 + 0.34 * n),
            z + (a.turn ? 0 : t),
            a.turn ? (a.open ? 0.32 : 0.15) : 2.5,
            a.open ? 0.14 : 0.32,
            a.turn ? 2.5 : a.open ? 0.32 : 0.15,
          )
        }
    } else if (k === 'Harbor') {
      b.add('box', wood, x, y + 0.16, z, 3, 0.32, 3)
      b.house(x, y + 0.32, z, 1.18, 1, false, '#316782')
      b.flag(x - 1.19, y + 0.23, z, 3.8, c)
      const edge = directions.find(
        ([dx, dz]) => height(x + 3 * dx, z + 3 * dz) < 0.4 || channels.has(x + 3 * dx + ',' + (z + 3 * dz)),
      )
      if (edge) {
        const [dx, dz] = edge
        const at = (s: number, t: number) => [x + dx * s - dz * t, z + dz * s + dx * t]
        // Keep the two sailing lanes clear. The dock reaches the inner edge of the water tile.
        for (let j = 0; j < 6; j++) {
          const [a, d] = at(1.54 + j * 0.18, 0)
          b.add(
            'box',
            j % 2 ? wood : '#bd8858',
            a,
            y + 0.23 - j * 0.06,
            d,
            dx ? 0.17 : 2.4,
            0.14,
            dx ? 2.4 : 0.17,
          )
        }
        for (const q of [-1.12, 1.12]) {
          const [a, d] = at(2.36, q)
          b.add('shaft', dark, a, y - 0.34, d, 0.16, 1.58, 0.16)
          b.add('shaft', gold, a, y + 0.36, d, 0.2, 0.09, 0.2)
        }
        const [mast, base] = at(1.08, -1.05)
        b.add('shaft', dark, mast, y + 1.55, base, 0.17, 2.94, 0.17)
        const [arm, end] = at(1.81, -1.05)
        b.add('box', wood, arm, y + 2.88, end, dx ? 2.15 : 0.16, 0.16, dx ? 0.16 : 2.15)
        const [rope, hook] = at(2.58, -1.05)
        b.add('shaft', dark, rope, y + 2.16, hook, 0.045, 1.41, 0.045)
        b.add('box', '#b06839', rope, y + 1.27, hook, 0.54, 0.5, 0.54)
        for (const offset of [-0.16, 0.16])
          b.add('box', gold, rope + offset, y + 1.27, hook, 0.045, 0.52, 0.56)
      }
      for (const q of [-1.25, 1.25]) {
        b.add('shaft', dark, x + q, y + 0.54, z + 1.24, 0.22, 1.08, 0.22)
        b.add('wheel', '#ecce94', x + q, y + 0.62, z + 1.38, 0.53, 0.53, 0.53)
      }
    } else if (k === 'Treasury' || k === 'Storehouse' || k === 'Barracks') {
      b.house(x, y, z, 1.39, k === 'Treasury' ? 2 : 1)
      if (k === 'Barracks') {
        b.flag(x - 1.05, y + 1.15, z, 1.65, c)
        for (let q = 0; q < t; q++)
          b.add('shaft', c, x - 0.59 + q * 0.6, y + 0.86, z + 1, 0.5, 0.14, 0.5, 0, 0, 1.57)
      } else if (k === 'Treasury') {
        b.add('shaft', gold, x, y + 1.61, z + 1.03, 0.57, 0.09, 0.57, 0, 0, 1.57)
        b.add('wheel', wood, x, y + 1.61, z + 1.09, 0.43, 0.43, 0.43)
      } else
        for (const q of [-1, 1]) {
          b.add('shaft', wood, x + q * 0.9, y + 0.35, z + 1, 0.61, 0.7, 0.61)
          b.add('shaft', slate, x + q * 0.9, y + 0.47, z + 1, 0.62, 0.09, 0.62)
        }
    } else if (k === 'Ditch') {
      b.add('box', '#66503a', x, y + 0.06, z, 3, 0.14, 3)
      b.add('box', '#367e87', x, y + 0.14, z, 1, 0.05, 1)
      const joins = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].filter(([dx, dz]) =>
        w.buildings.some((t) => t.hp && t.kind === 'Ditch' && t.x === x + dx * 3 && t.z === z + dz * 3),
      )
      if (joins.length < 2)
        joins.push(
          ...(a.turn
            ? [
                [0, 1],
                [0, -1],
              ]
            : [
                [1, 0],
                [-1, 0],
              ]),
        )
      for (const [dx, dz] of joins) b.add('box', '#367e87', x + dx, y + 0.14, z + dz, 1, 0.05, 1)
    } else if (k === 'Gate') {
      const part = (offset: number, dy: number, sx: number, sy: number, sz: number, color: string) => {
        b.add(
          'box',
          color,
          x + (a.turn ? 0 : offset),
          y + dy,
          z + (a.turn ? offset : 0),
          a.turn ? sz : sx,
          sy,
          a.turn ? sx : sz,
        )
      }
      part(0, 0.036, 3, 0.07, 2.85, '#c69e68')
      for (const q of [-1.25, 1.25]) {
        part(q, 1.49, 0.5, 2.98, 0.76, stone)
        part(q, 3.04, 0.63, 0.36, 0.89, slate)
      }
      part(0, 2.79, 3, 0.47, 0.74, t === 2 ? slate : stone)
      for (let j = -3; j <= 3; j++)
        part(j * 0.29, a.open ? 2.79 : 1.32, 0.18, a.open ? 0.83 : 2.64, 0.37, wood)
      for (const q of [0.4, 2.24]) part(0, a.open ? 2.42 : q, 2.14, 0.16, 0.47, dark)
      part(0, 3.21, 1, 0.45, 0.55, a.open ? '#518b67' : red)
      b.flag(x, y + 3.15, z, 1.52, c)
    } else if (k === 'Wall') {
      if (a.corner) {
        b.add('box', stone, x, y + 1.39, z, 2.98, 2.78, 2.98)
        b.add('box', t === 2 ? slate : '#90796d', x, y + 2.78, z, 3, 0.32, 3)
        for (const dx of [-1.18, 1.18])
          for (const dz of [-1.18, 1.18]) b.add('box', stone, x + dx, y + 3.1, z + dz, 0.52, 0.59, 0.52)
        b.flag(x, y + 2.94, z, 1.86, c)
      } else b.wall(x, y, z, 3, t === 2 ? 3 : 2.5, !!a.turn)
    } else if (k === 'Quarry' || k === 'Mine') {
      b.add('box', '#76645a', x, y + 0.1, z, 2.78, 0.23, 2.74)
      for (let j = 0; j < 7; j++)
        b.add(
          'rock',
          k === 'Mine' ? '#4e4b4a' : '#b6ab92',
          x + Math.cos(j) * 0.79,
          y + 0.54,
          z + Math.sin(j) * 0.76,
          1.28,
          1.5 + Math.sin(j + 1),
          1.28,
        )
      if (k === 'Mine') {
        b.add('box', dark, x, y + 0.83, z + 0.98, 1.18, 1.62, 0.53)
        for (const dx of [-0.72, 0.72]) b.add('box', wood, x + dx, y + 0.86, z + 1.19, 0.25, 1.71, 0.34)
        b.add('box', wood, x, y + 1.77, z + 1.19, 1.84, 0.26, 0.45)
        b.add('lit', gold, x + 0.69, y + 1.44, z + 1.42, 0.17, 0.25, 0.17)
      }
    } else if (k === 'Mill') {
      b.add('shaft', '#e3cfaa', x, y + 1.68, z, 2.13, 3.36, 2.13)
      b.add('spire', red, x, y + 4, z, 2.56, 1.74, 2.56)
      for (let j = 0; j < 4; j++) {
        const theta = (j * Math.PI) / 2 + 0.55
        b.add(
          'box',
          '#e8d3a2',
          x - Math.sin(theta) * 0.77,
          y + 2.63 + Math.cos(theta) * 0.77,
          z + 1.23,
          0.32,
          1.31,
          0.1,
          0,
          theta,
        )
      }
      b.add('box', dark, x, y + 2.63, z + 1.23, 0.34, 0.34, 0.28)
    } else if (k === 'Shelter') {
      b.add('box', stone, x, y + 0.99, z, 2.45, 1.98, 2.2)
      b.add('roof', '#456152', x, y + 2.2, z, 2.89, 1.23, 2.84)
      b.add('box', dark, x, y + 0.89, z + 1.12, 1, 1.78, 0.14)
      for (const q of [-1, 1]) b.add('box', '#79d6cb', x + q * 0.87, y + 1.3, z + 1.13, 0.42, 0.5, 0.12)
    } else if (tower(k)) {
      const guard = k === 'Guard Tower'
      for (const [j, [dx, dz]] of directions.entries())
        if ((a.links ?? 0) & (1 << j)) b.wall(x + dx, y, z + dz, 1.02, t === 2 ? 3 : 2.5, !!dz)
      b.tower(x, y, z, guard ? 4.15 : 3.5, guard ? 1.94 : 1.63, c, !guard)
      if (guard) {
        b.flag(x, y + 4.12, z, 2.12, c)
        for (const side of [-1, 1]) {
          b.add('box', c, x, y + 3.26, z + side * 0.97, 0.54, 1.02, 0.08)
          b.add('box', gold, x, y + 3.1, z + side * 1.02, 0.23, 0.26, 0.06, 0, Math.PI / 4)
        }
      }
    } else if (k === 'Bridge') {
      const c = t === 3 ? stone : wood,
        angle = a.turn ? Math.PI / 2 : 0
      b.add('box', c, x, 0.88, z, 3.01, 0.47, 2.8, angle)
      for (const side of [-1.3, 1.3]) {
        const bx = x + (a.turn ? side : 0),
          bz = z + (a.turn ? 0 : side)
        b.add('box', c, bx, 1.31, bz, 3, 0.48, 0.18, angle)
        b.add('shaft', c, bx, 0.55, bz, 0.47, 2.34, 0.5)
      }
    } else {
      const roof =
        a.scenery && k === 'House'
          ? (x > 0 ? ['#386378', '#546f76', '#488685'] : ['#af4827', '#92402c', '#bd702e'])[
              Math.abs(Math.round((x - z * 2) / 3)) % 3
            ]
          : undefined
      b.house(x, y, z, 1.48, t, k === 'Workshop' || k === 'Smithy', roof)
      if (k === 'Market' && a.scenery) b.add('box', wood, x + 1.03, y + 0.27, z + 1, 0.59, 0.54, 0.53)
      if (k === 'Smithy') {
        b.add('box', '#534843', x + 0.68, y + 1.89, z - 0.51, 0.65, 3.78, 0.65)
        b.add('lit', '#ff752e', x + 0.68, y + 3.78, z - 0.51, 0.45, 0.08, 0.45)
      }
      if (k === 'Woodlot')
        for (let j = 0; j < 4; j++)
          b.add('box', j % 2 ? wood : '#af7541', x - 0.64, y + 0.15 + j * 0.25, z + 1.12, 1.28, 0.23, 0.36)
      if (k === 'Weaver')
        for (let j = -2; j <= 2; j++)
          b.add('box', j % 2 ? '#627aac' : '#c0656a', x + j * 0.42, y + 1.95, z + 1.1, 0.4, 0.78, 0.15)
      if (k === 'Market')
        for (let i = -3; i <= 3; i++)
          b.add('box', i % 2 ? red : '#ffdfa3', x + i * 0.29, y + 1.87, z + 1.27, 0.29, 0.1, 1, 0, 0, 0.27)
    }
  }
  for (const f of Object.values(w.forts)) {
    if (!known(w, seat, f)) continue
    const { x, z } = f,
      y = height(x, z)
    if (Math.hypot(x - center.x, z - center.z) > 110) continue
    if (f.status === 'Ruins') {
      if (w.domains?.[lot(f)] || w.buildings.some((t) => Math.hypot(t.x - x, t.z - z) < 6)) continue
      for (let j = 0; j < 14; j++)
        b.add('rock', '#756357', x + Math.sin(j) * 3, y, z + Math.cos(j) * 3, 2, 1 + (j % 3), 1.7)
      continue
    }
    const c = f.owner < 0 ? (f.crown?.color ?? red) : colors[f.owner]
    const rank = f.crown?.rank ?? 0
    for (const t of sentries(f, defenders(f))) b.person(t.x, y, t.z, c)
    if (rank >= 2) {
      const h = 2 + rank * 1.2
      b.add('box', stone, x, y + h * 0.5, z, 5.8, h, 5.8)
      for (const dy of [0.45, h * 0.6, h]) b.add('box', '#887866', x, y + dy, z, 6.1, 0.28, 6.1)
      for (const side of [-1, 1]) {
        for (const dx of [-1.7, 0, 1.7])
          for (const dy of [h * 0.4, h * 0.8]) {
            b.add('lit', gold, x + dx, y + dy, z + side * 2.94, 0.32, 0.83, 0.12)
            b.add('lit', gold, x + side * 2.94, y + dy, z + dx, 0.12, 0.83, 0.32)
          }
        for (const dz of [-2.7, 2.7]) b.tower(x + side * 2.7, y, z + dz, h + 1.5, 1.86, c)
        b.add('box', c, x + side * 1.2, y + h * 0.7, z + 3.03, 0.67, h * 0.49, 0.12)
      }
      b.add('box', dark, x, y + 1.42, z + 2.94, 1.56, 2.84, 0.1)
      b.add('roof', slate, x, y + h + 1.3, z, 6.48, 2.7, 6.48)
      b.tower(x, y + h, z, rank + 0.8, 2.65, c)
      b.flag(x, y + h + rank + 4.8, z, 3.4, c)
      continue
    }
    for (const dx of [-3, 3]) {
      b.wall(x + dx, y, z, 6, 1.85, true)
      b.wall(x, y, z + dx, 6, 1.85)
      for (const dz of [-3, 3])
        b.tower(x + dx, y, z + dz, 2.35 + Math.min(2, f.max / 220), 1.45, c, f.max > 200)
    }
    for (const h of cottages(f)) {
      const ground = height(h.x, h.z)
      b.house(h.x, ground, h.z, 1.43, h.tier)
      if (h.kind === 'Treasury') {
        b.add('shaft', gold, h.x, ground + 1.58, h.z + 1.03, 0.6, 0.1, 0.6, 0, 0, 1.57)
        b.add('wheel', wood, h.x, ground + 1.58, h.z + 1.11, 0.45, 0.45, 0.45)
      }
      if (h.kind === 'Storehouse')
        for (const q of [-1, 1]) {
          b.add('shaft', wood, h.x + q * 0.9, ground + 0.35, h.z + 1, 0.61, 0.7, 0.61)
          b.add('shaft', slate, h.x + q * 0.9, ground + 0.47, h.z + 1, 0.62, 0.09, 0.62)
        }
    }
    if (f.max > 150) b.tower(x, y, z, 5, 2.35, c)
    else b.house(x, y, z, 1.7, 2)
    b.flag(x, y + 3, z, 2, c)
    b.add('box', gold, x, y + 0.5, z + 2, 1.2, 0.83, 0.77)
    if (f.status === 'Annexed') b.cart(x - 4, y, z + 1)
  }
  for (const p of w.rocks) rubble(p.x, height(p.x, p.z), p.z)
  return b.group(30)
}
