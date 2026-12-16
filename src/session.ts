import { score, theme } from './music'
import Peer, { type DataConnection } from 'peerjs'
import { act, realm, step, migrate, parcel, chunk, type World, type Point, type Command } from './world'

let ctx: AudioContext | undefined
export function unlock() {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
}
export function sound(name: string) {
  if (!ctx || s.muted || !name) return
  const ac = ctx
  function tone(f: number, to: number, len: number, delay = 0, type: OscillatorType = 'sine', gain = 0.07) {
    const a = ac.createOscillator(),
      g = ac.createGain(),
      t = ac.currentTime + delay
    a.type = type
    a.frequency.setValueAtTime(f, t)
    a.frequency.exponentialRampToValueAtTime(to, t + len)
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    a.connect(g).connect(ac.destination)
    a.start(t)
    a.stop(t + len)
  }
  if (name === 'horn') {
    tone(130, 141, 1.6, 0, 'sawtooth', 0.045)
    tone(196, 212, 1.4, 0.2, 'triangle')
  }
  if (name === 'gold') {
    tone(1090, 1080, 0.35)
    tone(1540, 1510, 0.4, 0.09)
  }
  if (name === 'build') {
    tone(155, 36, 0.23, 0, 'triangle', 0.26)
    tone(143, 38, 0.19, 0.16, 'triangle', 0.25)
  }
  if (name === 'thunder')
    for (let i = 0; i < 20; i++) tone(45 + Math.random() * 68, 21, 1.9, i * 0.05, 'sawtooth', 0.032)
  if (name === 'clash') for (const f of [663, 1428, 2550, 3470]) tone(f, f * 0.96, 0.46, 0, 'triangle')
  if (name === 'fire')
    for (let i = 0; i < 26; i++) tone(100 + Math.random() * 450, 42, 0.07, Math.random(), 'square', 0.018)
}
async function digest(w: World) {
  const a = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(w)))
  return Array.from(new Uint8Array(a), (v) => v.toString(16).padStart(2, '0')).join('')
}
function db(write?: World) {
  return new Promise<World | undefined>((resolve, reject) => {
    const request = indexedDB.open('pact-realm', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('realms')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const d = request.result,
        t = d.transaction('realms', write ? 'readwrite' : 'readonly'),
        store = t.objectStore('realms')
      const op = write ? store.put(write, 'last') : store.get('last')
      t.oncomplete = () => {
        resolve(write || (op.result as World))
        d.close()
      }
      t.onabort = () => reject(t.error)
    }
  })
}
export async function save(silent = false) {
  try {
    await db(s.w)
    s.saved = true
    if (!silent) toast('Realm saved on this device')
  } catch {
    toast('Browser save failed. Export a file instead.')
  }
}
export async function loadGame() {
  try {
    const w = await db()
    if (w) host(w)
    else toast('No saved realm yet')
  } catch {
    toast('Unable to open the save')
  }
}
export async function exportGame() {
  const world = s.screen === 'game' ? structuredClone(s.w) : await db()
  if (!world) return toast('No saved realm yet')
  const file = new Blob([JSON.stringify({ version: 1, world, sha256: await digest(world) })], {
    type: 'application/json',
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = 'pact-and-plunder.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export async function importGame(file: File) {
  try {
    const { world, sha256, version } = JSON.parse(await file.text())
    if (version !== 1 || sha256 !== (await digest(world))) throw Error()
    if (
      !Array.isArray(world.v) ||
      world.v.length < 1 ||
      world.v.length > 4 ||
      !['buildings', 'units', 'rocks', 'events'].every((k) => Array.isArray(world[k])) ||
      !world.forts ||
      typeof world.seed !== 'string'
    )
      throw Error()
    host(world)
  } catch {
    toast('Save rejected · invalid format or SHA-256 mismatch')
  }
}
export const s = {
  screen: location.hash.slice(1).match(/^[A-Z]{4}$/) ? 'join' : 'menu',
  panel: '',
  saved: false,
  speed: 1,
  muted: localStorage.mute === 'yes',
  music: localStorage.music !== 'off',
  w: realm('Valiant', ['Harborkeep']),
  seat: 0,
  code: '',
  online: '',
  guest: false,
  claims: {} as Record<number, string>,
  id: 'host',
  started: false,
  hero: false,
  weapon: 'Sword',
  tool: '',
  vertical: false,
  cursor: null as Point | null,
  anchor: null as Point | null,
  selectedLot: { x: 0, z: 0 },
  atlas: { x: 0, z: 0 },
  selection: null as Point | null,
  focus: { x: -18, z: 0 },
  yaw: 0.44,
  pitch: -0.12,
  zoom: 30,
  toast: '',
  pause: false,
  turn: sessionStorage.turn || '',
  username: sessionStorage.turnuser || '',
  credential: sessionStorage.turnpass || '',
}
let version = 0
const listeners = new Set<() => void>()
export const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}
export const snapshot = () => version
export function update() {
  version++
  listeners.forEach((f) => f())
}
let timeout = 0
export function toast(msg: string) {
  s.toast = msg
  update()
  clearTimeout(timeout)
  timeout = window.setTimeout(() => {
    s.toast = ''
    update()
  }, 3100)
}
db()
  .then((w) => {
    s.saved = !!w
    update()
  })
  .catch(() => toast('Local storage unavailable'))
export function center(p: Point) {
  s.cursor = s.anchor = null
  s.tool = ''
  s.focus = { x: p.x, z: p.z }
  s.selection = null
  s.panel = ''
  update()
}
export const canAccelerate = () => !s.guest && !s.hero && !peers.length
export function resetView() {
  s.speed = 1
  s.hero = false
  s.yaw = 0.44
  s.zoom = 30
  s.tool = ''
  s.pause = false
  document.exitPointerLock?.()
  center(s.w.v[s.seat] || s.w.v[0])
}
export function pause() {
  if (s.hero) cmd('guard', { j: 0 })
  s.anchor = null
  s.pause = !s.pause
  s.panel = ''
  document.exitPointerLock?.()
  update()
}
export function toggleHero() {
  if (s.hero) cmd('guard', { j: 0 })
  s.cursor = s.anchor = null
  s.hero = !s.hero
  s.speed = 1
  s.tool = ''
  s.panel = ''
  s.selection = null
  if (s.hero) {
    s.yaw = 0.26
    s.pitch = 0.02
    document
      .querySelector('canvas')
      ?.requestPointerLock()
      ?.catch(() => {})
  } else {
    document.exitPointerLock?.()
    center(s.w.v[s.seat].hero)
    s.yaw = 0.44
  }
  update()
}
let peer: Peer | undefined,
  link: DataConnection | undefined,
  peers: DataConnection[] = [],
  dirty = false
function close() {
  const old = peer
  peer = undefined
  old?.destroy()
  link = undefined
  peers = []
  s.claims = {}
  s.online = ''
  s.code = ''
  s.started = false
  s.guest = false
  s.id = 'host'
  s.seat = 0
}
export function menu() {
  close()
  s.screen = 'menu'
  resetView()
  history.replaceState(null, '', location.pathname)
  update()
}
function options() {
  const iceServers: RTCIceServer[] = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] },
  ]
  if (/^turns?:/i.test(s.turn))
    iceServers.push({ urls: s.turn, username: s.username, credential: s.credential })
  return { config: { iceServers } }
}
// Each reliable ordered channel needs its own baseline. Skip unchanged terrain
// and courts, including on frequent position updates, without starving new peers.
const baselines = new WeakMap<DataConnection, { buildings: string; forts: string }>()
function broadcast() {
  dirty = false
  if (!peers.length) return
  const { buildings, forts, domains, ...state } = s.w
  const next = { buildings: JSON.stringify(buildings), forts: JSON.stringify(forts) }
  for (const c of peers)
    if (c.open && c.dataChannel.bufferedAmount < 200000) {
      const old = baselines.get(c)
      const w = {
        ...state,
        ...(old?.buildings === next.buildings ? {} : { buildings }),
        ...(old?.forts === next.forts ? {} : { forts, domains }),
      }
      c.send({ w, claims: s.claims, started: s.started })
      baselines.set(c, next)
    }
}
function claim(id: string, i: number) {
  if (!Number.isInteger(i) || !s.w.v[i] || s.claims[i]) return
  for (const [key, val] of Object.entries(s.claims)) if (val === id) delete s.claims[+key]
  s.claims[i] = id
  if (id === 'host') {
    s.seat = i
    resetView()
  }
  broadcast()
  update()
}
export function choose(i: number) {
  if (s.guest) link?.send({ claim: i })
  else claim('host', i)
}
export function cycle() {
  for (let i = 1; i < s.w.v.length; i++) {
    const n = (s.seat + i) % s.w.v.length
    if (!s.claims[n]) return choose(n)
  }
  toast('No open village seats')
}
export function cmd(type: string, extra: Omit<Command, 'type'> = {}) {
  const c = { type, ...extra }
  if (s.guest) {
    if (link?.open) link.send({ c })
    return
  }
  const seq = s.w.seq
  act(s.w, s.seat, c)
  dirty = true
  if (s.w.seq !== seq) sound(s.w.sound)
  if (type !== 'move') update()
}
function connect(hosting: boolean) {
  const name = 'pact-plunder-v3-' + s.code
  const p = (peer = hosting ? new Peer(name, options()) : new Peer(options()))
  s.online = 'Connecting…'
  p.on('error', (err) => {
    if (peer !== p) return
    if (hosting && err.type === 'unavailable-id' && !s.started) {
      host(s.w)
      return
    }
    s.online = hosting ? 'Offline · local play available' : 'Room unavailable · check code and relay'
    update()
  })
  p.on('disconnected', () => {
    if (peer === p) {
      s.online = 'Signaling offline'
      update()
    }
  })
  p.on('open', (id) => {
    if (peer !== p) return
    if (hosting) {
      s.online = 'Online'
      update()
      return
    }
    s.id = id
    const c = (link = p.connect(name, { reliable: true }))
    c.on('open', () => {
      s.online = 'Online'
      update()
    })
    c.on('data', (packet: any) => {
      if (peer !== p) return
      if (packet.motion) {
        if (s.started) {
          s.w.units = packet.units
          s.w.bolts = packet.bolts
          s.w.citizens = packet.citizens
          s.w.frame = packet.frame
        }
        return
      }
      const before = s.w.seq
      s.w = { ...s.w, ...packet.w }
      s.claims = packet.claims
      s.started = packet.started
      const seat = Object.values(s.claims).includes(id)
        ? Number(Object.keys(s.claims).find((k) => s.claims[+k] === id))
        : -1
      const screen = seat >= 0 && s.started ? 'game' : 'lobby'
      if (screen !== s.screen || seat !== s.seat) {
        s.seat = seat
        s.screen = screen
        resetView()
      } else if (s.w.seq !== before) sound(s.w.sound)
      update()
    })
    c.on('close', () => {
      if (peer === p) {
        menu()
        toast('Host disconnected')
      }
    })
  })
  if (hosting)
    p.on('connection', (c) => {
      c.on('open', () => {
        peers.push(c)
        broadcast()
      })
      c.on('data', (data: any) => {
        if (peer !== p || !data) return
        if (typeof data.claim === 'number') {
          claim(c.peer, data.claim)
          return
        }
        const seat = Object.keys(s.claims).find((k) => s.claims[+k] === c.peer)
        if (!s.started || seat === undefined || !data.c || typeof data.c.type !== 'string') return
        const { type, x, z, value, j, endX, endZ } = data.c
        if (
          [x, z, endX, endZ].some(
            (n) => n !== undefined && (!Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER),
          ) ||
          (value !== undefined && typeof value !== 'string') ||
          (j !== undefined && !Number.isInteger(j))
        )
          return
        act(s.w, +seat, { type, x, z, value, j, endX, endZ })
        dirty = true
        update()
      })
      c.on('close', () => {
        if (peer !== p) return
        peers = peers.filter((t) => t !== c)
        for (const k in s.claims) if (s.claims[k] === c.peer) delete s.claims[k]
        broadcast()
        update()
      })
    })
}
export function host(w: World) {
  close()
  s.speed = 1
  s.w = migrate(w)
  for (const v of s.w.v) v.hero.block = false
  s.claims[0] = 'host'
  s.code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) =>
    String.fromCharCode(65 + (n % 26)),
  ).join('')
  s.screen = 'lobby'
  resetView()
  connect(true)
  update()
}
export function join(code: string) {
  close()
  s.guest = true
  s.code = code
  connect(false)
  update()
}
export function start() {
  s.screen = 'game'
  s.started = true
  resetView()
  broadcast()
  sound('horn')
  update()
}
export async function copyRoom() {
  try {
    await navigator.clipboard.writeText(location.origin + location.pathname + '#' + s.code)
    toast('Invite link copied')
  } catch {
    toast('Share room code ' + s.code)
  }
}
setInterval(() => {
  if (!s.guest && dirty && peers.length) broadcast()
}, 150)
let simulatedAt = performance.now()
setInterval(() => {
  const now = performance.now()
  if (s.screen !== 'game' || s.guest || (s.pause && !peers.length)) {
    simulatedAt = now
    return
  }
  // Catch up after slow frames, with a ceiling after sleeping or minimizing.
  const count = Math.floor((now - simulatedAt) / 200)
  if (count < 1) return
  simulatedAt += count * 200
  const seq = s.w.seq,
    second = s.w.time
  // Keep multiplayer and first-person physics on normal time.
  if (peers.length || s.hero) s.speed = 1
  for (let n = 0; n < Math.min(count, 10) * s.speed; n++) step(s.w)
  if (s.w.time !== second) {
    if (s.w.seq !== seq) sound(s.w.sound)
    if (s.w.events.some((e) => e.kind === 'Wildfire')) sound('fire')
    if (Math.floor(s.w.time / 30) > Math.floor(second / 30)) void save(true)
    broadcast()
    update()
  } else {
    if (s.w.seq !== seq) update()
    for (const c of peers)
      if (c.open && c.dataChannel.bufferedAmount < 100000)
        c.send({ motion: true, units: s.w.units, bolts: s.w.bolts, citizens: s.w.citizens, frame: s.w.frame })
  }
}, 200)
window.addEventListener('pagehide', () => {
  if (s.screen === 'game' && !s.guest) void save(true)
})
setInterval(() => {
  if (ctx?.state === 'running')
    score(ctx, s.music && !s.muted && s.screen === 'game' && !s.pause ? theme(s.w, s.seat) : null)
}, 95)
