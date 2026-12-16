import { writeCheckpoint } from './checkpoints'
import type { World } from './world'

let writer: Worker | undefined
let disabled = false
const sent: ((ok: boolean) => void)[] = []
let latest = Promise.resolve()

export const savedThrough = () => latest

export function checkpoint(world: World, seat: number) {
  const onMain = () => writeCheckpoint(structuredClone(world), seat)
  if (!disabled) {
    try {
      if (!writer) {
        writer = new Worker(new URL('./save.worker.ts', import.meta.url), { type: 'module' })
        writer.onmessage = ({ data }) => sent.shift()?.(data)
        writer.onerror = writer.onmessageerror = () => {
          writer?.terminate()
          disabled = true
          for (const answer of sent.splice(0)) answer(false)
        }
      }
      writer.postMessage({ world, seat })
      const wait = new Promise<boolean>((resolve) => sent.push(resolve))
      latest = wait.then((ok) => (ok ? undefined : onMain()))
      return latest
    } catch {
      disabled = true
    }
  }
  latest = onMain()
  return latest
}
