import { writeCheckpoint } from './checkpoints'
import type { World } from './world'

// IndexedDB can serialize a mature kingdom several times per save. Keep its
// transactions ordered and off the input thread.
let pending = Promise.resolve()
self.onmessage = ({ data }: MessageEvent<{ world: World; seat: number }>) => {
  pending = pending
    .then(() => writeCheckpoint(data.world, data.seat))
    .then(
      () => self.postMessage(true),
      () => self.postMessage(false),
    )
}
