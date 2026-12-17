import { Backdrop } from './Backdrop'
import { shipId, modelOf } from './fleet'
import { tower, directions } from './ramparts'
import { radius as cityRadius } from './districts'
import { decode } from './world'
import { FigureBatch } from './figures'
import { known } from './frontier'
import { protection } from './economy'
import { troops, type Troop } from './expansion'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  Physics,
  RigidBody,
  CuboidCollider,
  TrimeshCollider,
  CapsuleCollider,
  type RapierRigidBody,
} from '@react-three/rapier'
import { useMemo, useState, useEffect, useRef, Suspense } from 'react'
import * as T from 'three'
import { Batch, landscape, town, sky, vista, tide } from './art'
import { s, cmd, update } from './session'
import {
  cottages,
  chunk,
  terrain,
  colors,
  snap,
  distance,
  footprint,
  heroMotion,
  solid,
  level,
  mapSeed,
  surface,
  preview,
  parcel,
  lot,
  SIZE,
  type Point,
} from './world'

const keys = new Set<string>()
window.addEventListener('keydown', (e) => {
  if (s.screen === 'game' && !s.pause) keys.add(e.code)
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => keys.clear())
function Object3({ group }: { group: T.Group }) {
  const scenery = useMemo(() => group.children.filter((m) => m.userData.ranges) as T.InstancedMesh[], [group])
  useFrame(({ camera }) => {
    for (const m of scenery) {
      // Bound the whole batch once before shortening any instance range.
      if (!m.boundingSphere) m.computeBoundingSphere()
      const d = camera.position.distanceTo(m.boundingSphere!.center) - m.boundingSphere!.radius * 0.45
      m.count = m.userData.ranges[d < 37 ? 0 : d < 70 ? 1 : 2]
      m.visible = m.count > 0
    }
  })
  useEffect(
    () => () => {
      group.traverse((m) => {
        if (m instanceof T.InstancedMesh) m.dispose()
        else if (m instanceof T.Mesh) {
          m.geometry.dispose()
          m.material.dispose()
        }
      })
    },
    [group],
  )
  return <primitive object={group} />
}
function Vista() {
  const group = useMemo(vista, []),
    bg = useMemo(sky, [])
  useEffect(() => () => bg.dispose(), [bg])
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime * 0.08
    const aspect = (camera as T.PerspectiveCamera).aspect
    camera.position.set(1.3 * Math.sin(t), 8.35, 32)
    camera.lookAt(aspect < 1.3 ? 5 : 0, 6, 0)
  })
  return (
    <>
      <primitive attach="background" object={bg} />
      <fog attach="fog" args={['#e2ab88', 24, 102]} />
      <hemisphereLight args={['#fff1d2', '#947476', 1.52]} />
      <directionalLight position={[-22, 18, 9]} color="#ffd69b" intensity={2.55} />
      <directionalLight position={[0, 12, -20]} color="#ffb955" intensity={2} />
      <Object3 group={group} />
      <pointLight position={[7.7, 5, 2.3]} color="#ff8d30" intensity={34} distance={7} />
      <pointLight position={[2, 2.5, 5]} color="#ff8019" intensity={19} distance={6} />
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[240, 240]} />
        <meshStandardMaterial color="#326772" roughness={0.34} />
      </mesh>
    </>
  )
}
function Tile({ x, z, seed, cleared }: { x: number; z: number; seed: string; cleared: string }) {
  const group = useMemo(() => landscape(seed, x, z, cleared), [x, z, seed, cleared])
  return <Object3 group={group} />
}
function Mobile() {
  const samples = useRef({ frames: [] as number[], total: 0, frame: -1 })
  const [near, far] = useMemo(() => [new FigureBatch(true), new FigureBatch(false)], [])
  useEffect(
    () => () => {
      near.dispose()
      far.dispose()
    },
    [near, far],
  )
  const arrows = useMemo(() => new Map<number, Point & { start: number }>(), [])
  const actors = useMemo(
    () =>
      new Map<
        number,
        {
          x: number
          z: number
          angle: number
          stride: number
          y: number
          ground: number
          frame: number
          blend: number
        }
      >(),
    [],
  )
  const present = useMemo(() => new Set<number>(), [])
  const live = useMemo(() => new Set<number>(), [])
  const cull = useMemo(
    () => ({ frustum: new T.Frustum(), pv: new T.Matrix4(), body: new T.Sphere(new T.Vector3(), 2.4) }),
    [],
  )
  useFrame((state, dt) => {
    const w = s.w
    near.count = far.count = 0
    let batch = near
    function box(
      x: number,
      y: number,
      z: number,
      a: number,
      b: number,
      d: number,
      c: string,
      r = 0,
      tilt = 0,
    ) {
      batch.add(x, y, z, a, b, d, c, Math.cos(r), Math.sin(r), tilt)
    }
    state.camera.updateMatrixWorld()
    cull.frustum.setFromProjectionMatrix(
      cull.pv.multiplyMatrices(state.camera.projectionMatrix, state.camera.matrixWorldInverse),
    )
    present.clear()
    const focus = s.hero ? w.v[s.seat].hero : s.focus
    const turn = 1 - Math.exp(-dt * 10)
    const crowded = w.units.length > 180
    const detailed = crowded ? 14 : 24
    for (const group of [w.citizens, w.units])
      for (const u of group) {
        const id = u.id!,
          guard = 'hp' in u
        if ((u.x - focus.x) ** 2 + (u.z - focus.z) ** 2 > 84 * 84) continue
        let a = actors.get(id)
        // Sample terrain once per simulation frame, then interpolate in 3D.
        const ground = a?.frame === w.frame ? a.ground : surface(w, u)
        cull.body.center.set(u.x, ground + 0.9, u.z)
        if (!cull.frustum.intersectsSphere(cull.body)) continue
        const depth = cull.body.center.distanceToSquared(state.camera.position)
        batch = depth < detailed * detailed ? near : far
        present.add(id)
        if (!a) {
          a = { x: u.x, z: u.z, angle: 0, stride: 0, y: ground, ground, frame: w.frame, blend: 0 }
          actors.set(id, a)
        }
        // Interpolate evenly between host steps instead of slowing to a stop
        // five times a second. Never extrapolate through a wall on a late packet.
        if (w.frame !== a.frame) a.blend = Math.min(0.2, (Math.max(1, w.frame - a.frame) * 0.2) / s.speed)
        const amount = a.blend > 0 ? Math.min(1, dt / a.blend) : 1
        a.blend = Math.max(0, a.blend - dt)
        a.ground = ground
        a.frame = w.frame
        a.y += (ground - a.y) * amount
        const d = Math.sqrt((a.x - u.x) ** 2 + (a.z - u.z) ** 2)
        if (d > 0.035) {
          const delta = Math.atan2(u.x - a.x, u.z - a.z) - a.angle
          a.angle += Math.atan2(Math.sin(delta), Math.cos(delta)) * turn
          a.stride += d * amount * 4
        } else if (guard) a.angle = u.facing ?? a.angle
        a.x += (u.x - a.x) * amount
        a.z += (u.z - a.z) * amount
        const y = a.y,
          r = a.angle,
          cs = Math.cos(r),
          sn = Math.sin(r)
        const walk = d > 0.035 ? Math.sin(a.stride) : 0
        const body = guard
          ? (u.hit ?? -10) > w.frame - 2
            ? '#ffffff'
            : colors[u.owner] || '#c13426'
          : ['#ab6140', '#f1b348', '#e2c494', '#4e706b'][id % 4]
        function part(
          dx: number,
          dy: number,
          dz: number,
          sx: number,
          sy: number,
          sz: number,
          c: string,
          t = 0,
        ) {
          batch.add(a!.x + dx * cs + dz * sn, y + dy, a!.z + dz * cs - dx * sn, sx, sy, sz, c, cs, sn, t)
        }
        if (guard && (u.role === 'Catapult' || u.role === 'Cannon')) {
          part(0, 0.38, 0, 1.1, 0.34, 1.5, '#814525')
          if (crowded && depth > 55 * 55) {
            for (const end of [-1, 1]) part(0, 0.34, end * 0.48, 1.38, 0.65, 0.65, '#392c27')
          } else {
            for (const sign of [-1, 1])
              for (const end of [-1, 1]) part(0.58 * sign, 0.34, end * 0.48, 0.22, 0.65, 0.65, '#392c27')
          }
          if (u.role === 'Cannon') part(0, 0.8, 0.18, 0.51, 0.48, 1.88, '#3a4a50', -0.21)
          else {
            part(0, 1, 0, 0.19, 2.07, 0.19, '#ac7040', -0.6)
            part(0, 1.8, -0.59, 0.58, 0.4, 0.65, '#4c4745')
          }
          part(0, 0.57, -0.66, 0.9, 0.26, 0.23, body)
          continue
        }
        const skin = ['#e5ad7f', '#bd7650', '#ebba8b', '#91503e', '#d89566'][id % 5]
        const hair = ['#5e392b', '#4b302a', '#a45527', '#372120', '#b3793e', '#695246'][id % 6]
        // Keep silhouettes, banners and equipment readable as the camera
        // pulls back. Tiny facial features are reserved for close inspection.
        if (batch === far) {
          const middle = depth < 42 * 42
          if (middle) {
            for (const side of [-1, 1])
              part(side * 0.112, 0.215, side * walk * 0.09, 0.17, 0.43, 0.19, '#48352b', side * walk * 0.46)
            part(0, 1.02, 0, 0.34, 0.33, 0.34, skin)
            part(0, 1.18, 0, 0.43, 0.16, 0.43, guard ? '#899aa0' : hair)
            if (guard) part(-0.23, 0.65, 0.22, 0.43, 0.53, 0.09, body)
            part(0, 0.63, 0, 0.53, 0.61, 0.38, body)
          } else {
            part(0, 0.18, 0, 0.36, 0.36, 0.29, '#48352b')
            part(0, 0.63, 0, 0.56, 0.68, 0.43, body)
            part(0, 1.1, 0, 0.41, 0.35, 0.4, guard ? '#9badb1' : hair)
          }
          if (guard) {
            if (u.role === 'Archer') part(0.3, 0.77, 0.23, 0.84, 0.095, 0.09, '#603a22')
            else
              part(
                0.34,
                0.83,
                0.26,
                0.091,
                u.role === 'Pikeman' ? 2.15 : 1.46,
                0.091,
                '#c1b899',
                u.state === 'Fight' ? 0.88 : 0.18,
              )
            if (!s.hero && middle && (u.hit ?? -10) > w.frame - 6) {
              const hp = Math.min(1, u.hp / (troops[u.role as Troop]?.hp ?? 85))
              box(
                a.x,
                y + 1.75,
                a.z,
                hp,
                0.095,
                0.08,
                u.owner < 0 ? '#ff4c3c' : '#77ec99',
                s.hero ? -s.yaw : s.yaw,
              )
            }
          }
          continue
        }
        for (const side of [-1, 1]) {
          part(0.11 * side, 0.086, 0.035 + side * walk * 0.16, 0.18, 0.16, 0.26, '#322622')
          part(0.244 * side, 0.83, 0, 0.22, 0.22, 0.3, guard ? '#9aadb2' : body)
          part(0.25 * side, 0.47, -side * walk * 0.13, 0.13, 0.14, 0.15, skin)
          part(0.074 * side, 1.026, 0.162, 0.037, 0.052, 0.037, '#302424')
          part(0.109 * side, 0.22, side * walk * 0.088, 0.156, 0.43, 0.174, '#48352b', walk * side * 0.46)
          part(0.245 * side, 0.67, -side * walk * 0.11, 0.12, 0.4, 0.14, body, -side * walk * 0.5)
        }
        part(0, 0.62, 0, 0.43, 0.58, 0.33, body)
        part(0, 0.5, 0, 0.45, 0.08, 0.36, '#54362b')
        part(0, 1.02, 0, 0.33, 0.33, 0.32, skin)
        part(0, 1.16, 0, 0.4, 0.18, 0.4, guard ? '#596b71' : hair)
        part(0, 0.5, 0.19, 0.098, 0.085, 0.032, '#e8b754')
        part(0, 0.88, 0, 0.39, 0.1, 0.37, guard ? '#c9b98d' : '#f6d29a')
        part(0, 0.974, 0.17, 0.065, 0.068, 0.075, skin)
        if (guard) {
          part(0, 1.18, 0.01, 0.44, 0.06, 0.43, '#9baeb3')
          part(0, 1.28, -0.018, 0.1, 0.14, 0.34, body)
          part(0, 0.69, -0.189, 0.37, 0.51, 0.07, body, 0.13)
          const hit = u.state === 'Fight' || u.state === 'Siege' || u.state === 'Breach'
          const t = hit ? Math.max(0, (u.cooldown ?? 0) - w.frame) / 5 : 0
          if (u.role === 'Archer') {
            part(0.32, 0.76, 0.25, 0.82, 0.07, 0.08, '#613522')
            part(0.32, 0.8, 0.27, 0.05, 0.05, 0.81, '#dad6cb')
          } else {
            part(
              0.34,
              0.77,
              0.24 + t * 0.36,
              0.063,
              u.role === 'Pikeman' ? 2.15 : 1.42,
              0.063,
              '#694634',
              0.14 + t,
            )
            part(
              0.34,
              0.77 + 0.77 * Math.cos(0.14 + t),
              0.24 + t * 0.36 + 0.77 * Math.sin(0.14 + t),
              0.11,
              0.22,
              0.1,
              '#edf1e0',
              0.14 + t,
            )
            part(-0.22, 0.65, 0.225, 0.45, 0.52, 0.08, body)
            part(-0.22, 0.65, 0.275, 0.07, 0.42, 0.025, '#ffda7e')
          }
          const health = Math.max(0, Math.min(1, u.hp / (troops[u.role as Troop]?.hp ?? (u.post ? 85 : 52))))
          // A metre-wide bar at eye level can cover the whole first-person
          // view. Only mark recently hit fighters outside arm's reach.
          if (s.hero ? depth > 12 && (u.hit ?? -10) > w.frame - 5 : health < 0.98 || hit || u.owner < 0) {
            const ang = s.hero ? -s.yaw : s.yaw
            const width = s.hero ? 0.56 : 1
            const top = y + (s.hero ? 2.04 : 1.75)
            box(a.x, top, a.z, width * 1.06, width * 0.09, 0.07, '#301f1c', ang)
            box(
              a.x,
              top + 0.01,
              a.z,
              width * health,
              width * 0.105,
              0.09,
              u.owner < 0 ? '#ff4c3c' : '#77ec99',
              ang,
            )
          }
        } else {
          part(0, 1.02, -0.15, 0.36, 0.25, 0.1, hair)
          if (u.job === 'Trader') part(0, 0.7, -0.25, 0.42, 0.39, 0.28, '#865328')
          if (id % 3 === 0) {
            part(0, 1.16, 0, 0.56, 0.065, 0.56, '#d79838')
            part(0, 1.24, 0, 0.37, 0.14, 0.37, '#eabb59')
          } else if (id % 3 === 1) {
            part(0, 1.11, -0.21, 0.21, 0.22, 0.2, hair)
            part(0, 0.63, 0.17, 0.28, 0.44, 0.044, '#f8deb2')
          } else part(0, 0.93, 0.14, 0.23, 0.117, 0.1, hair)
        }
      }
    for (const id of actors.keys()) if (!present.has(id)) actors.delete(id)
    live.clear()
    for (const p of w.bolts) {
      const id = p.id ?? -1
      cull.body.center.set(p.x, surface(w, p) + 1.1, p.z)
      if (!p.hero && !cull.frustum.intersectsSphere(cull.body)) continue
      live.add(id)
      const a = arrows.get(id) ?? { x: p.x, z: p.z, start: state.clock.elapsedTime }
      const t = 1 - Math.exp(-dt * 13)
      a.x += (p.x + p.dx * 1.5 - a.x) * t
      a.z += (p.z + p.dz * 1.5 - a.z) * t
      arrows.set(id, a)
      const r = Math.atan2(p.dx, p.dz),
        local = p.hero && s.hero && p.owner === s.seat
      // Blend from the crossbow to the simulated flight path. Show the fletching against the ground.
      const progress = local ? Math.min(1, (state.clock.elapsedTime - a.start) / 0.55) : 1
      const drift = 0.34 * (1 - progress)
      const x = a.x - p.dz * drift,
        z = a.z + p.dx * drift
      const y = surface(w, a) + (local ? 1.36 + 0.18 * progress + (w.v[s.seat].hero.mounted ? 0.94 : 0) : 1.1)
      batch = local ? near : far
      if (!local && !p.siege && cull.body.center.distanceToSquared(state.camera.position) > 36 * 36) {
        box(x, y, z, 0.085, 0.085, 1.37, '#ffca56', r)
        continue
      }
      if (p.siege) box(x, y, z, 0.36, 0.36, 0.36, '#302927', r)
      else {
        const tilt = local ? -0.12 * (1 - progress) - 0.035 : 0
        const yaw = r + (local ? 0.14 * (1 - progress) : 0)
        const segment = (offset: number, width: number, height: number, len: number, color: string) => {
          box(
            x + offset * Math.sin(yaw),
            y - offset * Math.sin(tilt),
            z + offset * Math.cos(yaw),
            width,
            height,
            len,
            color,
            yaw,
            tilt,
          )
        }
        segment(0, 0.055, 0.055, 1.32, '#ffca56')
        segment(0.66, 0.1, 0.1, 0.17, '#efffff')
        segment(-0.52, 0.19, 0.023, 0.29, '#e94c22')
        segment(-0.52, 0.023, 0.19, 0.29, '#e94c22')
        if (local) segment(-1.15, 0.026, 0.026, 1.05, '#fff6b4')
      }
    }
    for (const id of arrows.keys()) if (!live.has(id)) arrows.delete(id)
    near.upload()
    far.upload()
    if (s.metrics) {
      const { frames } = samples.current
      if (samples.current.frame < 0 || samples.current.frame > w.frame) samples.current.frame = w.frame
      frames.push(dt * 1000)
      const total = (samples.current.total += dt * 1000)
      if (total >= 1000) {
        const field = document.getElementById('performance-meter')
        const p95 = frames.sort((a, b) => a - b)[Math.ceil(frames.length * 0.95) - 1]
        if (field)
          field.textContent = [
            ((frames.length * 1000) / total).toFixed(1) + ' FPS',
            p95.toFixed(1) + ' ms p95',
            present.size + ' figures in view',
            (((w.frame - samples.current.frame) * 200) / total).toFixed(1) + '× actual',
            s.guest ? 'Guest' : s.stepMs.toFixed(1) + ' ms per simulation step',
          ].join(' · ')
        samples.current.frame = w.frame
        frames.length = 0
        samples.current.total = 0
      }
    } else if (samples.current.frame >= 0) {
      samples.current.frame = -1
      samples.current.frames.length = 0
      samples.current.total = 0
    }
  })
  const heroes = useMemo(() => {
    const b = new Batch()
    s.w.v.forEach((v, i) => {
      const h = v.hero,
        y = surface(s.w, h)
      if (i !== s.seat || !s.hero) {
        if (h.mounted) b.horse(h.x, y, h.z)
        b.person(h.x, y + (h.mounted ? 1.25 : 0), h.z, colors[i])
      }
    })
    return b.group()
  }, [s.hero, s.seat, JSON.stringify(s.w.v.map((v) => v.hero))])
  return (
    <>
      <primitive object={near.group} />
      <primitive object={far.group} />
      <Object3 group={heroes} />
    </>
  )
}
function Vessel({ port, index }: { port: string; index: number }) {
  const ref = useRef<T.Group>(null)
  const b = s.w.buildings.find((b) => b.x + ',' + b.z === port)!
  const boat = b.fleet![index]
  const y = (p: Point) => Math.max(0, level(s.w, p)) + 0.15
  useFrame(({ clock }, dt) => {
    const ship = s.w.buildings.find((b) => b.x + ',' + b.z === port)?.fleet?.[index]
    if (!ref.current || !ship) return
    const a = ref.current.position,
      t = 1 - Math.exp(-dt * 4)
    if (distance(a, ship) > 0.4) ref.current.rotation.y = Math.atan2(ship.x - a.x, ship.z - a.z)
    a.x += (ship.x - a.x) * t
    a.z += (ship.z - a.z) * t
    a.y += (y(a) + 0.04 * Math.sin(clock.elapsedTime * 3) - a.y) * t
  })
  const model = modelOf(boat),
    tier = boat.tier ?? 1
  const hull = useMemo(() => {
    const m = new Batch()
    const trade = boat.kind === 'Trader',
      large = model === 'Galleon' || model === 'War Galley'
    const flag = colors[b.owner],
      rail = tier >= 2 ? '#ffc661' : '#cc8950'
    const length = large ? 3.65 : 2.64
    const wood = trade ? '#874222' : '#423033'
    for (const side of [-1, 1]) {
      m.add('box', wood, side * 0.57, 0.39, 0, 0.18, 0.51, length * 0.74, 0, side * -0.18)
      m.add('box', rail, side * 0.63, 0.68, 0, 0.13, 0.09, length * 0.74)
      for (const end of [-1, 1]) {
        m.add('box', wood, side * 0.31, 0.39, end * length * 0.43, 0.17, 0.56, 0.85, side * end * -0.95)
      }
      if (!trade)
        for (let n = -2; n <= 2; n++) {
          m.add('box', '#bf9556', side * 0.73, 0.3, n * length * 0.135, 0.93, 0.055, 0.085, 0, -side * 0.55)
          m.add('box', flag, side * 0.69, 0.51, n * length * 0.135, 0.08, 0.27, 0.26)
        }
    }
    m.add('box', wood, 0, 0.19, 0, 1.08, 0.37, length * 0.76)
    m.add('box', '#c48d56', 0, 0.46, 0, 1.16, 0.12, length * 0.75)
    m.add('box', rail, 0, 0.6, length * 0.49, 0.16, 0.69, 0.17, 0, 0, 0.37)
    for (const k of large ? [0, 1] : [0]) {
      const z = k ? -0.91 : large ? 0.45 : 0,
        h = (k ? 1.96 : large ? 2.76 : 2.2) + tier * 0.08
      m.add('shaft', wood, 0, h / 2 + 0.23, z, 0.095, h, 0.095)
      m.add('box', wood, 0, h - 0.12, z, 1.57, 0.07, 0.07)
      for (let j = -2; j <= 2; j++) {
        const color =
          Math.abs(j) === 2 && tier >= 2 ? rail : !j && tier === 3 ? '#fcf0b1' : trade ? '#fff1c4' : flag
        m.add(
          'box',
          color,
          0.264 * j,
          h - 0.16 - (h - 1.01) * 0.5,
          z + 0.12 + 0.03 * (4 - j * j),
          0.27,
          h - 1.01,
          0.06,
          0.16 * j,
        )
      }
      m.flag(0, h + 0.23, z, 0.76, flag)
    }
    if (trade)
      for (const side of [-1, 1])
        for (const end of [-1, 1]) {
          const z = end * length * 0.28
          m.add('box', '#a05d2e', side * 0.32, 0.69, z, 0.38, 0.36, 0.44)
          m.add('box', '#edb25f', side * 0.32, 0.69, z, 0.09, 0.38, 0.46)
        }
    return m.group()
  }, [model, tier, boat.kind, b.owner])
  const start = useRef<[number, number, number]>([boat.x, y(boat), boat.z])
  return (
    <group ref={ref} position={start.current}>
      <Object3 group={hull} />
    </group>
  )
}
function Effects() {
  const w = s.w
  const ref = useRef<T.Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.scale.y = 0.93 + 0.15 * Math.sin(clock.elapsedTime * 12)
  })
  return (
    <group ref={ref}>
      {w.events.map((e, i) => {
        const y = level(w, e)
        if (e.kind === 'Storm')
          return (
            <group key={i} position={[e.x, y, e.z]}>
              <pointLight color="#c0ddff" intensity={140} position={[0, 6, 0]} distance={20} />
              {Array.from({ length: 70 }, (_, j) => (
                <mesh
                  key={j}
                  position={[Math.sin(j * 31) * 14, 1 + (j % 9), Math.sin(j * 83) * 15]}
                  rotation-z={-0.23}
                >
                  <boxGeometry args={[0.032, 1.54, 0.032]} />
                  <meshBasicMaterial transparent opacity={0.68} color="#bee4ff" />
                </mesh>
              ))}
            </group>
          )
        if (e.kind === 'Wildfire' || e.kind === 'Aid')
          return (
            <group key={i} position={[e.x, y, e.z]}>
              <pointLight color={e.kind === 'Aid' ? 'cyan' : 'orange'} intensity={55} distance={9} />
              {[0, 1, 2, 3].map((j) => (
                <mesh key={j} position={[Math.cos(j) * 0.61, 1.7, Math.sin(j) * 0.65]}>
                  <coneGeometry args={[0.8, e.kind === 'Aid' ? 22 : 4 + j * 0.62, 6]} />
                  <meshBasicMaterial
                    color={e.kind === 'Aid' ? '#82faff' : j % 2 ? '#ff5812' : '#ffb625'}
                    transparent
                    opacity={0.82}
                  />
                </mesh>
              ))}
            </group>
          )
        return null
      })}
    </group>
  )
}
function Arms() {
  const hand = useRef<T.Group>(null)
  useFrame(({ camera, clock }) => {
    const a = hand.current!
    a.position.copy(camera.position)
    a.quaternion.copy(camera.quaternion)
    a.translateX(0.36)
    a.translateY(-0.32)
    a.translateZ(-0.59)
    a.rotateZ(s.w.v[s.seat].hero.block ? 1.42 : 0.28)
    const recoil = Math.max(0, 1 - (performance.now() - swing) / 290)
    a.rotateX(s.weapon === 'Bow' ? -0.09 - recoil * 0.12 : -0.32 - recoil * 1.32)
  })
  const h = s.w.v[s.seat].hero
  return (
    <group ref={hand}>
      <mesh>
        <boxGeometry args={[0.065, 0.32, 0.06]} />
        <meshStandardMaterial color="#713623" />
      </mesh>
      {h.carry ? (
        <mesh position-y={0.12}>
          <boxGeometry args={[0.32, 0.3, 0.29]} />
          <meshStandardMaterial color={h.carry === 'Water' ? '#4497bc' : '#ffb334'} />
        </mesh>
      ) : s.weapon === 'Sword' ? (
        <>
          <mesh position-y={0.12}>
            <boxGeometry args={[0.32, 0.05, 0.065]} />
            <meshStandardMaterial color="#ffb236" />
          </mesh>
          <mesh position-y={0.41} scale={[0.058, 0.34, 0.029]}>
            <octahedronGeometry args={[1]} />
            <meshStandardMaterial color="#dbe1ea" flatShading />
          </mesh>
        </>
      ) : (
        <>
          <mesh position-z={-0.21}>
            <boxGeometry args={[0.8, 0.045, 0.04]} />
            <meshStandardMaterial color="#735132" />
          </mesh>
          <mesh>
            <boxGeometry args={[0.1, 0.1, 0.73]} />
            <meshStandardMaterial color="#985735" />
          </mesh>
          {(h.ready ?? 0) <= s.w.frame && (
            <mesh position-y={0.08}>
              <boxGeometry args={[0.026, 0.026, 0.81]} />
              <meshStandardMaterial color="#ffc664" />
            </mesh>
          )}
        </>
      )}
    </group>
  )
}
let swing = -500
function TerrainBody({ x, z }: { x: number; z: number }) {
  const seed = mapSeed(s.w)
  const geometry = useMemo(() => {
    const v: number[] = [],
      idx: number[] = []
    for (let i = 0; i <= 48; i++)
      for (let j = 0; j <= 48; j++) {
        const px = x * 48 - 48 + i * 2,
          pz = z * 48 - 48 + j * 2,
          n = i * 49 + j
        v.push(px, terrain(seed, px, pz), pz)
        if (i < 48 && j < 48) idx.push(n, n + 1, n + 49, n + 49, n + 1, n + 50)
      }
    return [new Float32Array(v), new Uint32Array(idx)] as [Float32Array, Uint32Array]
  }, [x, z, seed])
  return (
    <RigidBody type="fixed" colliders={false}>
      <TrimeshCollider args={geometry} />
    </RigidBody>
  )
}
function Walker() {
  const body = useRef<RapierRigidBody>(null),
    last = useRef(0),
    sent = useRef(0),
    h = s.w.v[s.seat].hero
  const ground = (p: Point) => surface(s.w, p)
  const jump = useRef(false)
  const eye = useRef<T.Vector3 | null>(null)
  const initial = useMemo<[number, number, number]>(() => [h.x, ground(h) + 0.82, h.z], [])
  useFrame(({ camera, clock }, dt) => {
    if (!body.current || !s.hero || s.pause) return
    const h = s.w.v[s.seat].hero
    const a = body.current,
      p = a.translation(),
      y = ground(p) + 0.82
    if (distance(h, p) > 5) {
      eye.current = null
      a.setLinvel({ x: 0, y: 0, z: 0 }, true)
      a.setTranslation({ x: h.x, y: ground(h) + 0.82, z: h.z }, true)
      return
    }
    const clear = heroMotion(s.w, s.seat, p)
    if (distance(clear, p) > 0.005) {
      p.x = clear.x
      p.z = clear.z
      a.setTranslation(p, true)
    }
    let vy = a.linvel().y
    const grounded = p.y <= y + 0.13 && vy <= 0.2
    if (grounded) {
      if (p.y < y - 0.065) a.setTranslation({ ...p, y }, true)
      vy = keys.has('Space') && !jump.current ? 6.6 : Math.max(-0.5, vy)
    }
    jump.current = keys.has('Space')
    const [x, z] = direction(),
      water = ground(p) < 0
    const speed =
      (h.block ? 2.2 : h.sneak ? 3.8 : h.mounted ? 10 : keys.has('ShiftLeft') ? 7 : 4.6) *
      (water ? 0.38 : h.carry ? 0.76 : 1)
    const mix = 1 - Math.exp(-Math.min(dt, 0.12) * (grounded ? 16 : 4))
    const vel = a.linvel()
    a.setLinvel({ x: vel.x + (x * speed - vel.x) * mix, y: vy, z: vel.z + (z * speed - vel.z) * mix }, true)
    if (clock.elapsedTime - last.current > 0.1 && distance(p, h) > 0.018) {
      cmd('move', { x: p.x, z: p.z })
      last.current = clock.elapsedTime
    }
    if (keys.has('KeyE') && clock.elapsedTime - sent.current > 0.45) {
      cmd('interact')
      sent.current = clock.elapsedTime
      keys.delete('KeyE')
    }
    // Decouple the eye from fixed physics ticks, foot contacts and mount transitions.
    const height = Math.max(p.y, y) + 0.84 + (h.mounted ? 0.94 : 0)
    const view = (eye.current ??= new T.Vector3(p.x, height, p.z))
    view.x = T.MathUtils.damp(view.x, p.x, 32, dt)
    view.z = T.MathUtils.damp(view.z, p.z, 32, dt)
    view.y = T.MathUtils.damp(view.y, height, grounded ? 13 : 24, dt)
    camera.position.copy(view)
    camera.rotation.set(s.pitch, -s.yaw, 0, 'YXZ')
  }, -1)
  return (
    <>
      <TerrainBody key={chunk(h.x) + ',' + chunk(h.z)} x={chunk(h.x)} z={chunk(h.z)} />
      <RigidBody ccd position={initial} ref={body} colliders={false} enabledRotations={[false, false, false]}>
        <CapsuleCollider args={[0.48, 0.31]} />
      </RigidBody>
      {[
        ...s.w.buildings,
        ...Object.values(s.w.forts)
          .filter((f) => known(s.w, s.seat, f))
          .flatMap(cottages),
      ]
        .filter(
          (b) =>
            (solid(b) || (b.hp && ['Gate', 'Bridge', 'Drawbridge'].includes(b.kind))) && distance(b, h) < 35,
        )
        .map((b) => {
          const [x, z] = footprint(b),
            bridge = b.kind === 'Bridge' || (b.kind === 'Drawbridge' && b.open),
            half = b.royal
              ? 3.54
              : b.kind === 'Keep'
                ? 2.45
                : b.kind === 'Gate' || b.corner
                  ? 1.5
                  : b.kind === 'Wall'
                    ? b.tier === 2
                      ? 1.5
                      : 1.25
                    : b.kind === 'Well'
                      ? 1.12
                      : 1.66 + b.tier * 0.18
          return (
            <RigidBody
              type="fixed"
              key={
                b.x +
                ',' +
                b.z +
                '-' +
                b.kind +
                '-' +
                b.turn +
                '-' +
                b.corner +
                '-' +
                b.links +
                '-' +
                b.open +
                '-' +
                half
              }
              position={[
                b.x,
                bridge ? (b.kind === 'Bridge' ? 0.89 : level(s.w, b) - 0.065) : level(s.w, b) + half,
                b.z,
              ]}
              colliders={false}
            >
              {b.kind === 'Gate' && b.open ? (
                [-1.25, 1.25].map((q) => (
                  <CuboidCollider
                    key={q}
                    position={b.turn ? [0, 0, q] : [q, 0, 0]}
                    args={b.turn ? [0.38, half, 0.25] : [0.25, half, 0.38]}
                  />
                ))
              ) : (
                <CuboidCollider args={bridge ? [1.505, 0.225, 1.39] : [x, half, z]} />
              )}
              {!!b.links &&
                directions.map(([dx, dz], i) =>
                  b.links! & (1 << i) ? (
                    <CuboidCollider
                      key={i}
                      position={[dx, (b.tier === 2 ? 1.5 : 1.25) - half, dz]}
                      args={[dx ? 0.5 : 0.26, b.tier === 2 ? 1.5 : 1.25, dz ? 0.5 : 0.26]}
                    />
                  ) : null,
                )}
            </RigidBody>
          )
        })}
      {Object.values(s.w.forts)
        .filter((f) => known(s.w, s.seat, f) && f.status !== 'Ruins' && distance(f, h) < 35)
        .map((f) => (
          <RigidBody type="fixed" key={f.id} position={[f.x, level(s.w, f) + 1, f.z]} colliders={false}>
            <CuboidCollider args={[3.32, 1, 3.32]} />
          </RigidBody>
        ))}
      <Arms />
    </>
  )
}
function direction() {
  const x = +keys.has('KeyD') - +keys.has('KeyA'),
    z = +keys.has('KeyS') - +keys.has('KeyW'),
    n = Math.hypot(x, z) || 1
  const a = s.hero ? -s.yaw : s.yaw
  return [(x * Math.cos(a) + z * Math.sin(a)) / n, (z * Math.cos(a) - x * Math.sin(a)) / n]
}
function TownPlan({ cells, valid }: { cells: (Point & { kind?: string })[]; valid: boolean }) {
  const group = useMemo(() => {
    const b = new Batch()
    for (const p of cells) {
      const h = p.kind === 'Road' ? 0.14 : p.kind === 'Hall' ? 5 : tower(p.kind ?? '') ? 4 : 1.3
      b.add(
        'box',
        !valid ? '#ec5941' : p.kind === 'House' ? '#68d295' : p.kind === 'Road' ? '#ffe0a6' : '#59b5d9',
        p.x,
        level(s.w, p) + 0.13 + h / 2,
        p.z,
        2.68,
        h,
        2.68,
      )
    }
    return b.group()
  }, [cells, valid])
  return <Object3 group={group} />
}
function Sites() {
  const w = s.w,
    p = s.cursor,
    i = s.seat,
    tool = s.tool
  if (tool === 'March' || !tool) return null
  const plan = p ? preview(w, i, tool, s.anchor ?? p, p, s.vertical) : null
  const radius = protection[tool] ?? (tool === 'Market' ? 15 : 0)
  const color = plan?.reason || tool === 'Remove' ? '#ff4a40' : '#52ffac'
  return (
    <>
      {Object.entries(w.land).map(([id, owner]) => {
        const [x, z] = id.split(',').map(Number)
        if (Math.hypot(x - s.focus.x, z - s.focus.z) > 97) return null
        const y = level(w, { x, z }) + 0.098
        return (
          <group key={id} position={[x, y, z]}>
            {owner === i && <gridHelper args={[SIZE, 11, '#ecda9e', '#e3d097']} />}
            {[-1, 1].map((sign) => (
              <group key={sign}>
                <mesh position={[(sign * SIZE) / 2, 0, 0]}>
                  <boxGeometry args={[0.14, 0.12, SIZE]} />
                  <meshBasicMaterial color={owner === i ? '#ffd476' : '#ff7359'} />
                </mesh>
                <mesh position={[0, 0, (sign * SIZE) / 2]}>
                  <boxGeometry args={[SIZE, 0.12, 0.14]} />
                  <meshBasicMaterial color={owner === i ? '#ffd476' : '#ff7359'} />
                </mesh>
              </group>
            ))}
          </group>
        )
      })}
      {p && radius > 0 && (
        <mesh position={[p.x, level(w, p) + 0.16, p.z]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[radius - 0.16, radius, 64]} />
          <meshBasicMaterial color="#92f8ff" transparent opacity={0.85} />
        </mesh>
      )}
      {plan && plan.cells.length > 60 ? (
        <TownPlan cells={plan.cells} valid={!plan.reason} />
      ) : (
        plan?.cells.map((t, j) => {
          const ditch = tool === 'Ditch'
          const wall = tool === 'Wall' || ditch || tool === 'Gate',
            tall = !['Road', 'Bridge', 'Farm', 'Ditch', 'Remove', 'Canal', 'Moat'].includes(t.kind ?? tool)
          const y = Math.max(0.08, level(w, t))
          const tint =
            plan?.reason || !t.kind
              ? color
              : t.kind === 'House'
                ? '#65d484'
                : t.kind === 'Market'
                  ? '#4aabdb'
                  : t.kind === 'Road'
                    ? '#ebd29b'
                    : '#f8b83d'
          return (
            <group key={j} position={[t.x, y + 0.15, t.z]}>
              <mesh rotation-x={-Math.PI / 2}>
                <planeGeometry args={[2.89, 2.89]} />
                <meshBasicMaterial transparent opacity={0.58} color={tint} depthWrite={false} />
              </mesh>
              {(wall || tall) && (
                <mesh position-y={ditch ? 0.12 : wall ? 1 : 0.7}>
                  <boxGeometry
                    args={
                      wall
                        ? (t.turn ?? plan.turn)
                          ? [0.5, ditch ? 0.22 : 2, 3]
                          : [3, ditch ? 0.22 : 2, 0.5]
                        : [2.3, tower(tool) ? 3.8 : 2.3, 2]
                    }
                  />
                  <meshBasicMaterial transparent depthWrite={false} color={color} opacity={0.48} />
                </mesh>
              )}
            </group>
          )
        })
      )}
    </>
  )
}
function Play() {
  const { camera, gl } = useThree(),
    canvas = gl.domElement,
    w = s.w
  useEffect(() => {
    if (camera instanceof T.PerspectiveCamera) {
      camera.fov = s.hero ? 73 : 53
      camera.updateProjectionMatrix()
    }
  }, [camera, s.hero])
  const sun = useRef<T.DirectionalLight>(null)
  const target = useMemo(() => new T.Object3D(), [])
  const glide = useRef({ vx: 0, vz: 0, zoom: s.zoom, yaw: s.yaw, y: 1, focus: s.focus })
  const [area, setArea] = useState([chunk(s.focus.x), chunk(s.focus.z)])
  const [cx, cz] = area
  const site = s.anchor ?? s.cursor
  const planCenter = site && ['Citadel', 'Kingdom'].includes(s.tool) ? lot(site) : ''
  const clearing = useMemo(() => {
    const all = [
      ...w.buildings.map((b) => [b.x, b.z, b.kind === 'Keep' ? 10 : 2.05]),
      ...Object.values(w.forts)
        .filter((f) => known(w, s.seat, f))
        .flatMap((f) => [
          [f.x, f.z, f.status === 'Active' ? cityRadius(f) + 2 : 7],
          ...(f.crown?.posts ?? []).map((id) => {
            const p = decode(id)
            return [p.x, p.z, 10]
          }),
        ]),
    ]
    if (planCenter) {
      const plot = decode(planCenter)
      all.push([plot.x, plot.z, s.tool === 'Kingdom' ? 32.25 : 17.25])
    }
    return (i: number, j: number) =>
      all
        .filter(([x, z, r]) => Math.abs(x - 48 * i) < 24 + r && Math.abs(z - 48 * j) < 24 + r)
        .map((a) => a.join(','))
        .join(';')
  }, [
    planCenter,
    planCenter ? s.tool : '',
    w.buildings.length,
    JSON.stringify(w.buildings.map((b) => [b.x, b.z])),
    JSON.stringify(
      Object.values(w.forts)
        .filter((f) => known(w, s.seat, f))
        .map((f) => [f.id, f.status, f.crown?.rank, f.crown?.posts]),
    ),
  ])
  const structure = useMemo(
    () => town(w, { x: cx * 48, z: cz * 48 }, s.seat),
    [
      cx,
      cz,
      w.seed,
      s.seat,
      JSON.stringify(
        w.buildings
          .filter((b) => Math.abs(b.x - cx * 48) < 111 && Math.abs(b.z - cz * 48) < 111)
          .map((b) => [
            b.x,
            b.z,
            b.kind,
            !!b.hp,
            b.tier,
            b.owner,
            b.royal,
            b.planned,
            b.turn,
            b.corner,
            b.links,
            b.open,
          ]),
      ),
      JSON.stringify(
        Object.values(w.forts)
          .filter(
            (f) => known(w, s.seat, f) && Math.abs(f.x - cx * 48) < 210 && Math.abs(f.z - cz * 48) < 210,
          )
          .map((f) => [
            f.id,
            f.status,
            f.mustered,
            Object.keys(f.breaches ?? {}).filter((k) => !f.breaches![k]),
            f.crown?.rank,
            f.crown?.plots,
            Math.floor(f.court.pop / ((f.crown?.rank ?? 0) >= 2 ? 100 : 9)),
          ]),
      ),
      JSON.stringify(w.rocks),
    ],
  )
  useEffect(() => {
    if (sun.current) {
      sun.current.shadow.autoUpdate = false
      sun.current.shadow.needsUpdate = true
    }
  }, [structure, clearing, cx, cz])
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.11),
      p = s.hero ? s.w.v[s.seat].hero : s.focus
    tide.value = state.clock.elapsedTime
    // Keep shadow resolution local even thousands of metres from the origin.
    if (sun.current) {
      const x = Math.round(p.x / 6) * 6,
        z = Math.round(p.z / 6) * 6
      if (target.position.x !== x || target.position.z !== z) sun.current.shadow.needsUpdate = true
      target.position.set(x, 0, z)
      sun.current.position.set(x - 27, 42, z + 23)
    }
    if (!s.hero) {
      const g = glide.current
      const ground = Math.max(0, terrain(mapSeed(w), p.x, p.z))
      if (g.focus !== p) Object.assign(g, { vx: 0, vz: 0, y: ground, yaw: s.yaw, zoom: s.zoom, focus: p })
      if (!s.pause) {
        const [x, z] = direction()
        g.vx = T.MathUtils.damp(g.vx, x * g.zoom * 0.59, 14, dt)
        g.vz = T.MathUtils.damp(g.vz, z * g.zoom * 0.59, 14, dt)
        p.x += g.vx * dt
        p.z += g.vz * dt
        s.yaw += (+keys.has('KeyQ') - +keys.has('KeyE')) * dt * 1.7
      } else g.vx = g.vz = 0
      const y = (g.y = T.MathUtils.damp(g.y, ground, 6, dt)),
        a = (g.yaw = T.MathUtils.damp(g.yaw, s.yaw, 19, dt)),
        l = (g.zoom = T.MathUtils.damp(g.zoom, s.zoom, 15, dt))
      camera.position.set(p.x + l * 0.75 * Math.sin(a), y + l * 0.69, p.z + l * 0.75 * Math.cos(a))
      camera.lookAt(p.x, y, p.z)
    }
    if (chunk(p.x) !== cx || chunk(p.z) !== cz) {
      setArea([chunk(p.x), chunk(p.z)])
      cmd('explore', { x: p.x, z: p.z })
    }
  })
  useEffect(() => {
    let drag = false,
      px = 0,
      py = 0
    const ray = new T.Raycaster(),
      v = new T.Vector3(),
      plane = new T.Plane(new T.Vector3(0, 1, 0), -1)
    function plot(e: MouseEvent) {
      ray.setFromCamera(
        new T.Vector2((2 * e.clientX) / innerWidth - 1, 1 - (2 * e.clientY) / innerHeight),
        camera,
      )
      plane.constant = -1
      for (let i = 0; i < 3; i++) {
        ray.ray.intersectPlane(plane, v)
        plane.constant = -Math.max(0, terrain(mapSeed(s.w), v.x, v.z))
      }
      return { x: snap(v.x), z: snap(v.z) }
    }
    function hover(p: Point) {
      if (!s.tool || s.tool === 'March') return
      if (!s.cursor || distance(s.cursor, p) > 0) {
        s.cursor = p
        update()
      }
    }
    function move(e: MouseEvent) {
      if (s.pause) return
      if (s.hero && (document.pointerLockElement || e.buttons === 2)) {
        // Browsers can send a cursor warp when pointer lock takes effect.
        if (Math.abs(e.movementX) > innerWidth * 0.25 || Math.abs(e.movementY) > innerHeight * 0.25) return
        s.yaw += e.movementX * 0.003
        s.pitch = T.MathUtils.clamp(s.pitch - e.movementY * 0.003, -1.35, 1.35)
      } else if (!s.hero) {
        if (drag) {
          s.yaw -= (e.clientX - px) * 0.008
          s.zoom = T.MathUtils.clamp(s.zoom + (e.clientY - py) * 0.06, 10, 100)
          px = e.clientX
          py = e.clientY
        }
        hover(plot(e))
      }
    }
    function down(e: MouseEvent) {
      if (s.pause) return
      if (e.button === 2 && s.hero) {
        cmd('guard', { j: 1 })
        return
      }
      if (e.button === 2) {
        drag = true
        px = e.clientX
        py = e.clientY
        return
      }
      if (s.hero) {
        if (!document.pointerLockElement) canvas.requestPointerLock()?.catch(() => {})
        const h = s.w.v[s.seat].hero
        if (
          !h.block &&
          !h.carry &&
          (h.ready ?? 0) <= s.w.frame &&
          performance.now() - swing > (s.weapon === 'Sword' ? 380 : 850)
        ) {
          swing = performance.now()
          cmd('attack', { x: Math.sin(s.yaw), z: -Math.cos(s.yaw), value: s.weapon })
        }
        return
      }
      const p = plot(e)
      if (s.tool === 'March') {
        cmd('march', p)
        s.tool = ''
      } else if (s.tool) {
        s.anchor = p
        s.cursor = p
      } else {
        s.selection = p
        s.panel = ''
      }
      update()
    }
    function up(e: MouseEvent) {
      drag = false
      if (s.hero && e.button === 2) cmd('guard', { j: 0 })
      if (!s.anchor || e.button !== 0) return
      const a = s.anchor
      s.anchor = null
      if (e.target === canvas && s.tool && !s.pause && !s.hero) {
        const p = plot(e)
        s.cursor = null
        cmd('build', { ...a, endX: p.x, endZ: p.z, value: s.tool, j: s.vertical ? 1 : 0 })
      }
      update()
    }
    function wheel(e: WheelEvent) {
      if (!s.hero && !s.pause) s.zoom = T.MathUtils.clamp(s.zoom + e.deltaY * 0.025, 10, 100)
    }
    canvas.onmouseleave = () => {
      if (s.cursor && !s.anchor) {
        s.cursor = null
        update()
      }
    }
    canvas.onmousemove = move
    canvas.onmousedown = down
    window.addEventListener('mouseup', up)
    canvas.onwheel = wheel
    canvas.oncontextmenu = (e) => e.preventDefault()
    return () => {
      canvas.onmouseleave =
        canvas.onmousemove =
        canvas.onmousedown =
        canvas.onwheel =
        canvas.oncontextmenu =
          null
      window.removeEventListener('mouseup', up)
    }
  }, [camera, canvas])
  const tiles = []
  for (let i = cx - 2; i <= cx + 2; i++)
    for (let j = cz - 2; j <= cz + 2; j++)
      if (Math.abs(cx - i) + Math.abs(cz - j) < 4)
        tiles.push(<Tile key={i + ',' + j} x={i} z={j} seed={mapSeed(w)} cleared={clearing(i, j)} />)
  const v = w.v[s.seat]
  return (
    <>
      <color attach="background" args={['#c3dce3']} />
      <fog attach="fog" args={['#c3dce3', s.hero ? 32 : 67, s.hero ? 100 : 157]} />
      <Backdrop landscape={structure} clearing={clearing} />
      <hemisphereLight layers-mask={3} args={['#fff7eb', '#a69fa9', 1.95]} />
      <primitive object={target} />
      <directionalLight
        layers-mask={3}
        target={target}
        ref={sun}
        shadow-camera-near={1}
        shadow-camera-far={120}
        shadow-normalBias={0.032}
        intensity={2.1}
        color="#ffe6c0"
        castShadow
        shadow-mapSize-width={1536}
        shadow-mapSize-height={1536}
        shadow-camera-top={35}
        shadow-camera-bottom={-35}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-bias={-0.0004}
      />
      <pointLight layers-mask={3} position={[v.x, 3, v.z + 3]} intensity={28} color="#ff8822" distance={8} />
      {tiles}
      <Object3 group={structure} />
      <Mobile />
      {w.buildings
        .filter((b) => b.hp && b.fleet?.length)
        .flatMap((b) =>
          b.fleet!.map((ship, n) => (
            <Vessel key={b.x + ',' + b.z + '-' + shipId(ship)} port={b.x + ',' + b.z} index={n} />
          )),
        )}
      <Effects />
      <mesh position={[cx * 48, -0.09, cz * 48]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[300, 300]} />
        <meshStandardMaterial color="#174b64" />
      </mesh>
      {w.events.map((e, i) =>
        e.kind === 'Flood' ? (
          <mesh key={i} position={[e.x, 1.24, e.z]}>
            <boxGeometry args={[23, 0.06, 48]} />
            <meshStandardMaterial color="#357680" transparent opacity={0.85} />
          </mesh>
        ) : null,
      )}
      {s.hero ? (
        <Suspense fallback={null}>
          <Physics updatePriority={-2} gravity={[0, -17, 0]} paused={s.pause} timeStep={1 / 60}>
            <Walker key={s.seat} />
          </Physics>
        </Suspense>
      ) : (
        <>
          <Sites />
        </>
      )}
    </>
  )
}
// Do not redraw a covered landscape while a guest waits in a room.
// On slow GPUs trade pixel density for input responsiveness.
function Resolution({ setScale }: { setScale: (n: number) => void }) {
  const sample = useRef({ count: 0, start: 0, stable: 0 })
  useFrame(({ clock, viewport }) => {
    const t = clock.elapsedTime,
      read = sample.current
    if (!read.start) {
      read.start = t
      return
    }
    read.count++
    if (t - read.start < 1.6) return
    const fps = read.count / (t - read.start)
    const current = viewport.dpr
    read.stable = fps > 59 ? read.stable + 1 : 0
    if (fps < 51 && current > 0.68) setScale(Math.max(0.66, current - (fps < 35 ? 0.24 : 0.12)))
    else if (read.stable >= 4 && current < Math.min(devicePixelRatio, 1.35)) {
      setScale(Math.min(devicePixelRatio, 1.35, current + 0.12))
      read.stable = 0
    }
    read.count = 0
    read.start = t
  })
  return null
}
export function Scene() {
  const [scale, setScale] = useState(Math.min(1.35, Math.max(1, devicePixelRatio)))
  return (
    <Canvas
      shadows="percentage"
      frameloop={s.screen === 'game' || s.screen === 'menu' ? 'always' : 'demand'}
      dpr={scale}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: s.screen === 'game' ? 53 : 40, near: 0.035, far: 220 }}
    >
      <Suspense fallback={null}>
        {s.screen === 'game' ? (
          <>
            <Resolution setScale={setScale} />
            <Play />
          </>
        ) : (
          <Vista />
        )}
      </Suspense>
    </Canvas>
  )
}
