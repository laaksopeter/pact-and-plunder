import { waterSheet } from './mapWater'
import { useMemo, useState } from 'react'
import { Castle, Crown, X, Compass } from 'lucide-react'
import { s, cmd, center, update } from './session'
import { known } from './frontier'
import { title, sovereign, administration, inReach, radiusOfProtection } from './realms'
import { mapSeed, colors, decode, type Fort, stats, distance } from './world'

function plots(count: number) {
  return count + ' ' + (count === 1 ? 'plot' : 'plots')
}
export function courts() {
  s.panel = 'Powers'
  s.selection = s.cursor = s.anchor = null
  s.tool = ''
  update()
}
export function courtView(f: Fort, inspect = true) {
  s.zoom = [35, 39, 47, 61, 82, 100][f.crown?.rank ?? 0]
  s.yaw = 0.47
  center(f)
  if (inspect) s.selection = { x: f.x, z: f.z }
  update()
}
export function Patron({ f }: { f: Fort }) {
  const v = s.w.v[s.seat]
  if (
    !f.crown ||
    f.crown.rank < 4 ||
    f.status !== 'Active' ||
    f.court.ties[s.seat] === 'Hostile' ||
    (v.patron && v.patron !== f.id)
  )
    return null
  if (!v.patron && !inReach(s.w, v, f))
    return <p>Outside the {radiusOfProtection} m protection range of this capital.</p>
  return (
    <div className="charter">
      <label>{f.name}</label>
      <p>
        Pay 20 gold now and each minute for protection. Your liege will intercept up to four raiders per
        attack. Miss a payment and protection ends.
      </p>
      {v.patron === f.id ? (
        <button className="wide" onClick={() => cmd('pledge', { value: f.id, j: 0 })}>
          Leave protection · −10 trust
        </button>
      ) : (
        <div className="row equal">
          <button disabled={v.gold < 20} onClick={() => cmd('pledge', { value: f.id, j: 1 })}>
            Swear fealty
          </button>
          {v.offer === f.id && <button onClick={() => cmd('pledge', { value: f.id, j: 0 })}>Decline</button>}
        </div>
      )}
    </div>
  )
}
export function Subjects() {
  const w = s.w,
    v = w.v[s.seat],
    f = w.forts[v.patron ?? v.offer ?? '']
  return (
    <>
      {w.domains && (
        <button className="wide primary" onClick={courts}>
          <Crown />
          Political map
        </button>
      )}
      {f && <Patron f={f} />}
    </>
  )
}
export function Census() {
  const w = s.w,
    i = s.seat,
    v = w.v[i],
    m = stats(w, i),
    a = administration(w, i)
  if (!w.domains) return null
  const delayed = m.jobs < m.pop / 2 || v.tax === 12
  return (
    <div className="charter">
      <label>
        {title(m.pop)} · {m.pop} residents · {m.beds} beds
      </label>
      <p>
        {m.pop >= m.beds
          ? 'Zone housing to welcome more families.'
          : v.stock.hungry || v.stock.morale < 35
            ? 'Growth paused. Restore food and morale.'
            : 'New arrivals every ' +
              (delayed ? 60 : 30) +
              's.' +
              (delayed ? ' Add jobs and keep taxes at 10% or less.' : '')}
      </p>
      <label>
        Land · {m.plots} / {a.limit} plots
      </label>
      <p>
        {a.reason || 'Ready to expand.'} Next deed requires {a.need} people, {a.timber} timber and {a.stone}{' '}
        stone.
      </p>
    </div>
  )
}
export function Place() {
  const w = s.w,
    p = s.hero ? w.v[s.seat].hero : s.focus,
    f = sovereign(w, p)
  if (!f?.crown || !known(w, s.seat, f) || s.panel || s.selection || s.tool) return null
  return (
    <div className="place">
      <Crown />
      <div>
        <strong>{f.name}</strong>
        <small>
          {plots(f.crown.plots.length)} · {f.crown.years} years of rule
        </small>
      </div>
    </div>
  )
}
export function Lineage({ f }: { f: Fort }) {
  const c = f.crown
  if (!c) return null
  return (
    <>
      <p>
        {c.years} years of rule · {plots(c.plots.length)} · {c.posts.length} satellite{' '}
        {c.posts.length === 1 ? 'settlement' : 'settlements'}
        {c.port ? ' · Port' : ''}
      </p>
      <button className="wide" onClick={() => courtView(f, false)}>
        <Castle />
        View capital
      </button>
      <Patron f={f} />
    </>
  )
}
export function Powers({ inspect }: { inspect: (f: Fort) => void }) {
  const w = s.w,
    i = s.seat,
    v = w.v[i]
  const list = Object.values(w.forts)
    .filter((f) => f.crown && f.status === 'Active' && known(w, i, f))
    .sort((a, b) => b.crown!.rank - a.crown!.rank || distance(v, a) - distance(v, b))
  const [chosen, choose] = useState('')
  const f = list.find((f) => f.id === chosen) ?? list[0],
    c = f?.crown
  const close = () => {
    s.panel = ''
    update()
  }
  const spanX = Math.max(
    578,
    ...list.flatMap((t) => t.crown!.plots.map((id) => Math.abs(decode(id).x) + 68)),
    ...Object.keys(w.land).map((id) => Math.abs(decode(id).x) + 35),
  )
  const spanZ = Math.max(
    561,
    ...list.flatMap((t) => t.crown!.plots.map((id) => Math.abs(decode(id).z - 66) + 80)),
    ...Object.keys(w.land).map((id) => Math.abs(decode(id).z - 66) + 35),
  )
  const seed = mapSeed(w)
  const water = useMemo(
    () => waterSheet(seed, 0, 66, spanX * 2, spanZ * 2, Math.min(640, Math.round(spanX * 0.78))).toDataURL(),
    [seed, spanX, spanZ],
  )
  const links = Object.entries(c?.links ?? {}).filter(([k]) => list.some((t) => t.id === k))
  return (
    <div className="mapback" onClick={close}>
      <section className="frame politics" onClick={(e) => e.stopPropagation()}>
        <button className="plain close" title="Close political map" onClick={close}>
          <X />
        </button>
        <h2>
          <Crown /> Crowns of the realm
        </h2>
        <div className="atlasSpread">
          <div>
            <svg
              viewBox={[-spanX, 66 - spanZ, spanX * 2, spanZ * 2].join(' ')}
              className="regions"
              aria-label="Political borders and known capitals"
            >
              <defs>
                <pattern
                  id="graticule"
                  patternUnits="userSpaceOnUse"
                  width="33"
                  height="33"
                  x="-16.5"
                  y="-16.5"
                >
                  <rect width="33" height="33" fill="#263d39" stroke="#324944" strokeWidth="1" />
                </pattern>
              </defs>
              <rect x={-spanX} y={66 - spanZ} width={spanX * 2} height={spanZ * 2} fill="url(#graticule)" />
              {list.map((t) => (
                <g key={t.id} onClick={() => choose(t.id)} className="province">
                  <title>{t.name}</title>
                  {t.crown!.plots.map((id) => {
                    const a = decode(id)
                    return (
                      <rect
                        key={id}
                        x={a.x - 16.5}
                        y={a.z - 16.5}
                        width={33.4}
                        height={33.4}
                        fill={t.crown!.color}
                        opacity={t === f ? 1 : 0.7}
                      />
                    )
                  })}
                  {t.crown!.posts.map((id) => {
                    const a = decode(id)
                    return <circle key={id} cx={a.x} cy={a.z} r="4" fill="#fff1c1" opacity="0.65" />
                  })}
                </g>
              ))}
              {Object.entries(w.land).map(([id, n]) => {
                const a = decode(id)
                return <rect key={id} x={a.x - 16.5} y={a.z - 16.5} width="33" height="33" fill={colors[n]} />
              })}
              <image
                x={-spanX}
                y={66 - spanZ}
                width={spanX * 2}
                height={spanZ * 2}
                href={water}
                opacity={0.84}
                pointerEvents="none"
                preserveAspectRatio="none"
              />
              {links.map(([id, tie]) => (
                <line
                  key={id}
                  x1={f.x}
                  y1={f.z}
                  x2={w.forts[id].x}
                  y2={w.forts[id].z}
                  stroke={tie === 'War' ? '#ff8770' : tie === 'Alliance' ? '#88f2d2' : '#efcf93'}
                  strokeWidth="3.5"
                  strokeDasharray={tie === 'Alliance' ? undefined : '10 9'}
                />
              ))}
              {list.map((t) => (
                <g
                  key={t.id}
                  className="province"
                  onClick={() => choose(t.id)}
                  transform={'translate(' + t.x + ' ' + t.z + ')'}
                >
                  <circle
                    r={t === f ? 23 : 17}
                    stroke="#fff2c9"
                    strokeWidth={t === f ? 5 : 2}
                    fill="#15292a"
                  />
                  <path d="M-11 -8L-5 -2L0 -10L5 -2L11 -8L9 7H-9Z" fill="#ffd788" />
                  {t.crown!.rank >= 4 && <text y={-35}>{t.name}</text>}
                </g>
              ))}
              <circle cx={v.x} cy={v.z} r="14" fill="#62e2f9" stroke="#fff" strokeWidth="4" />
              <text x={v.x} y={v.z - 30}>
                Home
              </text>
              <text x={520} y={-425}>
                N
              </text>
            </svg>
            <div className="mapFoot">
              Each square spans 33 m · Dots mark satellites · Scout to reveal smaller courts
            </div>
          </div>
          <div className="courtNotes">
            {f && c && (
              <>
                <select aria-label="Known crowns" value={f.id} onChange={(e) => choose(e.target.value)}>
                  {list.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <label>
                  {f.court.lord} · Year {c.years} of the dynasty
                </label>
                <div className="census">
                  <div>
                    <strong>{c.plots.length}</strong>Plots
                  </div>
                  <div>
                    <strong>{c.posts.length}</strong>Satellites
                  </div>
                  <div>
                    <strong>{Math.round(distance(v, f))} m</strong>Away
                  </div>
                </div>
                <p>
                  {v.reports?.[f.id]
                    ? (v.reports[f.id].rank < 3 ? 'Estimate · ' : 'Scout · ') +
                      v.reports[f.id].pop.toLocaleString() +
                      ' residents, ' +
                      v.reports[f.id].army +
                      ' troops'
                    : c.rank === 5
                      ? 'Imperial census · 5,000+ residents'
                      : c.rank === 4
                        ? 'Royal census · 1,500+ residents'
                        : 'Survey for a population estimate.'}
                </p>
                <div className="row equal">
                  <button onClick={() => courtView(f, false)}>View capital</button>
                  <button onClick={() => inspect(f)}>Visit court</button>
                </div>
                <button
                  className="wide"
                  disabled={!!v.mission || v.gold < 25}
                  onClick={() => cmd('scout', { value: f.id })}
                >
                  <Compass />
                  {v.mission ? 'Scout away · ' + (v.mission.due - w.time) + 's' : 'Send scout · 25 gold'}
                </button>
                <label>Foreign relations</label>
                {links.map(([id, tie]) => (
                  <button className="slot" key={id} onClick={() => choose(id)}>
                    {w.forts[id].name}
                    <small>{tie}</small>
                  </button>
                ))}
              </>
            )}
            <label>Realm chronicle</label>
            {w.chronicle?.slice(0, 4).map((text, n) => (
              <p key={n}>{text}</p>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
