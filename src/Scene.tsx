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
import { Batch, landscape, town, sky, vista } from './art'
import { s, cmd, update } from './session'
import {
  cottages,
  chunk,
  terrain,
  colors,
  snap,
  distance,
  footprint,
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
// One dynamic draw call for walking figures, status bars and projectiles.
function Mobile() {
  const mesh = useRef<T.InstancedMesh>(null)
  const actors = useMemo(() => new Map<number, { x: number; z: number; angle: number; stride: number }>(), [])
  const obj = useMemo(() => new T.Object3D(), [])
  const color = useMemo(() => new T.Color(), [])
  const cull = useMemo(
    () => ({ frustum: new T.Frustum(), pv: new T.Matrix4(), body: new T.Sphere(new T.Vector3(), 2.4) }),
    [],
  )
  useFrame((state, dt) => {
    const w = s.w,
      m = mesh.current!
    let k = 0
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
      if (k >= m.instanceMatrix.count) return
      obj.position.set(x, y, z)
      obj.rotation.set(tilt, r, 0, 'YXZ')
      obj.scale.set(a, b, d)
      obj.updateMatrix()
      m.setMatrixAt(k, obj.matrix)
      m.setColorAt(k++, color.set(c))
    }
    state.camera.updateMatrixWorld()
    cull.frustum.setFromProjectionMatrix(
      cull.pv.multiplyMatrices(state.camera.projectionMatrix, state.camera.matrixWorldInverse),
    )
    const present = new Set<number>()
    for (const u of [...w.citizens, ...w.units]) {
      const id = u.id!,
        guard = 'hp' in u
      if (distance(u, s.hero ? w.v[s.seat].hero : s.focus) > 84) continue
      cull.body.center.set(u.x, surface(w, u) + 0.9, u.z)
      if (!cull.frustum.intersectsSphere(cull.body)) continue
      present.add(id)
      let a = actors.get(id)
      if (!a) {
        a = { x: u.x, z: u.z, angle: 0, stride: 0 }
        actors.set(id, a)
      }
      const d = distance(a, u),
        amount = 1 - Math.exp(-dt * 10)
      if (d > 0.035) {
        a.angle = Math.atan2(u.x - a.x, u.z - a.z)
        a.stride += d * amount * 4
      } else if (guard) a.angle = u.facing ?? a.angle
      a.x += (u.x - a.x) * amount
      a.z += (u.z - a.z) * amount
      const y = surface(w, a),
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
        box(a!.x + dx * cs + dz * sn, y + dy, a!.z + dz * cs - dx * sn, sx, sy, sz, c, r, t)
      }
      for (const side of [-1, 1]) {
        part(0.109 * side, 0.22, side * walk * 0.088, 0.156, 0.43, 0.174, '#48352b', walk * side * 0.46)
        part(0.245 * side, 0.67, -side * walk * 0.11, 0.12, 0.4, 0.14, body, -side * walk * 0.5)
      }
      part(0, 0.62, 0, 0.43, 0.58, 0.33, body)
      part(0, 0.5, 0, 0.45, 0.08, 0.36, '#54362b')
      part(0, 1.02, 0, 0.33, 0.33, 0.32, '#df9866')
      part(0, 1.16, 0, 0.4, 0.18, 0.4, guard ? '#596b71' : '#713b1f')
      if (guard) {
        const hit = u.state === 'Fight' || u.state === 'Siege' || u.state === 'Breach'
        const t = hit ? Math.max(0, (u.cooldown ?? 0) - w.frame) / 5 : 0
        if (u.role === 'Archer') {
          part(0.32, 0.76, 0.25, 0.82, 0.07, 0.08, '#613522')
          part(0.32, 0.8, 0.27, 0.05, 0.05, 0.81, '#dad6cb')
        } else {
          part(0.34, 0.77, 0.24 + t * 0.36, 0.063, 1.42, 0.063, '#694634', 0.14 + t)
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
        const health = Math.max(0, Math.min(1, u.hp / (u.role === 'Archer' ? 62 : u.owner < 0 ? 48 : 90)))
        if (health < 0.98 || hit || u.owner < 0) {
          const ang = s.hero ? -s.yaw : s.yaw
          box(a.x, y + 1.75, a.z, 1.06, 0.09, 0.07, '#301f1c', ang)
          box(a.x, y + 1.76, a.z, health, 0.105, 0.09, u.owner < 0 ? '#ff4c3c' : '#77ec99', ang)
        }
      } else if (u.job === 'Trader') part(0, 0.7, -0.25, 0.42, 0.39, 0.28, '#865328')
      else part(0, 1.11, 0, 0.48, 0.07, 0.48, '#cd9034')
    }
    for (const id of actors.keys()) if (!present.has(id)) actors.delete(id)
    for (const p of w.bolts)
      box(p.x, surface(w, p) + 1, p.z, 0.085, 0.085, 1.48, '#fff2a7', Math.atan2(p.dx, p.dz))
    m.count = k
    if (k) {
      m.instanceMatrix.clearUpdateRanges()
      m.instanceMatrix.addUpdateRange(0, k * 16)
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) {
        m.instanceColor.clearUpdateRanges()
        m.instanceColor.addUpdateRange(0, k * 3)
        m.instanceColor.needsUpdate = true
      }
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
      <instancedMesh ref={mesh} args={[undefined, undefined, 10000]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial flatShading />
      </instancedMesh>
      <Object3 group={heroes} />
    </>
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
    a.translateX(0.41)
    a.translateY(-0.36 + Math.sin(clock.elapsedTime * 4) * 0.008)
    a.translateZ(-0.59)
    a.rotateZ(s.w.v[s.seat].hero.block ? 1.42 : 0.28)
    a.rotateX(-0.32 - Math.max(0, 1 - (performance.now() - swing) / 290) * 1.32)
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
          <mesh position-y={0.08}>
            <boxGeometry args={[0.02, 0.02, 0.81]} />
            <meshStandardMaterial color="#bbb" />
          </mesh>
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
  const initial = useMemo<[number, number, number]>(() => [h.x, ground(h) + 0.82, h.z], [])
  useFrame(({ camera, clock }, dt) => {
    if (!body.current || !s.hero || s.pause) return
    const a = body.current,
      p = a.translation(),
      y = ground(p) + 0.82
    if (distance(h, p) > 5) {
      a.setTranslation({ x: h.x, y: ground(h) + 0.82, z: h.z }, true)
      return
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
      (h.block ? 2.2 : h.mounted ? 10 : keys.has('ShiftLeft') ? 7 : 4.6) * (water ? 0.38 : h.carry ? 0.76 : 1)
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
    camera.position.set(
      p.x,
      Math.max(p.y, y) +
        0.84 +
        (h.mounted ? 0.94 : 0) +
        Math.sin(clock.elapsedTime * 10) * Math.min(dt, 0.025),
      p.z,
    )
    camera.rotation.set(s.pitch, -s.yaw, 0, 'YXZ')
  })
  return (
    <>
      <TerrainBody key={chunk(h.x) + ',' + chunk(h.z)} x={chunk(h.x)} z={chunk(h.z)} />
      <RigidBody ccd position={initial} ref={body} colliders={false} enabledRotations={[false, false, false]}>
        <CapsuleCollider args={[0.48, 0.31]} />
      </RigidBody>
      {[
        ...s.w.buildings,
        ...Object.values(s.w.forts)
          .filter((f) => distance(f, h) < 48)
          .flatMap(cottages),
      ]
        .filter((b) => (solid(b) || (b.hp && ['Gate', 'Bridge'].includes(b.kind))) && distance(b, h) < 35)
        .map((b) => {
          const [x, z] = footprint(b),
            bridge = b.kind === 'Bridge',
            half =
              b.kind === 'Keep'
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
              key={b.x + ',' + b.z + '-' + b.kind + '-' + b.turn + '-' + b.corner + '-' + b.open + '-' + half}
              position={[b.x, bridge ? 0.89 : level(s.w, b) + half, b.z]}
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
            </RigidBody>
          )
        })}
      {Object.values(s.w.forts)
        .filter((f) => f.status !== 'Ruins' && distance(f, h) < 35)
        .map((f) => (
          <RigidBody type="fixed" key={f.id} position={[f.x, level(s.w, f) + 1, f.z]} colliders={false}>
            <CuboidCollider args={[3.32, 1, 3.32]} />
          </RigidBody>
        ))}
      {s.w.rocks
        .filter((p) => distance(h, p) < 30)
        .map((p, i) => (
          <RigidBody type="fixed" key={i} position={[p.x, level(s.w, p) + 0.3, p.z]} colliders={false}>
            <CuboidCollider args={[0.78, 0.8, 0.78]} />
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
function Sites() {
  const w = s.w,
    p = s.cursor,
    i = s.seat,
    tool = s.tool
  if (tool === 'March' || !tool) return null
  const plan = p ? preview(w, i, tool, s.anchor ?? p, p, s.vertical) : null
  const radius =
    tool === 'Ditch'
      ? 10
      : tool === 'Shelter'
        ? 14
        : tool === 'Well'
          ? 11
          : tool === 'Watchtower'
            ? 16
            : tool === 'Market'
              ? 15
              : 0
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
      {plan?.cells.map((t, j) => {
        const wall = tool === 'Wall' || tool === 'Gate',
          tall = !['Road', 'Bridge', 'Farm', 'Ditch', 'Remove'].includes(tool)
        const y = Math.max(0.08, level(w, t))
        return (
          <group key={j} position={[t.x, y + 0.15, t.z]}>
            <mesh rotation-x={-Math.PI / 2}>
              <planeGeometry args={[2.89, 2.89]} />
              <meshBasicMaterial transparent opacity={0.58} color={color} depthWrite={false} />
            </mesh>
            {(wall || tall) && (
              <mesh position-y={wall ? 1 : 0.7}>
                <boxGeometry
                  args={
                    wall
                      ? (t.turn ?? plan.turn)
                        ? [0.5, 2, 3]
                        : [3, 2, 0.5]
                      : [2.3, tool === 'Watchtower' ? 3.8 : 2.3, 2]
                  }
                />
                <meshBasicMaterial transparent depthWrite={false} color={color} opacity={0.48} />
              </mesh>
            )}
          </group>
        )
      })}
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
  const [area, setArea] = useState([chunk(s.focus.x), chunk(s.focus.z)])
  const [cx, cz] = area
  const clearing = useMemo(() => {
    const all = [
      ...w.buildings.map((b) => [b.x, b.z, b.kind === 'Keep' ? 10 : 2.05]),
      ...Object.values(w.forts).map((f) => [f.x, f.z, f.status === 'Active' ? 10 : 7]),
    ]
    return (i: number, j: number) =>
      all
        .filter(([x, z, r]) => Math.abs(x - 48 * i) < 24 + r && Math.abs(z - 48 * j) < 24 + r)
        .map((a) => a.join(','))
        .join(';')
  }, [w.buildings.length, JSON.stringify(w.buildings.map((b) => [b.x, b.z])), Object.keys(w.forts).length])
  const structure = useMemo(
    () => town(w, { x: cx * 48, z: cz * 48 }),
    [
      cx,
      cz,
      w.seed,
      JSON.stringify(
        w.buildings
          .filter((b) => Math.abs(b.x - cx * 48) < 111 && Math.abs(b.z - cz * 48) < 111)
          .map((b) => [b.x, b.z, b.kind, !!b.hp, b.tier, b.owner, b.planned, b.turn, b.corner, b.open]),
      ),
      JSON.stringify(
        Object.values(w.forts).map((f) => [f.id, f.status, f.mustered, Math.floor(f.court.pop / 18)]),
      ),
      w.rocks.length,
    ],
  )
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.11),
      p = s.hero ? s.w.v[s.seat].hero : s.focus
    if (!s.hero) {
      if (!s.pause) {
        const [x, z] = direction()
        p.x += x * dt * s.zoom * 0.59
        p.z += z * dt * s.zoom * 0.59
        s.yaw += (+keys.has('KeyQ') - +keys.has('KeyE')) * dt * 1.7
      }
      const y = Math.max(0, terrain(mapSeed(w), p.x, p.z)),
        a = s.yaw,
        l = s.zoom
      const shake = s.w.events.some((e) => e.kind === 'Earthquake' && e.end - s.w.time > 40)
        ? 0.14 * Math.sin(state.clock.elapsedTime * 52)
        : 0
      camera.position.set(p.x + l * 0.75 * Math.sin(a), y + l * 0.69 + shake, p.z + l * 0.75 * Math.cos(a))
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
        s.yaw += e.movementX * 0.003
        s.pitch = T.MathUtils.clamp(s.pitch - e.movementY * 0.003, -1.35, 1.35)
      } else if (!s.hero) {
        if (drag) {
          s.yaw -= (e.clientX - px) * 0.008
          s.zoom = T.MathUtils.clamp(s.zoom + (e.clientY - py) * 0.06, 10, 76)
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
        if (performance.now() - swing > (s.weapon === 'Sword' ? 380 : 850)) {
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
      if (!s.hero && !s.pause) s.zoom = T.MathUtils.clamp(s.zoom + e.deltaY * 0.025, 10, 76)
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
      <color attach="background" args={['#ccbaa0']} />
      <fog attach="fog" args={['#c8b99f', 32, 100]} />
      <hemisphereLight args={['#fff4db', '#92919a', 1.76]} />
      <directionalLight
        position={[-10, 18, 6]}
        intensity={2.25}
        color="#ffe0b1"
        castShadow
        shadow-mapSize-width={1536}
        shadow-mapSize-height={1536}
        shadow-camera-top={35}
        shadow-camera-bottom={-35}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-bias={-0.0004}
      />
      <pointLight position={[v.x, 3, v.z + 3]} intensity={28} color="#ff8822" distance={8} />
      {tiles}
      <Object3 group={structure} />
      <Mobile />
      <Effects />
      <mesh position={[cx * 48, 0, cz * 48]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[300, 300]} />
        <meshStandardMaterial color="#32777f" />
      </mesh>
      {w.events.map((e, i) =>
        e.kind === 'Flood' ? (
          <mesh key={i} position={[0, 1.24, e.z]}>
            <boxGeometry args={[23, 0.06, 48]} />
            <meshStandardMaterial color="#357680" transparent opacity={0.85} />
          </mesh>
        ) : null,
      )}
      {s.hero ? (
        <Suspense fallback={null}>
          <Physics gravity={[0, -17, 0]} paused={s.pause} timeStep={1 / 60}>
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
  const sample = useRef({ count: 0, start: 0 })
  useFrame(({ clock, viewport }) => {
    const t = clock.elapsedTime,
      read = sample.current
    if (!read.start) {
      read.start = t
      return
    }
    read.count++
    if (t - read.start < 4) return
    const fps = read.count / (t - read.start)
    const current = viewport.dpr
    if (fps < 17 && current > 0.68) setScale(Math.max(0.66, current - 0.25))
    else if (fps > 46 && current < Math.min(devicePixelRatio, 1.35))
      setScale(Math.min(devicePixelRatio, 1.35, current + 0.15))
    read.count = 0
    read.start = t
  })
  return null
}
export function Scene() {
  const [scale, setScale] = useState(Math.min(1.35, Math.max(1, devicePixelRatio)))
  return (
    <Canvas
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
