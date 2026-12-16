import type { Unit, World } from './world.ts'
import type { Wire } from './direct.ts'

// Keep immutable baselines. One slow channel may skip a packet without
// invalidating its next delta or blocking its faster siblings.
export type Roster = Map<number, Unit>
export function roster(units: Unit[], motion: boolean) {
  const rows: Roster = new Map()
  for (const u of units) {
    if (u.id == null || rows.has(u.id)) return
    const copy = { ...u }
    // Only intermediate display frames are rounded. World/saves are exact.
    if (motion) {
      copy.x = Math.round(u.x * 128) / 128
      copy.z = Math.round(u.z * 128) / 128
      if (u.facing !== undefined) copy.facing = Math.round(u.facing * 256) / 256
    }
    rows.set(u.id, copy)
  }
  return rows
}

type Delta = {
  display: boolean
  removed: number[]
  added: Unit[]
  edits: (string | number | undefined | null)[]
}
export function changes(old: Roster, next: Roster, display = false): Delta {
  const removed: number[] = [],
    added: Unit[] = [],
    edits: Delta['edits'] = []
  for (const id of old.keys()) if (!next.has(id)) removed.push(id)
  for (const [id, u] of next) {
    const t = old.get(id)
    if (!t) {
      added.push(u)
      continue
    }
    const flags =
      (t.x !== u.x || t.z !== u.z ? 1 : 0) |
      (t.facing !== u.facing ? 2 : 0) |
      (t.hp !== u.hp ? 4 : 0) |
      (t.state !== u.state ? 8 : 0) |
      (t.cooldown !== u.cooldown ? 16 : 0) |
      (t.hit !== u.hit ? 32 : 0) |
      (t.order !== u.order || t.target.x !== u.target.x || t.target.z !== u.target.z ? 64 : 0) |
      (t.role !== u.role || t.owner !== u.owner || t.enemy !== u.enemy || t.post !== u.post ? 128 : 0)
    if (!flags) continue
    edits.push(id, flags)
    if (flags & 1) {
      if (display) edits.push(u.x * 128 - Math.round(t.x * 128), u.z * 128 - Math.round(t.z * 128))
      else edits.push(u.x, u.z)
    }
    if (flags & 2) edits.push(display && u.facing !== undefined ? Math.round(u.facing * 256) : u.facing)
    if (flags & 4) edits.push(u.hp)
    if (flags & 8) edits.push(u.state)
    if (flags & 16) edits.push(u.cooldown)
    if (flags & 32) edits.push(u.hit)
    if (flags & 64) edits.push(u.order, u.target.x, u.target.z)
    if (flags & 128) edits.push(u.role, u.owner, u.enemy, u.post)
  }
  return { display, removed, added, edits }
}

export function applyChanges(units: Unit[], delta: Delta) {
  const rows = new Map(units.map((u) => [u.id, u]))
  for (const id of delta.removed) rows.delete(id)
  for (const u of delta.added) rows.set(u.id, u)
  const e = delta.edits
  let i = 0
  while (i < e.length) {
    const u = rows.get(e[i++] as number)!
    const flags = e[i++] as number
    if (flags & 1) {
      const x = e[i++] as number,
        z = e[i++] as number
      u.x = delta.display ? (Math.round(u.x * 128) + x) / 128 : x
      u.z = delta.display ? (Math.round(u.z * 128) + z) / 128 : z
    }
    if (flags & 2) {
      const f = e[i++] as number | null
      u.facing = f == null ? undefined : delta.display ? f / 256 : f
    }
    if (flags & 4) u.hp = e[i++] as number
    if (flags & 8) u.state = (e[i++] ?? undefined) as Unit['state']
    if (flags & 16) u.cooldown = (e[i++] ?? undefined) as Unit['cooldown']
    if (flags & 32) u.hit = (e[i++] ?? undefined) as Unit['hit']
    if (flags & 64) {
      u.order = (e[i++] ?? undefined) as Unit['order']
      u.target = { x: e[i++] as number, z: e[i++] as number }
    }
    if (flags & 128) {
      u.role = (e[i++] ?? undefined) as Unit['role']
      u.owner = e[i++] as number
      u.enemy = e[i++] as number
      u.post = (e[i++] ?? undefined) as Unit['post']
    }
  }
  return Array.from(rows.values())
}

