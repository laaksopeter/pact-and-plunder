import { waterSheet } from './mapWater'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Castle, Trees, Wheat, Mountain, Waves, Crown, Compass } from 'lucide-react'
import { distance, key, decode, realm, mapSeed, colors, rng, type Point, type World } from './world'
import { region, caravanPeriod } from './economy'
import { onTradeRoad, inReach, isRemote } from './realms'
import { bySea, at, width, height, siteReason, suggestion } from './origins'

const biomes = {
  Forest: [Trees, '+4 timber', '#426b56'],
  Farmland: [Wheat, '+3 food', '#bf9856'],
  Highlands: [Mountain, '+2 stone or ore', '#968579'],
  Meadow: [Wheat, '+1 food', '#8fa465'],
  Floodplain: [Waves, '+3 food', '#789b69'],
  Sea: [Waves, 'Sea', '#276782'],
  River: [Waves, 'River', '#5ab6d7'],
  Mountains: [Mountain, '+3 stone or ore', '#56626d'],
} as const
function area(w: World, p: Point) {
  return region(mapSeed(w), p) as keyof typeof biomes
}
const pixel = (p: Point) => [36.5 + p.x / 33, 24.5 + p.z / 33]
function chart(el: HTMLCanvasElement, w: World, selected: number, hydro: HTMLCanvasElement) {
  const c = el.getContext('2d')!
  c.setTransform(16, 0, 0, 16, 0, 0)
  c.clearRect(0, 0, width, height)
  const powers = Object.values(w.forts).filter((f) => f.crown!.rank >= 4)
  const r = rng(w.seed, 1, 1)
  // The broad wash groups the resource dots into regions. Local shows the exact plots.
  const base = document.createElement('canvas')
  base.width = width
  base.height = height
  const wash = base.getContext('2d')!
  const cells = []
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const biome = area(w, at(x, y))
      cells.push({ x, y, biome })
      wash.fillStyle = biome === 'River' ? biomes.Floodplain[2] : biomes[biome][2]
      wash.fillRect(x, y, 1, 1)
    }
  c.save()
  c.filter = 'blur(11px)'
  c.drawImage(base, 0, 0, width, height)
  c.restore()
  c.globalCompositeOperation = 'destination-over'
  c.drawImage(base, 0, 0, width, height)
  c.globalCompositeOperation = 'source-over'
  function peak(x: number, y: number, h: number, forest = false) {
    const half = h * (forest ? 0.45 : 0.79)
    c.fillStyle = forest ? '#1b4035cc' : '#293d48c2'
    c.beginPath()
    c.moveTo(x - half, y)
    c.lineTo(x, y - h)
    c.lineTo(x + half, y)
    c.fill()
    c.fillStyle = forest ? '#84a568a8' : '#c6bda488'
    c.beginPath()
    c.moveTo(x - half, y)
    c.lineTo(x, y - h)
    c.lineTo(x + half * 0.15, y - h * 0.18)
    c.fill()
    if (!forest) {
      c.fillStyle = '#fff2cfcd'
      c.beginPath()
      c.moveTo(x - half * 0.39, y - h * 0.61)
      c.lineTo(x, y - h)
      c.lineTo(x + half * 0.31, y - h * 0.69)
      c.lineTo(x, y - h * 0.79)
      c.fill()
    }
  }
  for (const { x, y, biome } of cells) {
    const a = x + r(),
      b = y + r()
    if (biome === 'Mountains' && r() < 0.32) peak(a, b + 0.94, 1.33 + r() * 1.87)
    if (biome === 'Highlands' && r() < 0.31) peak(a, b + 0.39, 0.69 + r() * 0.65)
    if (biome === 'Forest' && r() < 0.55) {
      for (let j = 0; j < 3; j++) peak(a + (j - 1) * 0.43, b + 0.41 + j * 0.19, 0.62 + r() * 0.66, true)
    }
    if (biome === 'Farmland' || biome === 'Meadow') {
      c.fillStyle = biome === 'Farmland' ? '#ffce78aa' : '#d5e99c80'
      c.fillRect(a, b, 0.42, 0.12)
      c.fillRect(a - 0.2, b + 0.19, 0.42, 0.1)
    }
  }
  c.drawImage(hydro, 0, 0, width, height)
  c.fillStyle = '#09222f22'
  c.fillRect(0, 0, width, height)
  for (const f of powers) {
    const ids = new Set(f.crown!.plots)
    for (const id of ids) {
      const p = decode(id),
        [x, y] = pixel(p)
      c.fillStyle = f.crown!.color + 'e8'
      c.fillRect(x - 0.5, y - 0.5, 1, 1)
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        if (ids.has(key({ x: p.x + a * 33, z: p.z + b * 33 }))) continue
        c.strokeStyle = '#ebcf97'
        c.lineWidth = 0.11
        c.beginPath()
        c.moveTo(x + (a + b) / 2, y + (b + a) / 2)
        c.lineTo(x + (a - b) / 2, y + (b - a) / 2)
        c.stroke()
      }
    }
  }
  c.globalAlpha = 0.54
  c.drawImage(hydro, 0, 0, width, height)
  c.globalAlpha = 1
  const labels: { x: number; y: number; w: number }[] = []
  for (const f of powers) {
    const [x, y] = pixel(f)
    c.fillStyle = '#0b202b'
    c.strokeStyle = '#f4ce81'
    c.lineWidth = 0.21
    c.beginPath()
    c.arc(x, y, 1.62, 0, Math.PI * 2)
    c.fill()
    c.stroke()
    c.fillStyle = '#f8d68b'
    c.beginPath()
    for (const [a, b] of [
      [-1.06, -0.58],
      [-0.5, 0],
      [0, -0.84],
      [0.5, 0],
      [1.06, -0.58],
      [0.8, 0.65],
      [-0.8, 0.65],
    ])
      c.lineTo(x + a, y + b)
    c.fill()
    c.font = 'bold 1.94px Georgia,serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const label = f.name
    const l = c.measureText(label).width / 2 + 0.92
    const sign = f.z < 66 ? -1 : 1
    const ly =
      [sign, -sign, 2 * sign, -2 * sign]
        .map((k) => y + k * 3.35)
        .find(
          (ty) =>
            !labels.some((a) => Math.abs(a.x - x) < l + a.w && Math.abs(a.y - ty) < 2.8) &&
            ![...w.v, ...powers].some((p) => {
              const [a, b] = pixel(p)
              return Math.abs(x - a) < l + 1.5 && Math.abs(ty - b) < 2.9
            }),
        ) ?? y + sign * 3.35
    labels.push({ x, y: ly, w: l })
    c.fillStyle = '#091e28ee'
    c.fillRect(x - l, ly - 1.28, l * 2, 2.56)
    c.fillStyle = '#ffebbe'
    c.fillText(label, x, ly + 0.04)
  }
  for (const [i, p] of w.v.entries()) {
    const [x, y] = pixel(p)
    c.lineWidth = 0.34
    c.fillStyle = colors[i]
    c.strokeStyle = i === selected ? '#ffe297' : '#f6eee0'
    c.beginPath()
    c.arc(x, y, 1.44, 0, Math.PI * 2)
    c.fill()
    c.stroke()
    c.fillStyle = 'white'
    c.font = 'bold 1.92px Georgia'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(String(i + 1), x, y + 0.07)
  }
}
export function StartingMap({
  seed,
  points,
  names,
  choose,
}: {
  seed: string
  points: Point[]
  names: string[]
  choose: (i: number, p: Point) => void
}) {
  const [seat, set] = useState(0),
    [local, zoom] = useState(false),
    [over, hover] = useState<Point | null>(null)
  const i = Math.min(points.length - 1, seat),
    p = points[i]
  const canvas = useRef<HTMLCanvasElement>(null)
  const w = useMemo(
    () =>
      realm(
        seed,
        points.map((_, j) => 'Seat ' + j),
        points,
      ),
    [seed, JSON.stringify(points)],
  )
  const terrainKey = mapSeed(w)
  const hydro = useMemo(() => waterSheet(terrainKey, 0, 66, width * 33, height * 33, width * 7), [terrainKey])
  useEffect(() => {
    if (canvas.current) chart(canvas.current, w, i, hydro)
  }, [w, i, local, hydro])
  const f = Object.values(w.forts)
    .filter((t) => t.crown!.rank >= 4)
    .sort((a, b) => distance(a, p) - distance(b, p))[0]
  function pick(t: Point) {
    if (!siteReason(w, i, t)) choose(i, t)
  }
  function under(e: React.MouseEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    return at(
      Math.floor((width * (e.clientX - r.x)) / r.width),
      Math.floor((height * (e.clientY - r.y)) / r.height),
    )
  }
  const info = (t: Point) =>
    key(t) + ' · ' + (siteReason(w, i, t) || area(w, t) + ' · ' + biomes[area(w, t)][1])
  return (
    <section className="origins">
      <div className="mapTabs">
        <label>
          <Compass size={16} />
          Choose starting lands
        </label>
        <button
          aria-pressed={!local}
          onClick={() => {
            zoom(false)
            hover(null)
          }}
        >
          World
        </button>
        <button
          aria-pressed={local}
          onClick={() => {
            zoom(true)
            hover(null)
          }}
        >
          Local
        </button>
      </div>
      <div className="row equal">
        {points.map((a, j) => (
          <button
            key={j}
            aria-pressed={i === j}
            onClick={() => {
              set(j)
              hover(null)
            }}
          >
            {j + 1} · {key(a)}
          </button>
        ))}
      </div>
      <div className="startChart" onMouseLeave={() => hover(null)}>
        {!local ? (
          <canvas
            aria-label="Founding map · choose land or use arrow keys"
            tabIndex={0}
            ref={canvas}
            width={width * 16}
            height={height * 16}
            onMouseMove={(e) => hover(under(e))}
            onClick={(e) => pick(under(e))}
            onKeyDown={(e) => {
              if (!e.key.startsWith('Arrow')) return
              e.preventDefault()
              pick({
                x: p.x + (e.key === 'ArrowLeft' ? -33 : e.key === 'ArrowRight' ? 33 : 0),
                z: p.z + (e.key === 'ArrowUp' ? -33 : e.key === 'ArrowDown' ? 33 : 0),
              })
            }}
          />
        ) : (
          <div className="originMap">
            {Array.from({ length: 117 }, (_, n) => {
              const t = { x: p.x + ((n % 13) - 6) * 33, z: p.z + (Math.floor(n / 13) - 4) * 33 }
              const biome = area(w, t),
                [Icon] = biomes[biome]
              const player = points.findIndex((a) => !distance(a, t))
              return (
                <button
                  aria-label={info(t)}
                  title={info(t)}
                  className={biome}
                  key={key(t)}
                  aria-pressed={player === i}
                  disabled={!!siteReason(w, i, t)}
                  onMouseEnter={() => hover(t)}
                  onClick={() => pick(t)}
                >
                  {player >= 0 ? (
                    <>
                      <Castle />
                      {player + 1}
                    </>
                  ) : (
                    <Icon />
                  )}
                </button>
              )
            })}
          </div>
        )}
        {!local && <span className="mapNorth">N ↑</span>}
      </div>
      <div className="probe">
        {over
          ? info(over)
          : local
            ? 'Choose a square · 33 m per plot'
            : 'Select a site, then use Local for precise placement.'}
      </div>
      <div className="mapKey">
        {Object.entries(biomes)
          .filter(([name]) => name !== 'Floodplain')
          .map(([name, [Icon, , color]]) => (
            <span key={name} style={{ borderColor: color }}>
              <Icon />
              {name}
            </span>
          ))}
      </div>
      <div className="row equal bands">
        {['Trade road', 'Frontier', 'Remote', 'Coast'].map((name, j) => (
          <button
            key={name}
            aria-pressed={j === (onTradeRoad(p) ? 0 : bySea(w, p) ? 3 : isRemote(p) ? 2 : 1)}
            onClick={() => {
              choose(i, suggestion(w, i, j))
              hover(null)
              zoom(false)
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="locationReport">
        <strong>{names[i] || 'Village ' + (i + 1)}</strong> · {key(p)} · {area(w, p)} ·{' '}
        {biomes[area(w, p)][1]}
        {bySea(w, p) ? ' · Coastal' : ''}
        <div>
          <Crown size={15} /> {f.name} · {Math.round(distance(p, f))} m · exports every{' '}
          {caravanPeriod(w, p, f)}s
        </div>
        <small>
          {onTradeRoad(p)
            ? 'Public road to the river. '
            : isRemote(p)
              ? 'No highway. No new courts within 200 m at founding. '
              : 'No highway. More space away from the valley. '}
          {inReach(w, p, f) ? 'Protection available.' : 'Beyond royal protection.'}
        </small>
      </div>
    </section>
  )
}
