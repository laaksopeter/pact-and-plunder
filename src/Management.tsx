import {
  berthOf,
  modelOf,
  shipId,
  models,
  statsFor,
  exportOf,
  repairCost,
  salvage,
  proceeds,
  type Model,
  type Ship,
} from './fleet'
import { Sailboat, Ship as Warship } from 'lucide-react'
import type { Good } from './economy'
import { useState } from 'react'
import { Compass, Plus } from 'lucide-react'
import { cmd, s } from './session'
import { distance, key, type Point, type Building, type Fort } from './world'
import { goods } from './economy'
import { reputation } from './frontier'
import { army, channel, damageList, troops, vaults, type Troop } from './expansion'

export { StartingMap } from './StartingMap'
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
  return <Shipyard key={key(b)} b={b} />
}

function Cargo({ good, change, n }: { good: Good; change: (g: Good) => void; n: number }) {
  const v = s.w.v[s.seat]
  return (
    <>
      <label>
        Next cargo · {n} {good} for {proceeds(good, n)}g
      </label>
      <select aria-label="Export goods" value={good} onChange={(e) => change(e.target.value as Good)}>
        {goods.map((g) => (
          <option key={g} value={g}>
            {g[0].toUpperCase() + g.slice(1)} · {g === 'timber' ? v.wood : v.stock[g]} stored ·{' '}
            {proceeds(g, n)}g per load
          </option>
        ))}
      </select>
      {good === 'food' && <p>Crews leave at least 20 food ashore.</p>}
    </>
  )
}
function Ratings({ spec }: { spec: ReturnType<typeof statsFor> }) {
  return (
    <span>
      {spec.hp} hull · {spec.speed * 3} m/s ·{' '}
      {spec.cargo ? spec.cargo + ' cargo' : spec.damage + ' damage · ' + spec.range + ' m'}
    </span>
  )
}
function Shipyard({ b }: { b: Building }) {
  const v = s.w.v[s.seat],
    route = channel(s.w, s.seat, b)
  const [slot, setSlot] = useState(0)
  const [model, choose] = useState<Model>('Cog')
  const [good, change] = useState<Good>('timber')
  const shipAt = (j: number) => b.fleet?.find((t) => berthOf(t) === j)
  const ship = shipAt(slot),
    spec = statsFor(model)
  const empty = route.length < 2
  const p = { x: b.x, z: b.z }
  return (
    <div className="shipyard">
      <div className="row between">
        <label>Fleet · {b.fleet?.length ?? 0} / 2</label>
        <button className="course" title="Reverse preferred heading" onClick={() => cmd('heading', p)}>
          {b.north ? '↑ North' : '↓ South'} · {route.length * 3} m
        </button>
      </div>
      <div className="tabs berths">
        {[0, 1].map((j) => {
          const t = shipAt(j)
          return (
            <button key={j} aria-pressed={slot === j} onClick={() => setSlot(j)}>
              <small>Berth {j + 1}</small>
              {t ? modelOf(t) + ' · ' + (t.tier ?? 1) : 'Vacant'}
            </button>
          )
        })}
      </div>
      {empty && (
        <p className="note">Port idle. Repair the canal or connect to a river or sea plot you control.</p>
      )}
      {ship ? (
        <Fitted key={shipId(ship)} b={b} t={ship} idle={empty} />
      ) : (
        <>
          <div className="catalog">
            {models.map((name) => {
              const h = statsFor(name)
              return (
                <button key={name} aria-pressed={model === name} onClick={() => choose(name)}>
                  {h.cargo ? <Sailboat /> : <Warship />}
                  <span>
                    {name}
                    <small>
                      {h.cargo ? 'Trade' : 'Warship'} · {h.gold}g / {h.wood} timber
                    </small>
                  </span>
                </button>
              )
            })}
          </div>
          <p>
            <Ratings spec={spec} />
          </p>
          {spec.kind === 'Trader' ? (
            <Cargo good={good} change={change} n={spec.cargo} />
          ) : (
            <p>Patrols the route and engages enemy vessels first, then nearby raiders and hostile troops.</p>
          )}
          <button
            className="wide primary"
            disabled={empty || v.gold < spec.gold || v.wood < spec.wood}
            onClick={() => cmd('commission', { ...p, j: slot, value: model + '|' + good })}
          >
            Buy {model} · {spec.gold}g / {spec.wood} timber
          </button>
        </>
      )}
    </div>
  )
}
function Fitted({ b, t, idle }: { b: Building; t: Ship; idle: boolean }) {
  const [confirm, setConfirm] = useState(false)
  const v = s.w.v[s.seat],
    tier = t.tier ?? 1,
    name = modelOf(t)
  const spec = statsFor(name, tier),
    next = statsFor(name, tier + 1)
  const order = (type: string, value?: string) => cmd(type, { x: b.x, z: b.z, j: shipId(t), value })
  const cost = repairCost(t)
  const wait = (t.nextLoad ?? 0) - s.w.time
  return (
    <>
      <h3>
        {name} · Tier {tier}
      </h3>
      <progress value={t.hp} max={spec.hp} />
      <p>
        {t.hp} / {spec.hp} hull ·{' '}
        {idle
          ? 'Moored'
          : t.kind === 'Patrol'
            ? 'Patrolling'
            : t.cargo
              ? 'Carrying ' + (t.load ?? 5) + ' ' + t.cargo
              : t.back && t.index
                ? 'Returning'
                : wait > 0
                  ? 'Loading in ' + wait + 's'
                  : 'Waiting for ' + exportOf(b, t)}
      </p>
      {t.kind === 'Trader' ? (
        <Cargo good={exportOf(b, t)} change={(g) => order('shipExport', g)} n={spec.cargo} />
      ) : (
        <p>
          <Ratings spec={spec} />
        </p>
      )}
      {cost > 0 && (
        <button className="wide" disabled={cost > v.wood} onClick={() => order('repairShip')}>
          Repair hull · {cost} timber
        </button>
      )}
      {tier < 3 ? (
        <div className="refit">
          <label>Tier {tier + 1} refit</label>
          <Ratings spec={next} />
          <button
            className="wide"
            disabled={v.gold < next.gold || v.wood < next.wood}
            onClick={() => order('upgradeShip')}
          >
            Upgrade · {next.gold}g / {next.wood} timber
          </button>
        </div>
      ) : (
        <p className="note">Fully upgraded</p>
      )}
      {confirm ? (
        <>
          <p>Retire this ship and free its berth? {t.cargo ? 'Cargo aboard will be lost.' : ''}</p>
          <div className="row equal">
            <button onClick={() => order('retireShip')}>Sell · {salvage(t)}g</button>
            <button onClick={() => setConfirm(false)}>Cancel</button>
          </div>
        </>
      ) : (
        <button className="wide" onClick={() => setConfirm(true)}>
          Retire ship
        </button>
      )}
    </>
  )
}
