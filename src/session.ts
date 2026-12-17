import { GameClock } from './gameClock'
import { animate, replicate, enableDeltas, legacy, applyChanges, unpack } from './replication'
import { Battle } from './battle'
import { score, theme } from './music'
import Peer from 'peerjs'
import { directInvite, type Wire } from './direct'
import { checkpoint, savedThrough } from './autosave'
import { signature, readWorld, playerKey } from './checkpoints'
import { realm, migrate, parcel, chunk, type World, type Point, type Command } from './world'

const battle = new Battle()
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
export async function save(silent = false) {
  if (!s.w.party || s.seat < 0) return
  if (!silent && !s.guest) {
    battle.flush()
    broadcast(true)
  }
  try {
    await checkpoint(s.w, s.seat)
    s.saved = true
    if (!silent) toast('Realm saved on this device')
  } catch {
    toast('Browser save failed. Export a file instead.')
  }
}
export async function loadGame(id?: string) {
  try {
    await savedThrough().catch(() => {})
    const w = await readWorld(id)
    if (w) await host(w)
    else toast('No saved realm yet')
  } catch {
    toast('Unable to open the save')
  }
}
export async function exportGame() {
  if (s.screen !== 'game') await savedThrough().catch(() => {})
  battle.flush()
  const world = s.screen === 'game' ? structuredClone(s.w) : await readWorld()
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
    await host(world)
  } catch {
    toast('Save rejected · invalid format or SHA-256 mismatch')
  }
}
export const s = {
  screen: location.hash.slice(1).match(/^[A-Z]{4}$/) ? 'join' : 'menu',
  panel: '',
  saved: false,
  speed: 1,
  metrics: false,
  stepMs: 0,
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
  ready: false,
  signal: sessionStorage.signal || '',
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
readWorld()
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
export function cycleSpeed() {
  battle.interruptFastForward()
  s.speed = s.speed === 1 ? 3 : s.speed === 3 ? 10 : 1
  update()
}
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
  battle.interruptFastForward()
  if (s.hero) cmd('guard', { j: 0 })
  s.anchor = null
  s.pause = !s.pause
  s.panel = ''
  document.exitPointerLock?.()
  update()
}
export function toggleHero() {
  battle.interruptFastForward()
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
  link: Wire | undefined,
  peers: Wire[] = [],
  dirty = false
let session = 0,
  retries = 0,
  timer = 0,
  lastBackup = -1
let hostKey = ''
const identities = new WeakMap<Wire, string>()
let manual: ReturnType<typeof directInvite> | undefined
function close() {
  battle.stop()
  session++
  clearTimeout(timer)
  timer = 0
  retries = 0
  lastBackup = -1
  const old = peer
  peer = undefined
  manual?.cancel()
  manual = undefined
  const channels = link ? [...peers, link] : peers
  link = undefined
  peers = []
  for (const c of channels) c.close()
  old?.destroy()
  s.claims = {}
  s.online = ''
  s.code = ''
  s.started = false
  s.metrics = false
  s.stepMs = 0
  s.guest = false
  s.id = 'host'
  s.seat = 0
  s.ready = false
  dirty = false
}
export function menu() {
  battle.stop()
  if (s.screen === 'game' && s.seat >= 0) {
    // Queue the final full state synchronously, before closing the channels.
    if (!s.guest)
      for (const c of peers)
        if (c.open) {
          const packet = { w: s.w, claims: s.claims, started: s.started, snapshot: true }
          c.send(legacy(c) ? packet : { text: JSON.stringify(packet) })
        }
    void save(true)
  }
  close()
  s.screen = 'menu'
  resetView()
  window.history.replaceState(null, '', location.pathname)
  update()
}
function options() {
  const iceServers: RTCIceServer[] = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] },
  ]
  if (/^turns?:/i.test(s.turn))
    iceServers.push({ urls: s.turn, username: s.username, credential: s.credential })
  let u: URL | undefined
  try {
    if (s.signal) u = new URL(s.signal)
  } catch {
    toast('Check the PeerServer address in Network settings')
  }
  return {
    config: { iceServers },
    ...(u
      ? {
          host: u.hostname,
          path: u.pathname,
          port: Number(u.port) || (u.protocol === 'https:' ? 443 : 80),
          secure: u.protocol === 'https:',
        }
      : {}),
  }
}
// Ordered channels keep independent baselines. A late join always gets a full world.
const baselines = new WeakMap<Wire, { buildings: string; forts: string }>()
function broadcast(snapshot = false) {
  dirty = false
  if (!peers.length) return
  replicate(peers, s.w, s.claims, s.started, snapshot, false)
  if (!peers.some(legacy)) return
  const { buildings, forts, domains, ...state } = s.w
  const next = { buildings: JSON.stringify(buildings), forts: JSON.stringify(forts) }
  for (const c of peers)
    if (legacy(c) && c.open && (snapshot || c.dataChannel.bufferedAmount < 200000)) {
      const old = baselines.get(c)
      const w = {
        ...state,
        ...(old?.buildings === next.buildings ? {} : { buildings }),
        ...(old?.forts === next.forts ? {} : { forts, domains }),
      }
      c.send({ w, claims: s.claims, started: s.started, snapshot })
      baselines.set(c, next)
    }
}
export function reserved(i: number) {
  return !!s.w.party?.seats[i] && !s.claims[i]
}
export function releaseSeat(i: number) {
  if (s.guest || !reserved(i)) return
  delete s.w.party!.seats[i]
  broadcast()
  if (s.started) void save(true)
  update()
}
function claim(id: string, i: number, hash: string) {
  if (!hash || !Number.isInteger(i) || !s.w.v[i] || s.claims[i]) return
  const seats = s.w.party!.seats
  if (seats[i] && seats[i] !== hash) return
  for (const [key, val] of Object.entries(seats))
    if (val === hash) {
      delete seats[+key]
      delete s.claims[+key]
    }
  seats[i] = hash
  s.claims[i] = id
  if (id === 'host') {
    s.seat = i
    resetView()
  }
  broadcast()
  if (s.started) void save(true)
  update()
}
export function choose(i: number) {
  if (s.guest) link?.send({ claim: i })
  else claim('host', i, hostKey)
}
export function cycle() {
  for (let i = 1; i < s.w.v.length; i++) {
    const n = (s.seat + i) % s.w.v.length
    if (!s.claims[n] && !reserved(n)) return choose(n)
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
  battle.order(s.w, s.seat, c)
  if (type !== 'move' || s.w.seq !== seq || peers.some(legacy)) dirty = true
  if (s.w.seq !== seq) sound(s.w.sound)
  if (type !== 'move') update()
}
function welcome(c: Wire, epoch: number) {
  const hello = () => {
    if (epoch === session) c.send({ welcome: s.w.party!.id, identity: c.peer })
  }
  c.on('open', hello)
  if (c.open) hello()
  c.on('error', () => c.close())
  c.on('close', () => {
    if (epoch !== session) return
    peers = peers.filter((t) => t !== c)
    for (const k in s.claims)
      if (s.claims[k] === c.peer) {
        delete s.claims[k]
        battle.order(s.w, +k, { type: 'guard', j: 0 })
      }
    if (s.started) void save(true)
    broadcast()
    update()
  })
  c.on('data', async (data: any) => {
    if (epoch !== session || !data || !c.open) return
    if (!identities.has(c)) {
      if (typeof data.hello !== 'string' || data.hello.length !== 36) return
      const hash = await signature(data.hello)
      if (epoch !== session || !c.open || identities.has(c)) return
      if (hash === hostKey || peers.some((t) => identities.get(t) === hash)) {
        c.send({ busy: true })
        return
      }
      const slots = s.w.party!.seats
      if (peers.length >= 3 || !s.w.v.some((_, i) => !slots[i] || slots[i] === hash)) {
        c.send({ full: true })
        return
      }
      if (data.deltas === 1) enableDeltas(c)
      identities.set(c, hash)
      peers.push(c)
      battle.interruptFastForward()
      s.speed = 1
      const index = s.w.v.findIndex((_, i) => s.w.party!.seats[i] === hash)
      if (index >= 0) claim(c.peer, index, hash)
      else {
        broadcast()
        update()
      }
      return
    }
    if (typeof data.claim === 'number') return claim(c.peer, data.claim, identities.get(c)!)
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
    const seq = s.w.seq
    battle.order(s.w, +seat, { type, x, z, value, j, endX, endZ })
    if (type !== 'move' || s.w.seq !== seq || peers.some(legacy)) dirty = true
    if (type !== 'move') update()
  })
}
function retry(reason: string) {
  if (!s.guest || timer) return
  if (s.screen === 'game') void save(true)
  const code = s.code
  const attempts = retries + 1
  close()
  s.guest = true
  s.code = code
  s.seat = -1
  s.screen = 'join'
  s.pause = false
  s.hero = false
  document.exitPointerLock?.()
  retries = attempts
  const again = code && attempts <= 5
  s.online = again
    ? reason + ' · retrying ' + attempts + ' / 5'
    : reason + ' · Rejoin with a fresh code or load your last saved copy.'
  if (again)
    timer = window.setTimeout(
      () => {
        timer = 0
        connect(false)
      },
      Math.min(8000, 1000 * attempts),
    )
  update()
}
function receive(c: Wire, epoch: number) {
  link = c
  let first = true
  let inbox = Promise.resolve()
  c.on('data', (message: any) => {
    // Start decoding immediately, even if an earlier update is still waiting
    // on the browser. Commit the results strictly in send order.
    inbox = Promise.all([inbox, unpack(message)])
      .then(([, packet]) => deliver(packet))
      .catch(() => c.close())
  })
  function deliver(packet: any) {
    if (epoch !== session || c !== link || !packet) return
    if (packet.welcome) {
      s.id = packet.identity
      c.send({ hello: playerKey(packet.welcome), deltas: typeof DecompressionStream !== 'undefined' ? 1 : 0 })
      return
    }
    if (packet.busy || packet.full) {
      retries = 5
      retry(packet.busy ? 'This player is already connected' : 'Room full')
      return
    }
    if (packet.motion) {
      if (s.started && !first) {
        s.w.units = packet.delta ? applyChanges(s.w.units, packet.delta) : packet.units
        if (packet.heroes) animate(s.w, packet)
        else {
          s.w.bolts = packet.bolts
          s.w.citizens = packet.citizens
        }
        s.w.frame = packet.frame
      }
      return
    }
    if (!packet.w || !packet.claims) return
    const before = s.w.seq
    if (packet.w.delta) {
      packet.w.units = applyChanges(s.w.units, packet.w.delta)
      delete packet.w.delta
    }
    s.w = first ? packet.w : { ...s.w, ...packet.w }
    first = false
    retries = 0
    s.online = 'Online'
    s.ready = true
    s.claims = packet.claims
    s.started = packet.started
    const seat = s.w.v.findIndex((_, i) => s.claims[i] === s.id)
    const screen = seat >= 0 && s.started ? 'game' : 'lobby'
    const entered = screen !== s.screen || seat !== s.seat
    if (entered) {
      s.seat = seat
      s.screen = screen
      resetView()
    } else if (s.w.seq !== before) sound(s.w.sound)
    if (screen === 'game' && (entered || packet.snapshot || s.w.time - lastBackup >= 10)) {
      lastBackup = s.w.time
      void save(true)
    }
    update()
  }
  const lost = () => {
    if (epoch === session && link === c) retry('Host disconnected')
  }
  c.on('close', lost)
  c.on('error', lost)
}
function connect(hosting: boolean) {
  const epoch = session
  const name = 'pact-plunder-v4-' + s.code
  const p = (peer = new Peer(hosting ? name : crypto.randomUUID(), options()))
  s.online = 'Connecting…'
  // Some networks silently drop the signaling request without closing the socket.
  // A late open can still succeed. Leave existing data channels alone.
  window.setTimeout(() => {
    if (peer !== p || p.open || s.online !== 'Connecting…') return
    if (!hosting) return retry('Room service timed out')
    s.online = 'Room service offline · retry or use a direct invite'
    update()
  }, 15000)
  p.on('error', (err) => {
    if (peer !== p) return
    if (hosting && err.type === 'unavailable-id' && !s.started) {
      peer = undefined
      p.destroy()
      s.code = roomCode()
      connect(true)
      update()
      return
    }
    if (!hosting && !s.ready) {
      retry('Room unavailable')
      return
    }
    s.online = 'Signaling offline · use direct invite or retry'
    update()
  })
  p.on('disconnected', () => {
    if (p !== peer) return
    s.online = 'Signaling offline · direct connections can continue'
    update()
    window.setTimeout(() => {
      if (peer === p && p.disconnected && !p.destroyed) p.reconnect()
    }, 3000)
  })
  p.on('open', (id) => {
    if (peer !== p) return
    if (hosting || link?.open) {
      s.online = 'Online'
      update()
      return
    }
    s.id = id
    const c = p.connect(name, { reliable: true })
    receive(c, epoch)
    window.setTimeout(() => {
      if (epoch === session && link === c && !s.ready) retry('Connection timed out')
    }, 18000)
  })
  if (hosting)
    p.on('connection', (c) => {
      if (p === peer) welcome(c, epoch)
    })
}
function roomCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) =>
    String.fromCharCode(65 + (n % 26)),
  ).join('')
}
export async function host(w: World) {
  close()
  const epoch = session
  s.w = migrate(w)
  if (!s.w.party) s.w.party = { id: crypto.randomUUID(), seats: {} }
  const hash = await signature(playerKey(s.w.party.id))
  if (epoch !== session) return
  hostKey = hash
  for (const v of s.w.v) v.hero.block = false
  const seats = s.w.party.seats
  // On a different device, the file holder can reassign their own village in the lobby.
  const returning = s.w.v.findIndex((_, i) => seats[i] === hash)
  s.seat = returning >= 0 ? returning : s.w.v.findIndex((_, i) => !seats[i])
  if (s.seat >= 0) {
    seats[s.seat] = hash
    s.claims[s.seat] = 'host'
  }
  s.code = roomCode()
  s.screen = 'lobby'
  resetView()
  connect(true)
  update()
}
export function retrySignal() {
  if (s.guest || peers.length) return
  const old = peer
  peer = undefined
  old?.destroy()
  connect(true)
  update()
}
export function join(code: string) {
  close()
  s.guest = true
  s.seat = -1
  s.code = code
  connect(false)
  update()
}
export async function offerDirect() {
  manual?.cancel()
  const epoch = session
  manual = directInvite(options().config, (c) => welcome(c, epoch))
  return manual.offer()
}
export async function answerDirect(value: string) {
  close()
  s.guest = true
  s.seat = -1
  const epoch = session
  manual = directInvite(options().config, (c) => receive(c, epoch))
  // The host-side wire supplies the id used in claims for manual peers.
  s.id = crypto.randomUUID()
  s.online = 'Waiting for the host to accept'
  update()
  return manual.answer(value)
}
export async function acceptDirect(value: string) {
  if (!manual) throw Error()
  await manual.accept(value)
  manual = undefined
}
export function start() {
  if (s.guest || s.seat < 0) return
  s.screen = 'game'
  s.started = true
  resetView()
  broadcast(true)
  void save(true)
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
const clock = new GameClock()
setInterval(() => {
  const now = performance.now()
  if (s.screen !== 'game' || s.guest || (s.pause && !peers.length) || (document.hidden && s.speed === 10)) {
    battle.interruptFastForward()
    clock.due(now, s.w.frame, 0)
    return
  }
  if (peers.length || s.hero) s.speed = 1
  const count = clock.due(now, s.w.frame, s.speed)
  if (!count || battle.busy) return
  const world = s.w
  let seq = world.seq,
    second = world.time,
    frame = world.frame
  battle.advance(world, count, s.speed, (warning, elapsed, orders) => {
    if (world !== s.w) return
    s.stepMs = elapsed / Math.max(1, world.frame - frame)
    const changed = world.seq !== seq,
      previous = second
    seq = world.seq
    second = world.time
    frame = world.frame
    if (warning) s.speed = 1
    if (orders || changed) dirty = true
    if (s.w.time !== previous) {
      if (changed) sound(s.w.sound)
      if (s.w.events.some((e) => e.kind === 'Wildfire')) sound('fire')
      if (Math.floor(s.w.time / 10) > Math.floor(previous / 10)) void save(true)
      broadcast()
      update()
    } else {
      if (changed || orders) {
        if (changed) sound(s.w.sound)
        update()
      }
      if (dirty && peers.length) {
        broadcast()
        return
      }
      replicate(peers, s.w, s.claims, s.started, false, true)
      for (const c of peers)
        if (legacy(c) && c.open && c.dataChannel.bufferedAmount < 100000)
          c.send({
            motion: true,
            units: s.w.units,
            bolts: s.w.bolts,
            citizens: s.w.citizens,
            frame: s.w.frame,
          })
    }
  })
}, 16)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && s.screen === 'game') {
    battle.interruptFastForward()
    battle.flush()
    void save(true)
  }
})
window.addEventListener('pagehide', () => {
  if (s.screen === 'game') {
    battle.flush()
    void save(true)
  }
})
setInterval(() => {
  if (ctx?.state === 'running')
    score(ctx, s.music && !s.muted && s.screen === 'game' && !s.pause ? theme(s.w, s.seat) : null)
}, 95)
