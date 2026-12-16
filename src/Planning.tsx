import { useState } from 'react'
import {
  X,
  Castle,
  Coins,
  Shield,
  Trees,
  Home,
  Factory,
  Store,
  Milestone,
  Waves,
  Construction,
  BrickWall,
  Landmark,
  RotateCw,
  Pickaxe,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flag,
  LocateFixed,
  Swords,
  MapPin,
} from 'lucide-react'
import { s, cmd, update, center } from './session'
import {
  milestones,
  survey,
  parcel,
  lot,
  key,
  prices,
  preview,
  zones,
  stats,
  connected,
  served,
  level,
  colors,
  distance,
  SIZE,
  terrain,
  mapSeed,
  type Point,
  type Fort,
} from './world'
export function selectTool(name: string) {
  s.tool = name
  s.selection = null
  s.panel = ''
  s.cursor = s.anchor = null
  update()
}
export function rotate() {
  if (s.tool === 'Wall') {
    s.vertical = !s.vertical
    if (s.anchor) s.anchor = null
    update()
  } else if (s.selection) cmd('rotate', s.selection)
}
export function landMap(p = s.focus) {
  s.tool = ''
  s.anchor = s.cursor = s.selection = null
  s.selectedLot = s.atlas = parcel(p)
  s.panel = 'Land'
  cmd('explore', s.atlas)
  update()
}
const tools = [
  ['Road', Milestone, 'Drag a straight road out from your keep. Roads connect zones to the town.'],
  ['Bridge', Construction, 'Drag across water. Connect both banks with roads. Floods damage wooden spans.'],
  ['House', Home, 'Paint green housing zones. Families move in along connected roads.'],
  ['Market', Store, 'Paint blue trade zones. Markets support guilds within 15 m.'],
  ['Workshop', Factory, 'Paint amber craft zones. Workshops provide timber and jobs.'],
  ['Well', Waves, 'Supply water within 11 m. Enables stone upgrades and fills buckets.'],
  ['Watchtower', Castle, 'Protects buildings within 16 m and attacks enemies within 14 m.'],
  ['Wall', BrickWall, 'Drag a line or press R to rotate a single wall. Leave gaps for your gates.'],
  ['Outpost', Landmark, 'Connect roads to an outpost to grow a new district far from your keep.'],
  ['Remove', Pickaxe, 'Drag to demolish your structures. Keeps and public roads are protected.'],
] as const
export function Builder() {
  const w = s.w,
    i = s.seat,
    m = stats(w, i)
  const [help, setHelp] = useState(
    'Build roads from the keep. Paint housing, trade and craft zones along them.',
  )
  const lots = w.buildings.filter((b) => b.owner === i && !['Road', 'Bridge'].includes(b.kind))
  return (
    <>
      <div className="census">
        <div>
          <strong>{m.pop}</strong>Residents
        </div>
        <div>
          <strong>{m.jobs}</strong>Jobs
        </div>
        <div>
          <strong>{m.waiting}</strong>Zoned
        </div>
      </div>
      <div className="palette">
        {tools.map(([k, Icon, msg]) => {
          const price = k === 'Remove' ? 0 : prices[k]
          return (
            <button
              key={k}
              data-kind={k}
              onFocus={() => setHelp(msg)}
              onMouseEnter={() => setHelp(msg)}
              title={msg}
              onClick={() => selectTool(k)}
            >
              <Icon />
              <div>
                {k}
                <small>
                  {price ? (
                    <>
                      {price} <Coins /> {Math.ceil(price / 4)} <Trees />
                    </>
                  ) : (
                    'No cost'
                  )}
                </small>
              </div>
            </button>
          )
        })}
      </div>
      <p className="hint">{help}</p>
      <button
        className="wide"
        onClick={() => {
          s.panel = 'Town'
          update()
        }}
      >
        Town · Tax & growth
      </button>
      <button className="wide" onClick={() => landMap()}>
        <MapPin />
        Expand · {m.plots} plots
      </button>
      <label>Town ledger</label>
      {lots.map((b, n) => (
        <button
          className="slot"
          key={n}
          onClick={() => {
            center(b)
            s.selection = { x: b.x, z: b.z }
            update()
          }}
        >
          {b.kind}
          <small>
            {b.planned
              ? 'Zoned'
              : b.hp < 100
                ? b.hp + '%'
                : b.kind === 'Wall'
                  ? b.turn
                    ? 'N–S'
                    : 'E–W'
                  : 'Tier ' + b.tier}
          </small>
        </button>
      ))}
    </>
  )
}
export function Town() {
  const w = s.w,
    v = w.v[s.seat],
    m = stats(w, s.seat),
    rank = v.honors ?? 0,
    next = milestones[rank],
    tax = v.tax ?? 10
  const roads = connected(w, s.seat)
  const stalled = w.buildings.filter((b) => b.owner === s.seat && b.planned && !served(b, roads))
  return (
    <>
      <h3>
        {v.name} · {milestones[rank - 1]?.name ?? 'Hamlet'}
      </h3>
      <p>
        {m.pop} residents · {m.jobs} jobs · {m.plots} plots
      </p>
      {next ? (
        <>
          <progress value={m.pop} max={next.pop} />
          <p>
            Reach {next.pop} residents for {next.name}. Earn {next.gold} gold and {next.gold / 2} timber.
          </p>
        </>
      ) : (
        <p>Your capital can expand indefinitely.</p>
      )}
      <label>Local tax</label>
      <div className="row equal">
        {[8, 10, 12].map((j) => (
          <button key={j} aria-pressed={tax === j} onClick={() => cmd('tax', { j })}>
            {j}%
          </button>
        ))}
      </div>
      <p>
        One connected site develops every {tax === 8 ? 2 : tax === 10 ? 3 : 5} seconds. Lower taxes speed up
        building. Higher taxes yield more gold.
      </p>
      <label>Demand</label>
      <p>
        {m.jobs > m.pop
          ? 'Add homes. Workshop output falls when jobs exceed available workers.'
          : m.pop > m.jobs + 3
            ? 'Add markets or workshops. Filling jobs earns more gold.'
            : 'Housing and jobs are balanced. Extend your road network.'}
      </p>
      <label>
        {m.waiting} zoned · {stalled.length} need roads
      </label>
      {stalled.map((b) => (
        <button
          className="slot"
          key={key(b)}
          onClick={() => {
            center(b)
            selectTool('Road')
          }}
        >
          {b.kind} · {b.x}, {b.z}
          <Milestone />
        </button>
      ))}
      <button
        className="primary wide"
        onClick={() => {
          s.panel = 'Build'
          update()
        }}
      >
        Build
      </button>
    </>
  )
}
export function ToolTray() {
  const k = s.tool,
    p = s.cursor,
    plan = p && k !== 'March' ? preview(s.w, s.seat, k, s.anchor ?? p, p, s.vertical) : null
  const needsRoad = plan && !plan.reason && zones.includes(k) && !served(p!, connected(s.w, s.seat))
  const unit = tools.find(([name]) => name === k)
  return (
    <div className="tooltray bar">
      <button
        className="plain"
        onClick={() => {
          s.panel = k === 'March' ? 'Militia' : 'Build'
          s.tool = ''
          s.anchor = s.cursor = null
          update()
        }}
      >
        <ChevronLeft />
        {k}
      </button>
      {k === 'Wall' && (
        <button onClick={rotate} title="Rotate wall">
          <RotateCw />R · {(plan?.turn ?? s.vertical) ? 'N–S' : 'E–W'}
        </button>
      )}
      <div className={plan?.reason ? 'warn' : ''}>
        {plan?.reason ||
          (plan ? (
            <span>
              {plan.cells.length} {plan.cells.length === 1 ? 'square' : 'squares'}　<Coins />
              {plan.gold} <Trees />
              {plan.wood}
            </span>
          ) : k === 'March' ? (
            'Click a destination'
          ) : (
            'Click to place · drag a line or zone'
          ))}
        <div className="tip">{needsRoad ? 'Connect a road to a keep or outpost' : unit?.[2]}</div>
      </div>
      <button className="plain" title="Cancel tool" onClick={() => selectTool('')}>
        <X />
      </button>
    </div>
  )
}
function shift(x: number, z: number) {
  s.atlas = { x: s.atlas.x + SIZE * x * 3, z: s.atlas.z + SIZE * z * 3 }
  s.selectedLot = s.atlas
  cmd('explore', s.atlas)
  update()
}
export function Atlas({ scout }: { scout: (f: Fort) => void }) {
  const w = s.w,
    i = s.seat,
    v = w.v[i],
    t = survey(w, i, s.selectedLot),
    o = t.owner,
    held = o === i,
    battle = w.sieges[t.id],
    f = t.fort
  const occupied = o !== undefined && !held
  const plots = []
  for (let z = -4; z <= 4; z++)
    for (let x = -4; x <= 4; x++) {
      const p = { x: s.atlas.x + x * SIZE, z: s.atlas.z + z * SIZE },
        a = survey(w, i, p),
        owner = a.owner
      const selected = a.id === t.id,
        capital = w.v.findIndex((v) => lot(v) === a.id)
      const y = level(w, p)
      const hue =
        owner !== undefined
          ? colors[owner]
          : a.fort
            ? '#a34d38'
            : a.linked
              ? '#64764a'
              : y < 0.4
                ? '#294e5b'
                : y > 4
                  ? '#655f52'
                  : '#3a5041'
      const name = owner !== undefined ? w.v[owner].name : (a.fort?.name ?? (a.linked ? 'Buyable' : 'Wilds'))
      plots.push(
        <button
          key={a.id}
          aria-pressed={selected}
          aria-label={name + ' plot ' + p.x + ', ' + p.z}
          title={name + ' · ' + p.x + ', ' + p.z}
          style={{ backgroundColor: hue }}
          onClick={() => {
            s.selectedLot = p
            update()
          }}
        >
          {p.x === 0 && <span className="river" />}
          {capital >= 0 ? (
            <Castle />
          ) : a.fort ? (
            <Swords />
          ) : owner !== undefined ? (
            <Flag />
          ) : a.linked ? (
            <span className="plus">+</span>
          ) : y > 4 ? (
            '▲'
          ) : y > 0.5 ? (
            <Trees />
          ) : null}
        </button>,
      )
    }
  const capacity = Array.from({ length: 121 }, (_, k) => ({
    x: t.center.x + ((k % 11) - 5) * 3,
    z: t.center.z + (Math.floor(k / 11) - 5) * 3,
  })).filter((p) => level(w, p) >= 0.4).length
  return (
    <div className="mapback" onClick={() => selectTool('')}>
      <section className="atlas frame" onClick={(e) => e.stopPropagation()}>
        <button title="Close land map" className="plain close" onClick={() => selectTool('')}>
          <X />
        </button>
        <div className="atlasHeader">
          <Landmark />
          <h2>Realm lands</h2>
          <small>
            <Coins />
            {v.gold}
          </small>
        </div>
        <div className="atlasBody">
          <div>
            <div className="plotmap">{plots}</div>
            <div className="row mapnav">
              <button title="West" onClick={() => shift(-1, 0)}>
                <ChevronLeft />
              </button>
              <button title="North" onClick={() => shift(0, -1)}>
                <ChevronUp />
              </button>
              <button title="My lands" onClick={() => landMap(v)}>
                <LocateFixed />
              </button>
              <button title="South" onClick={() => shift(0, 1)}>
                <ChevronDown />
              </button>
              <button title="East" onClick={() => shift(1, 0)}>
                <ChevronRight />
              </button>
            </div>
          </div>
          <div className="parcelInfo">
            <small>
              Plot {t.center.x} / {t.center.z}
            </small>
            <h3>
              {f?.name ??
                (held ? 'Your land' : occupied ? w.v[o].name : t.linked ? 'Borderland' : 'Wilderness')}
            </h3>
            <p>
              {capacity} dry squares · {Math.round(distance(v, t.center))} m from home
            </p>
            {f ? (
              <>
                <p>
                  {f.status === 'Active'
                    ? 'Defeat the garrison, then annex or raze to claim this plot.'
                    : 'The victor must choose its fate.'}
                </p>
                <button className="primary wide" onClick={() => scout(f)}>
                  <Swords />
                  Inspect fortress
                </button>
              </>
            ) : held ? (
              <>
                <p>
                  Extend roads from a keep, outpost or tributary. Zone along connected streets for automatic
                  growth.
                </p>
                <button
                  className="primary wide"
                  onClick={() => {
                    center(t.center)
                    s.panel = 'Build'
                    update()
                  }}
                >
                  Develop plot
                </button>
              </>
            ) : occupied ? (
              <>
                <p>
                  Defeat defenders, destroy the keep if present and hold the center with troops for 10
                  seconds.
                </p>
                {v.relations[o] !== 'Hostile' ? (
                  <button className="wide" onClick={() => cmd('relation', { j: o, value: 'Hostile' })}>
                    Declare hostility
                  </button>
                ) : (
                  <button
                    className="wide primary"
                    onClick={() => {
                      cmd('siege', t.center)
                      center(t.center)
                    }}
                  >
                    Lay siege
                  </button>
                )}
              </>
            ) : t.linked ? (
              <>
                <p>Expand your town by 11 × 11 squares. Purchases must share a border.</p>
                <button
                  className="primary wide"
                  disabled={v.gold < t.price}
                  onClick={() => cmd('buy', t.center)}
                >
                  Buy plot · {t.price} gold
                </button>
              </>
            ) : (
              <p>Buy an adjoining plot from the highlighted border first.</p>
            )}
            {battle && <p>Occupation · {battle.progress} / 10</p>}
            <button className="wide" onClick={() => center(t.center)}>
              View terrain
            </button>
            <div className="legend">
              <p>
                <Castle /> Village　
                <Flag /> Held
              </p>
              <p>
                <Swords /> Rival　 + Buyable
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
