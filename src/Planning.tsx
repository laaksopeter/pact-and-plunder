import { waterSheet } from './mapWater'
import { useMemo } from 'react'
import { administration } from './realms'
import { Census } from './Politics'
import { Anchor, Tent, Warehouse, Vault, Building2, Sailboat } from 'lucide-react'
import { Repair } from './Management'
import { known } from './frontier'
import { layout, layouts } from './expansion'
import { foodLimit } from './economy'
import { Wheat, Wind, Mountain, Anvil, Spool, DoorOpen, ShieldPlus, Axe, WavesLadder } from 'lucide-react'
import { landInfo, work, output, goods, gates, resources, region } from './economy'
import { income } from './world'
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
  if (['Wall', 'Gate', 'Ditch', 'Drawbridge', 'Hamlet', 'Garrison', 'Citadel', 'Kingdom'].includes(s.tool)) {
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
  ['Well', Waves, 'Prevents and contains fire within 20 m. Enables stone upgrades and fills buckets.'],
  ['Watchtower', Castle, 'Joins walls or replaces a section. Covers 26 m and deals 20 damage each second.'],
  ['Guard Tower', Shield, 'Joins walls or replaces a section. Covers 16 m and deals 36 damage each second.'],
  [
    'Wall',
    BrickWall,
    'Drag between towers or through gates. Corners form automatically. R turns a single wall.',
  ],
  ['Outpost', Landmark, 'Connect roads to an outpost to grow a new district far from your keep.'],
  [
    'Gate',
    DoorOpen,
    'Build on any road on your land or straight wall. Select the gate to open or close it. R rotates.',
  ],
  [
    'Ditch',
    WavesLadder,
    'Protect fields and riverbank buildings from floods within 10 m. Drag an L or press R to turn.',
  ],
  ['Shelter', ShieldPlus, 'Protect structures within 24 m against storms and earthquake damage.'],
  ['Farm', Wheat, 'Grow 7 food per harvest. Farmland and floodplains add 3. Connect to a road.'],
  ['Mill', Wind, 'Adds 3 food to each of two connected farms.'],
  ['Woodlot', Axe, '4 timber each harvest, doubled in forests.'],
  [
    'Quarry',
    Mountain,
    'Produce stone for reinforced walls and grand guilds. More in highlands and mountains.',
  ],
  ['Mine', Pickaxe, 'Extract ore for smiths. Rich deposits in highlands and mountains.'],
  ['Smithy', Anvil, 'Converts 2 ore and 2 timber to 1 arms. Each saves 15 gold on a recruit.'],
  ['Weaver', Spool, 'Uses 1 surplus food per cycle to produce 1 cloth for export.'],
  ['Hall', Landmark, 'A town hall administers ten more plots. Population and supplies still matter.'],
  ['Citadel', Castle, 'A complete walled district. Click a clear acquired plot. Includes 30% premium.'],
  [
    'Kingdom',
    Landmark,
    'A walled capital with halls, markets, farms and barracks. Click the center of a clear 3 × 3 block of acquired plots.',
  ],
  ['Barracks', Tent, 'Each tier adds 6 troops and unlocks a unit type. Select to upgrade.'],
  ['Storehouse', Warehouse, 'Holds supplies and adds room for 60 food. Protect it from raiders.'],
  ['Treasury', Vault, 'Moves gold out of your keep. Adds 6% building revenue once per village.'],
  ['District', Building2, 'Paint mixed housing, markets and workshops along streets. Pay per square.'],
  ['Moat', Waves, 'Drag a defensive channel. Cross it with a drawbridge.'],
  ['Drawbridge', Construction, 'Replace one moat square. Select to raise or lower.'],
  ['Canal', Sailboat, 'Drag a line or L from your riverbank or coast to a harbor.'],
  ['Harbor', Anchor, 'Place beside owned water or a canal. Select to buy or upgrade ships.'],
  [
    'Hamlet',
    Home,
    '3 × 3 farming village with an outpost, roads and jobs. Acquired plots only. Includes 30% premium.',
  ],
  [
    'Garrison',
    Castle,
    '3 × 3 outpost with barracks, storage and a tower. Acquired plots only. Includes 30% premium.',
  ],
  ['Remove', Pickaxe, 'Drag to demolish your structures. You may remove starter roads on your land.'],
] as const
export function Builder() {
  const w = s.w,
    i = s.seat,
    m = stats(w, i)
  const [category, group] = useState('Town')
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
      <Repair />
      <div className="tabs categories">
        {['Town', 'Trades', 'Defence', 'Plans'].map((k) => (
          <button
            key={k}
            aria-pressed={category === k}
            onClick={() => {
              group(k)
              setHelp(
                k === 'Plans'
                  ? 'Paint a mixed district or place a complete village on an acquired plot for 30% extra gold.'
                  : k === 'Trades'
                    ? 'Connect trades to roads. Yield varies by terrain.'
                    : k === 'Defence'
                      ? 'Close your gates during raids. Reopen to resume trade.'
                      : 'Connect zones to roads to grow.',
              )
            }}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="palette">
        {tools
          .filter(
            ([k]) =>
              k === 'Remove' ||
              (category === 'Town'
                ? !work.includes(k) &&
                  ![
                    'Ditch',
                    'Guard Tower',
                    'Gate',
                    'Shelter',
                    'Barracks',
                    'Moat',
                    'Drawbridge',
                    'Canal',
                    'Harbor',
                    'District',
                    'Hamlet',
                    'Garrison',
                    'Citadel',
                    'Kingdom',
                  ].includes(k)
                : category === 'Trades'
                  ? work.includes(k) || ['Workshop', 'Market', 'Canal', 'Harbor'].includes(k)
                  : category === 'Plans'
                    ? [
                        'House',
                        'Workshop',
                        'Market',
                        'District',
                        'Hamlet',
                        'Garrison',
                        'Citadel',
                        'Kingdom',
                      ].includes(k)
                    : [
                        'Well',
                        'Watchtower',
                        'Guard Tower',
                        'Wall',
                        'Gate',
                        'Ditch',
                        'Shelter',
                        'Moat',
                        'Drawbridge',
                        'Barracks',
                      ].includes(k)),
          )
          .map(([k, Icon, msg]) => {
            const plan = Object.hasOwn(layouts, k)
              ? layout(k as keyof typeof layouts, { x: 0, z: 0 }, false)
              : null
            const price = plan?.gold ?? prices[k as keyof typeof prices] ?? 0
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
                        {price} <Coins /> {plan?.wood ?? Math.ceil(price / 4)} <Trees />
                      </>
                    ) : k === 'District' ? (
                      '35–65g / site'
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
  const p = output(w, s.seat, roads),
    stock = v.stock,
    g = gates(w, s.seat),
    gain = income(w, s.seat)
  const stalled = w.buildings.filter((b) => b.owner === s.seat && b.planned && !served(b, roads))
  return (
    <>
      <h3>
        {v.name} · {milestones[rank - 1]?.name ?? 'Settlement'}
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
      <Census />
      <Repair />
      <label>Stores · every 6 seconds</label>
      <div className="stocks">
        {goods.map((k) => {
          const n = k === 'timber' ? gain.wood - 2 * p.arms : p[k]
          return (
            <div key={k}>
              {k}
              <strong>{k === 'timber' ? v.wood : stock[k]}</strong>
              <span className={n < 0 ? 'bad' : ''}>
                {n > 0 ? '+' : ''}
                {n}
              </span>
            </div>
          )
        })}
      </div>
      <p>
        {landInfo(w, v)} at home. {p.harvest} food harvested · {p.use} eaten · {p.cloth} used by weavers.
        Excess spoils beyond {foodLimit(w, s.seat, p.use)}.
      </p>
      <p>
        {Math.round(p.staff * 100)}% staffed · {stock.morale}% morale · {stock.shipments} exports
      </p>
      {p.idle > 0 && <p className="bad">{p.idle} trade buildings need connected roads.</p>}
      {stock.hungry && <p className="bad">Hunger has halted growth. Connect farms or buy supplies.</p>}
      <div className="row equal">
        <button onClick={() => selectTool('Farm')}>Add farm</button>
        <button disabled={v.gold < 30} onClick={() => cmd('relief')}>
          12 food · 30g
        </button>
      </div>
      {stock.report && <p>{stock.report}</p>}
      {g.all.length > 0 && (
        <>
          <label>Gates · {g.closed} closed</label>
          <p>
            {g.locked
              ? 'Caravans halted. Alliance trust is falling.'
              : 'Trade open. Towers deter infiltration.'}
          </p>
          {g.all.map((b) => (
            <button key={key(b)} className="slot" onClick={() => cmd('gate', { x: b.x, z: b.z })}>
              Gate {key(b)}
              <small>{b.open ? 'Close gate' : 'Open gate'}</small>
            </button>
          ))}
        </>
      )}
      <label>Local tax</label>
      {w.domains && (
        <p>
          Every 6s · {gain.gross} income after basic upkeep. Local services retain {gain.local}, land
          administration costs {gain.administration} and additional army pay costs {gain.payroll}. Net +
          {gain.gold} gold, with a minimum of 3.
        </p>
      )}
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
export function yieldInfo(k: string, p: Point) {
  const r = resources(s.w, p)
  return (
    r.area +
    ' · ' +
    (k === 'Woodlot'
      ? 4 + r.wood + ' timber'
      : k === 'Farm'
        ? 7 + r.food + ' food'
        : 2 + r.ore + (k === 'Mine' ? ' ore' : ' stone')) +
    ' / 6s at full staffing'
  )
}
export function ToolTray() {
  const k = s.tool,
    p = s.cursor,
    plan = p && k !== 'March' ? preview(s.w, s.seat, k, s.anchor ?? p, p, s.vertical) : null
  const needsRoad =
    plan && !plan.reason && (zones.includes(k) || work.includes(k)) && !served(p!, connected(s.w, s.seat))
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
      {['Wall', 'Gate', 'Ditch', 'Drawbridge', 'Hamlet', 'Garrison', 'Citadel', 'Kingdom'].includes(k) && (
        <button onClick={rotate} title="Rotate placement">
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
        <div className="tip">
          {needsRoad
            ? 'Connect a road to a keep or outpost'
            : p && ['Farm', 'Mine', 'Quarry', 'Woodlot'].includes(k)
              ? yieldInfo(k, p)
              : unit?.[2]}
        </div>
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
    a = administration(w, i),
    battle = w.sieges[t.id],
    f = t.fort && known(w, i, t.fort) ? t.fort : null
  const occupied = o !== undefined && !held
  const seed = mapSeed(w)
  const water = useMemo(
    () => waterSheet(seed, s.atlas.x, s.atlas.z, 9 * SIZE, 9 * SIZE, 9 * 22).toDataURL(),
    [seed, s.atlas.x, s.atlas.z],
  )
  const plots = []
  for (let z = -4; z <= 4; z++)
    for (let x = -4; x <= 4; x++) {
      const p = { x: s.atlas.x + x * SIZE, z: s.atlas.z + z * SIZE },
        a = survey(w, i, p),
        owner = a.owner
      if (a.fort && !known(w, i, a.fort)) a.fort = null
      const selected = a.id === t.id,
        capital = w.v.findIndex((v) => lot(v) === a.id)
      const y = level(w, p)
      const hue =
        owner !== undefined
          ? colors[owner]
          : a.fort
            ? (a.fort.crown?.color ?? '#a34d38')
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
          <span
            className="river"
            style={{
              backgroundImage: 'url(' + water + ')',
              backgroundPosition: (x + 4) * 12.5 + '% ' + (z + 4) * 12.5 + '%',
            }}
          />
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
              {landInfo(w, t.center)}
              <br />
              {capacity} dry squares · {Math.round(distance(v, t.center))} m from home
            </p>
            {f ? (
              <>
                <p>
                  {f.status === 'Active'
                    ? 'Negotiate with the ruler or conquer this plot.'
                    : 'The victor must choose its fate.'}
                </p>
                <button className="primary wide" onClick={() => scout(f)}>
                  <Swords />
                  Visit court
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
                <p>
                  {w.domains
                    ? (a.reason || 'Border ready') +
                      ' · ' +
                      a.need +
                      ' residents, ' +
                      a.timber +
                      ' timber, ' +
                      a.stone +
                      ' stone. Capacity ' +
                      a.limit +
                      ' plots.'
                    : 'Expand by 11 × 11 squares.'}
                </p>
                <button
                  className="primary wide"
                  disabled={v.gold < t.price || !!(w.domains && a.reason)}
                  onClick={() => cmd('buy', t.center)}
                >
                  Buy plot · {t.price} gold
                </button>
              </>
            ) : (
              <p>Buy an adjoining plot from the highlighted border first.</p>
            )}
            {battle && <p>Occupation · {battle.progress} / 10</p>}
            <button
              className="wide"
              disabled={!!v.mission || v.gold < 25}
              onClick={() => cmd('scout', t.center)}
            >
              {v.mission ? 'Scout away · ' + (v.mission.due - w.time) + 's' : 'Scout region · 25 gold'}
            </button>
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
