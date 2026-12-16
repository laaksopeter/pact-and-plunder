import { distance, type World } from './world.ts'

// Original two-bar motifs in semitones, with a slower bass line and a plucked upper voice.
const themes = {
  Town: {
    bpm: 82,
    bass: [0, -5, -2, -7],
    tune: [12, 16, 19, 23, 21, 19, 16, 14, 9, 12, 16, 19, 14, 11, 7, 11],
  },
  March: {
    bpm: 110,
    bass: [0, 0, -2, -5],
    tune: [12, 7, 12, 15, 19, 15, 12, 7, 10, 5, 10, 14, 17, 14, 10, 7],
  },
  Defence: {
    bpm: 136,
    bass: [0, -1, 0, -5],
    tune: [12, 12, 7, 12, 11, 11, 6, 11, 12, 7, 15, 12, 17, 15, 14, 11],
  },
  Disaster: {
    bpm: 66,
    bass: [0, -4, -6, -1],
    tune: [19, 18, 15, 12, 16, 15, 11, 8, 13, 12, 9, 6, 11, 6, 5, 0],
  },
}
export function theme(w: World, i: number) {
  if (w.events.some((e) => e.owner === i && e.kind !== 'Aid' && e.kind !== 'Raid')) return 'Disaster'
  if (
    w.events.some((e) => e.owner === i && e.kind === 'Raid') ||
    Object.keys(w.sieges).some((k) => w.land[k] === i)
  )
    return 'Defence'
  if (
    Object.values(w.sieges).some((s) => s.by === i) ||
    w.units.some((u) => u.owner === i && ['Breach', 'Siege', 'Fight', 'March'].includes(u.state ?? '')) ||
    Object.values(w.forts).some(
      (f) => f.court.ties[i] === 'Hostile' && f.status === 'Active' && distance(w.v[i].hero, f) < 28,
    ) ||
    w.v.some((v, j) => w.v[i].relations[j] === 'Hostile' && distance(v, w.v[i].hero) < 28)
  )
    return 'March'
  return 'Town'
}
let next = 0,
  step = 0,
  playing = '',
  bus: GainNode | undefined
export function score(ac: AudioContext, mode: keyof typeof themes | null) {
  const now = ac.currentTime
  if (playing !== (mode ?? '')) {
    bus ??= ac.createGain()
    bus.connect(ac.destination)
    bus.gain.setTargetAtTime(mode ? 0.65 : 0, now, 0.035)
    playing = mode ?? ''
    next = now + 0.03
    step = 0
  }
  if (!mode || !bus) return
  const { bpm, bass, tune } = themes[mode],
    beat = 30 / bpm
  next = Math.max(next, now)
  while (next < now + 0.18) {
    const note = (pitch: number, len: number, volume: number, voice: OscillatorType) => {
      const o = ac.createOscillator(),
        g = ac.createGain()
      o.type = voice
      o.frequency.value = 146.83 * 2 ** (pitch / 12)
      g.gain.setValueAtTime(0, next)
      g.gain.linearRampToValueAtTime(volume, next + 0.024)
      g.gain.exponentialRampToValueAtTime(0.0001, next + len)
      o.connect(g).connect(bus!)
      o.start(next)
      o.stop(next + len)
    }
    const n = step % 16
    if (n % 4 === 0) note(bass[n / 4] - 12, beat * 5, 0.084, 'triangle')
    if (n % 2 === 0 || mode !== 'Disaster')
      note(tune[n] + (step % 32 >= 16 && n % 4 === 2 ? 12 : 0), beat * 2.3, 0.045, 'sine')
    if (mode === 'March' || mode === 'Defence') note(-17, 0.13, n % 4 ? 0.036 : 0.11, 'triangle')
    next += beat
    step++
  }
}
