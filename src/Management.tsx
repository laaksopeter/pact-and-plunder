import { useState } from 'react'
import { Castle, Trees, Wheat, Mountain, Waves, Compass, Plus } from 'lucide-react'
import { cmd, s } from './session'
import { distance, key, type Point, type Building, type Fort } from './world'
import { goods, region } from './economy'
import { reputation } from './frontier'
import { army, channel, damageList, troops, vaults, type Troop } from './expansion'

const biomes = {
  Forest: [Trees, '+4 timber'],
  Farmland: [Wheat, '+3 food'],
  Highlands: [Mountain, '+2 stone or ore'],
  Meadow: [Wheat, '+1 food'],
  Floodplain: [Waves, '+3 food'],
} as const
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
  const [seat, set] = useState(0)
  const i = Math.min(points.length - 1, seat)
  const tiles = []
  for (let z = -99; z <= 231; z += 33)
    for (let x = -165; x <= 165; x += 33) {
      const p = { x, z },
        owner = points.findIndex((a) => !distance(a, p))
      const area = region(seed, p) as keyof typeof biomes
      const [Icon, bonus] = biomes[area]
      const label = key(p) + ' · ' + area + ' · ' + bonus
      tiles.push(
        <button
          key={key(p)}
          className={area}
          aria-pressed={owner === i}
          title={label}
          aria-label={label}
          disabled={!x || points.some((a, j) => j !== i && distance(a, p) < 99)}
          onClick={() => choose(i, p)}
        >
          {owner >= 0 ? (
            <>
              <Castle />
              {owner + 1}
            </>
          ) : (
            <Icon />
          )}
        </button>,
      )
    }
  return (
    <section className="origins">
      <label>Choose starting lands</label>
      <div className="row equal">
        {points.map((p, j) => (
          <button key={j} aria-pressed={i === j} onClick={() => set(j)}>
            {j + 1} · {key(p)}
          </button>
        ))}
      </div>
      <div className="originMap">{tiles}</div>
      <div className="mapKey">
        {Object.entries(biomes).map(([name, [Icon]]) => (
          <span key={name} className={name}>
            <Icon />
            {name}
          </span>
        ))}
      </div>
      <p>
        {names[i]} · {key(points[i])} · {region(seed, points[i])} ·{' '}
        {biomes[region(seed, points[i]) as keyof typeof biomes][1]}
      </p>
      <small>
        North is up. Each square spans 33 m. Choose a dry site at least 99 m from other keeps. Blue marks the
        river.
      </small>
    </section>
  )
}
export function Repair() {
  const list = damageList(s.w, s.seat)
  const n = Math.min(list.length, Math.floor(s.w.v[s.seat].wood / 5))
  return list.length ? (
    <button className="wide" disabled={!n} onClick={() => cmd('repairAll')}>
      Repair {n === list.length ? 'all ' + n : n + ' of ' + list.length} · {5 * n} timber
    </button>
  ) : null
}
export function Council() {
  const w = s.w,
    v = w.v[s.seat],
    r = v.arrivals?.[0],
    rank = v.scout ?? 1
  return (
    <>
      {r && (
        <div className="petition">
          <label>
            {r.lord} of {r.name}
          </label>
          <p>“We lost our homes. Will you shelter our {r.people} people?”</p>
          <p>
            Each arrival uses one ration today, then eats with your residents. Expect a temporary morale loss.{' '}
            {r.until - w.time}s left.
          </p>
          <button className="wide" onClick={() => cmd('asylum', { j: 1 })}>
            Welcome everyone
          </button>
          <button className="wide" disabled={v.gold < 30} onClick={() => cmd('asylum', { j: 2 })}>
            House half · fund onward travel 30g
          </button>
          <button className="wide" onClick={() => cmd('asylum', { j: 0 })}>
            Decline
          </button>
        </div>
      )}
      <label>Reputation · {reputation(v)}</label>
      <p>Alliances and asylum build trust. Conquest by force invites larger, more frequent raids.</p>
      <label>Scouts · rank {rank}</label>
      <p>
        {rank === 3 ? 'Exact counts on return' : rank === 2 ? 'Estimates within 16%' : 'Estimates within 38%'}{' '}
        · {rank + 1} courts per journey. Search from home or select a region in Land.
      </p>
      <button
        className="primary wide"
        disabled={!!v.mission || v.gold < 25}
        onClick={() => cmd('scout', { x: v.x, z: v.z })}
      >
        <Compass />
        {v.mission ? 'Returning in ' + (v.mission.due - w.time) + 's' : 'Send scout · 25 gold'}
      </button>
      {rank < 3 && (
        <button className="wide" disabled={v.gold < 100 * rank} onClick={() => cmd('train')}>
          Train to rank {rank + 1} · {rank * 100} gold
        </button>
      )}
      <p>{v.stock.report}</p>
    </>
  )
}
export function Intel({ f }: { f: Fort }) {
  const w = s.w,
    v = w.v[s.seat],
    r = v.reports?.[f.id]
  return (
    <>
      <p>
        {key(f)} · {r ? 'Rank ' + r.rank + ' scout · ' + (w.time - r.at) + 's ago' : 'No field report'}
      </p>
      {r && (
        <p>
          {r.rank < 3 ? 'Estimated ' : ''}
          {r.pop} residents · {r.army} defenders · {r.nature}
        </p>
      )}
      <button
        className="wide"
        disabled={!!v.mission || v.gold < 25}
        onClick={() => cmd('scout', { value: f.id })}
      >
        {v.mission ? 'Scout away · ' + (v.mission.due - w.time) + 's' : 'Survey court · 25 gold'}
      </button>
    </>
  )
}
export function Muster() {
  const i = s.seat,
    v = s.w.v[i],
    { cap, tier, places, manpower } = army(s.w, i),
    total = s.w.units.filter((u) => u.owner === i).length
  return (
    <>
      <label>
        Company {total} / {cap} · Barracks {tier || 'none'}
      </label>
      {(Object.keys(troops) as Troop[]).map((role) => {
        const spec = troops[role],
          price = spec.price - (v.stock.arms ? 15 : 0)
        return (
          <button
            key={role}
            className="wide"
            disabled={tier < spec.tier || v.gold < price || total >= cap}
            onClick={() => cmd('recruit', { value: role })}
          >
            <Plus />
            {role === 'Guard' ? 'Recruit' : role} ·{' '}
            {tier < spec.tier ? 'Barracks ' + spec.tier : price + ' gold'}
          </button>
        )
      })}
      <p>
        Your population supports {manpower} troops. Barracks provide {places} places. Build barracks under
        Defence. Select one to upgrade it. Each tier adds six places. Siege units move slowly and deal extra
        building damage.
      </p>
    </>
  )
}
export function Infrastructure({ b }: { b: Building }) {
  const w = s.w,
    i = s.seat,
    v = w.v[i],
    p = { x: b.x, z: b.z }
  if (!b.hp || b.owner !== i) return null
  if (b.kind === 'Drawbridge')
    return (
      <button className="wide" onClick={() => cmd('gate', p)}>
        {b.open ? 'Raise' : 'Lower'} bridge
      </button>
    )
  if (b.kind === 'Barracks')
    return (
      <>
        <p>
          Tier {b.tier} · +{6 * b.tier} troops · {army(w, i).cap} total capacity
        </p>
        {b.tier < 3 && (
          <button
            className="wide"
            disabled={v.gold < b.tier * 100 || v.stock.stone < b.tier * 6}
            onClick={() => cmd('barracks', p)}
          >
            Upgrade · {100 * b.tier} gold / {6 * b.tier} stone
          </button>
        )}
      </>
    )
  if (['Treasury', 'Storehouse'].includes(b.kind))
    return (
      <p>
        Holds one of {vaults(w, i, b.kind).length} equal shares of your{' '}
        {b.kind === 'Treasury' ? 'gold' : 'supplies'}. Raiders can loot this site. Protect it with walls and
        tower coverage.{' '}
        {b.kind === 'Treasury'
          ? 'Collects 6% extra building revenue, once per village.'
          : 'Adds 60 to food reserves.'}
      </p>
    )
  if (b.kind !== 'Harbor') return null
  const route = channel(w, i, b),
    ships = b.fleet ?? []
  if (route.length < 2) return <p>Port idle. Connect a canal to a river plot you control.</p>
  return (
    <>
      <label>
        River fleet · {b.north ? 'North' : 'South'} · {route.length * 3} m route
      </label>
      <button className="wide" onClick={() => cmd('heading', p)}>
        Sail {b.north ? 'south' : 'north'} instead
      </button>
      <p>
        One trader and one patrol per harbor. Patrols engage raiders and hostile ships. Traders sell five
        goods each voyage.
      </p>
      {ships.map((t) => (
        <p key={t.kind}>
          {t.kind} · {t.hp}% ·{' '}
          {t.kind === 'Patrol'
            ? 'On watch'
            : t.cargo
              ? 'Carrying ' + t.cargo
              : t.back
                ? 'Returning'
                : 'Waiting for ' + b.export}
        </p>
      ))}
      {!ships.some((t) => t.kind === 'Patrol') && (
        <button
          className="wide"
          disabled={v.gold < 165 || v.wood < 30}
          onClick={() => cmd('launch', { ...p, j: 1 })}
        >
          Patrol · 165g / 30 timber
        </button>
      )}
      {!ships.some((t) => t.kind === 'Trader') && (
        <>
          <label>Launch trader · 90g / 30 timber</label>
          <div className="tabs">
            {goods.map((g) => (
              <button
                key={g}
                disabled={v.gold < 90 || v.wood < 30}
                onClick={() => cmd('launch', { ...p, value: g })}
              >
                {g}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}
