import type { World } from './world'
export type Party = { id: string; seats: Record<number, string> }
export type Checkpoint = { id: string; seed: string; names: string[]; time: number; at: number; seat: number }
let connection: Promise<IDBDatabase> | undefined
function database() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('pact-realm', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('realms')
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => {
      connection = undefined
      reject(open.error)
    }
  }))
}
export async function readWorld(id?: string): Promise<World | undefined> {
  const d = await database()
  return new Promise((resolve, reject) => {
    const op = d
      .transaction('realms')
      .objectStore('realms')
      .get(id ? 'campaign:' + id : 'last')
    op.onsuccess = () => resolve(op.result)
    op.onerror = () => reject(op.error)
  })
}
export async function historyList(): Promise<Checkpoint[]> {
  const d = await database()
  return new Promise((resolve, reject) => {
    const op = d.transaction('realms').objectStore('realms').getAll(IDBKeyRange.bound('slot:', 'slot:~'))
    op.onsuccess = () => resolve((op.result as Checkpoint[]).sort((a, b) => b.at - a.at))
    op.onerror = () => reject(op.error)
  })
}
export async function checkpoint(w: World, seat: number) {
  const snapshot = structuredClone(w)
  const d = await database()
  const tx = d.transaction('realms', 'readwrite')
  const store = tx.objectStore('realms')
  function write(world: World, id: string, owner: number, at: number) {
    const meta: Checkpoint = {
      id,
      at,
      seed: world.seed,
      time: world.time,
      seat: owner,
      names: world.v.map((v) => v.name),
    }
    store.put(world, 'campaign:' + id)
    store.put(meta, 'slot:' + id)
  }
  // Keep the original single-slot save accessible when a new campaign starts.
  const last = store.get('last')
  last.onsuccess = () => {
    if (last.result && !last.result.party) write(last.result, 'previous', 0, 0)
    write(snapshot, snapshot.party!.id, seat, Date.now())
    store.put(snapshot, 'last')
  }
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}
const fallback = new Map<string, string>()
export function playerKey(id: string) {
  const name = 'pact-player:' + id
  let key = fallback.get(id) ?? crypto.randomUUID()
  try {
    key = localStorage.getItem(name) ?? key
    localStorage.setItem(name, key)
  } catch {
    fallback.set(id, key)
  }
  return key
}
export async function signature(key: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('')
}
