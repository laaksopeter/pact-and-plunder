import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  Physics,
  RigidBody,
  CuboidCollider,
  CapsuleCollider,
  type RapierRigidBody,
} from '@react-three/rapier'
import { useMemo, useState, useEffect, useRef, Suspense } from 'react'
import * as T from 'three'
import { Batch, landscape, town, sky, vista } from './art'
import { s, cmd, update } from './session'
import { chunk, terrain, colors, snap, distance, type Point } from './world'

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
function Tile({ x, z, seed }: { x: number; z: number; seed: string }) {
  const group = useMemo(() => landscape(seed, x, z), [x, z, seed])
  return <Object3 group={group} />
}
function Mobile() {
  const w = s.w
  const group = useMemo(() => {
    const b = new Batch()
    w.units.forEach((u) =>
      b.person(u.x, Math.max(0.1, terrain(w.seed, u.x, u.z)), u.z, colors[u.owner] || '#c92312'),
    )
    w.v.forEach((v, i) => {
      const h = v.hero,
        y = terrain(w.seed, h.x, h.z)
      if (i !== s.seat || !s.hero) {
        if (h.mounted) b.horse(h.x, y, h.z)
        b.person(h.x, y + (h.mounted ? 1.25 : 0), h.z, colors[i])
      }
    })
    return b.group()
  }, [w.time, w.seq, s.hero, s.seat, JSON.stringify(w.v.map((v) => v.hero))])
  return <Object3 group={group} />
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
        const y = terrain(w.seed, e.x, e.z)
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
    a.rotateZ(0.28)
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
function Walker() {
  const body = useRef<RapierRigidBody>(null),
    last = useRef(0),
    sent = useRef(0),
    h = s.w.v[s.seat].hero
  const ground = (p: Point) => {
    const water = s.w.events.some((e) => e.kind === 'Flood' && Math.abs(p.z - e.z) < 25)
    return Math.max(
      water ? 1.24 : -0.36,
      terrain(s.w.seed, p.x, p.z),
      s.w.buildings.some((b) => b.kind === 'Bridge' && b.hp && distance(b, p) < 2) ? 1.12 : -2,
    )
  }
  const initial = useMemo<[number, number, number]>(() => [h.x, ground(h) + 0.82, h.z], [])
  useFrame(({ camera, clock }, dt) => {
    if (!body.current || !s.hero) return
    const a = body.current,
      p = a.translation(),
      y = ground(p) + 0.82
    if (distance(h, p) > 5) {
      a.setTranslation({ x: h.x, y: ground(h) + 0.82, z: h.z }, true)
      return
    }
    let vy = a.linvel().y
    if (p.y <= y + 0.045 && vy <= 0) {
      a.setTranslation({ ...p, y }, true)
      vy = keys.has('Space') ? 6.5 : 0
    }
    const [x, z] = direction(),
      speed = h.mounted ? 10 : keys.has('ShiftLeft') ? 7 : 4.6
    a.setLinvel({ x: x * speed, y: vy, z: z * speed }, true)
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
      <RigidBody position={initial} ref={body} colliders={false} enabledRotations={[false, false, false]}>
        <CapsuleCollider args={[0.48, 0.31]} />
      </RigidBody>
      {s.w.buildings
        .filter((b) => b.hp && b.kind !== 'Road' && b.kind !== 'Bridge' && distance(b, h) < 32)
        .map((b) => (
          <RigidBody
            type="fixed"
            key={b.x + ',' + b.z}
            position={[b.x, terrain(s.w.seed, b.x, b.z) + 1, b.z]}
            colliders={false}
          >
            <CuboidCollider
              args={[b.kind === 'Keep' ? 2 : 1, 1, b.kind === 'Keep' ? 2 : b.kind === 'Wall' ? 0.25 : 1]}
            />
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
  const overlay = useRef<T.Group>(null)
  const structure = useMemo(
    () => town(w, { x: cx * 48, z: cz * 48 }),
    [cx, cz, w.seed, JSON.stringify(w.buildings), JSON.stringify(w.forts), w.rocks.length],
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
      const y = Math.max(0, terrain(w.seed, p.x, p.z)),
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
        plane.constant = -Math.max(0, terrain(s.w.seed, v.x, v.z))
      }
      return { x: snap(v.x), z: snap(v.z) }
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
        const p = plot(e)
        overlay.current?.position.set(p.x, Math.max(0.15, terrain(s.w.seed, p.x, p.z)) + 0.13, p.z)
      }
    }
    function down(e: MouseEvent) {
      if (s.pause) return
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
      } else if (s.tool) cmd('build', { ...p, value: s.tool })
      else {
        s.selection = p
        s.panel = ''
      }
      update()
    }
    function up() {
      drag = false
    }
    function wheel(e: WheelEvent) {
      if (!s.hero && !s.pause) s.zoom = T.MathUtils.clamp(s.zoom + e.deltaY * 0.025, 10, 76)
    }
    canvas.onmousemove = move
    canvas.onmousedown = down
    window.addEventListener('mouseup', up)
    canvas.onwheel = wheel
    canvas.oncontextmenu = (e) => e.preventDefault()
    return () => {
      canvas.onmousemove = canvas.onmousedown = canvas.onwheel = canvas.oncontextmenu = null
      window.removeEventListener('mouseup', up)
    }
  }, [camera, canvas])
  const tiles = []
  for (let i = cx - 2; i <= cx + 2; i++)
    for (let j = cz - 2; j <= cz + 2; j++)
      if (Math.abs(cx - i) + Math.abs(cz - j) < 4)
        tiles.push(<Tile key={i + ',' + j} x={i} z={j} seed={w.seed} />)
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
          <group ref={overlay}>
            <mesh rotation-x={-Math.PI / 2}>
              <planeGeometry args={[2.87, 2.87]} />
              <meshBasicMaterial color="#ffef98" transparent opacity={s.tool ? 0.54 : 0.17} />
            </mesh>
          </group>
          {s.tool && (
            <gridHelper
              position={[snap(s.focus.x) + 1.5, 1.08, snap(s.focus.z) + 1.5]}
              args={[90, 30, '#dfbf79', '#ddc88c']}
            />
          )}
        </>
      )}
    </>
  )
}
export function Scene() {
  return (
    <Canvas
      dpr={[1, 1.35]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: s.screen === 'game' ? 53 : 40, near: 0.035, far: 220 }}
    >
      <Suspense fallback={null}>{s.screen === 'game' ? <Play /> : <Vista />}</Suspense>
    </Canvas>
  )
}