// Intermediate packets are for animation. Positions are refreshed at full
// precision on every world update, including all scheduled checkpoints.
export function animation(w: World) {
  return {
    walkers: w.citizens.map((c) => [c.id, Math.round(c.x * 128), Math.round(c.z * 128)]),
    shots: w.bolts.map(
      (b) =>
        [
          b.id,
          b.owner,
          Math.round(b.x * 128),
          Math.round(b.z * 128),
          Math.round(b.dx * 1024),
          Math.round(b.dz * 1024),
          b.siege ? 1 : 0,
          b.hero ? 1 : 0,
          b.power,
          Math.round(b.range * 10),
        ] as const,
    ),
    heroes: w.v.map((v) => v.hero),
  }
}
export function animate(w: World, packet: ReturnType<typeof animation>) {
  const walkers = new Map(w.citizens.map((c) => [c.id, c]))
  for (const [id, x, z] of packet.walkers) {
    const c = walkers.get(id)
    if (c) {
      c.x = x / 128
      c.z = z / 128
    }
  }
  w.bolts = packet.shots.map(([id, owner, x, z, dx, dz, siege, hero, power, range]) => ({
    id: id ?? undefined,
    owner,
    x: x / 128,
    z: z / 128,
    dx: dx / 1024,
    dz: dz / 1024,
    siege: !!siege,
    hero: !!hero,
    power,
    range: range / 10,
  }))
  w.v.forEach((v, i) => Object.assign(v.hero, packet.heroes[i]))
}

// One compressed message can serve every peer on the same baseline.
export async function pack(text: string) {
  if (text.length > 2048 && typeof CompressionStream !== 'undefined') {
    try {
      const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate'))
      return { zipped: await new Response(stream).arrayBuffer() }
    } catch {
      /* A browser without a working codec can still use the text delta. */
    }
  }
  return { text }
}
export async function unpack(packet: { zipped?: string | ArrayBuffer; text?: string }) {
  if (packet.zipped) {
    const bytes =
      typeof packet.zipped === 'string'
        ? Uint8Array.from(atob(packet.zipped), (c) => c.charCodeAt(0))
        : packet.zipped
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))
    return new Response(stream).json()
  }
  return packet.text ? JSON.parse(packet.text) : packet
}

type Baseline = { roster?: Roster; buildings?: string; forts?: string; world: World }
type Channel = { base?: Baseline; pending: number; sent: Promise<void>; needsState?: boolean }
const channels = new WeakMap<Wire, Channel>()
export function enableDeltas(c: Wire) {
  channels.set(c, { pending: 0, sent: Promise.resolve() })
}
export function replicate(
  peers: Wire[],
  world: World,
  claims: Record<number, string>,
  started: boolean,
  snapshot: boolean,
  motion: boolean,
) {
  if (!peers.length) return
  // If a full state was skipped under backpressure, prioritize it over
  // another animation packet as soon as that recipient catches up.
  if (motion && peers.some((c) => channels.get(c)?.needsState && c.dataChannel.bufferedAmount <= 100000))
    motion = false
  const { units, bolts, citizens, frame, buildings, forts, domains, ...state } = world
  const groups = new Map<Baseline | undefined, Promise<Awaited<ReturnType<typeof pack>>>>()
  const current = roster(units, motion)
  const revision = motion ? undefined : { buildings: JSON.stringify(buildings), forts: JSON.stringify(forts) }
  const shared = { ...revision, roster: current, world }
  const next = new Map<Baseline | undefined, Baseline>()
  for (const c of peers) {
    const channel = channels.get(c)
    if (!channel || !c.open) continue
    if (
      !snapshot &&
      started &&
      channel.base &&
      (c.dataChannel.bufferedAmount > 100000 || channel.pending > 1)
    ) {
      if (!motion) channel.needsState = true
      continue
    }
    if (!motion) channel.needsState = false
    const old = channel.base?.world === world && !snapshot ? channel.base : undefined
    if (!old && motion) continue
    let message = groups.get(old)
    if (!message) {
      const army = old?.roster && current ? { delta: changes(old.roster, current, motion) } : { units }
      const moving = { frame, ...army }
      const packet = motion
        ? { motion: true, ...moving, ...animation(world) }
        : {
            w: {
              ...state,
              ...moving,
              bolts,
              citizens,
              ...(old?.buildings === revision!.buildings ? {} : { buildings }),
              ...(old?.forts === revision!.forts ? {} : { forts, domains }),
            },
            claims,
            started,
            snapshot,
          }
      message = pack(JSON.stringify(packet))
      groups.set(old, message)
      next.set(old, motion ? { ...old, roster: current, world } : shared)
    }
    channel.base = next.get(old)
    channel.pending++
    channel.sent = channel.sent
      .then(async () => {
        const packet = await message
        if (c.open) c.send(packet)
      })
      .catch(() => c.close())
      .finally(() => {
        channel.pending--
      })
  }
}
export const legacy = (c: Wire) => !channels.has(c)
