// The room and direct-invite transports share exactly the same host simulation.
export type Wire = {
  peer: string
  readonly open: boolean
  readonly dataChannel: RTCDataChannel
  send: (message: any) => void
  close: () => void
  on: (name: 'data' | 'close' | 'open' | 'error', fn: (data?: any) => void) => void
}

function wire(pc: RTCPeerConnection, channel: RTCDataChannel): Wire {
  const handlers: Record<string, ((value?: any) => void)[]> = {}
  function emit(name: string, value?: any) {
    for (const fn of handlers[name] ?? []) fn(value)
  }
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  let received = '',
    done = false
  function close() {
    if (done) return
    done = true
    channel.close()
    pc.close()
    emit('close')
  }
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') close()
  }
  channel.binaryType = 'arraybuffer'
  channel.onopen = () => emit('open')
  channel.onclose = close
  channel.onerror = close
  channel.onmessage = (e) => {
    try {
      if (typeof e.data === 'string') {
        if (e.data !== 'end') return close()
        const obj = JSON.parse(received + decoder.decode())
        received = ''
        emit('data', obj)
      } else {
        received += decoder.decode(e.data, { stream: true })
        if (received.length > 8000000) close()
      }
    } catch {
      close()
    }
  }
  return {
    peer: crypto.randomUUID(),
    get open() {
      return !done && channel.readyState === 'open'
    },
    dataChannel: channel,
    send(message) {
      if (!this.open) return
      if (message.zipped instanceof ArrayBuffer) {
        // Manual invites use the same JSON framing as legacy rooms.
        const packed = new Uint8Array(message.zipped)
        let text = ''
        for (let i = 0; i < packed.length; i += 8192)
          text += String.fromCharCode(...packed.subarray(i, i + 8192))
        message = { zipped: btoa(text) }
      }
      const bytes = encoder.encode(JSON.stringify(message))
      // Small ordered chunks support mature kingdoms on browsers with lower SCTP limits.
      try {
        for (let i = 0; i < bytes.length; i += 12288) channel.send(bytes.subarray(i, i + 12288))
        channel.send('end')
      } catch {
        close()
      }
    },
    on(name, fn) {
      ;(handlers[name] ??= []).push(fn)
    },
    close,
  }
}

// No signaling service is needed for a manual invite. Each pair exchanges
// one offer and one answer after ICE gathering, using their own private chat.
export function directInvite(config: RTCConfiguration, onWire: (c: Wire) => void) {
  const pc = new RTCPeerConnection(config)
  async function local(description: RTCSessionDescriptionInit) {
    await pc.setLocalDescription(description)
    if (pc.iceGatheringState !== 'complete')
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(resolve, 5500)
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') {
            clearTimeout(timeout)
            resolve()
          }
        }
      })
    if (!pc.localDescription) throw Error()
    return 'PPL1.' + btoa(JSON.stringify(pc.localDescription))
  }
  async function remote(text: string, type: RTCSdpType) {
    const value = text.replace(/\s/g, '')
    if (!value.startsWith('PPL1.') || value.length > 100000) throw Error()
    const desc = JSON.parse(atob(value.slice(5)))
    if (desc.type !== type || typeof desc.sdp !== 'string') throw Error()
    await pc.setRemoteDescription(desc)
  }
  return {
    async offer() {
      onWire(wire(pc, pc.createDataChannel('realm', { ordered: true })))
      return local(await pc.createOffer())
    },
    async answer(text: string) {
      pc.ondatachannel = (e) => onWire(wire(pc, e.channel))
      await remote(text, 'offer')
      return local(await pc.createAnswer())
    },
    accept: (text: string) => remote(text, 'answer'),
    cancel: () => pc.close(),
  }
}
