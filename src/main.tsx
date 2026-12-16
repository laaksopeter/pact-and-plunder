import { pending, bearing } from './raids'
import { tower } from './ramparts'
import { Party, Direct, Campaigns } from './Party'
import { reserved } from './session'
import { courts, Powers, Lineage, Place, Subjects, courtView } from './Politics'
import { sovereign } from './realms'
import { Council, Intel, Infrastructure, Muster, StartingMap } from './Management'
import { known, threshold } from './frontier'
import { siteReason } from './origins'
import { defaultSeat } from './world'
import { createRoot } from 'react-dom/client'
import { useState, useSyncExternalStore, useRef, useEffect, type ReactNode } from 'react'
import {
  Castle,
  Users,
  BookOpen,
  Volume2,
  VolumeX,
  Download,
  Upload,
  ChevronRight,
  ChevronLeft,
  FolderOpen,
  Shield,
  Crown,
  Dices,
  Copy,
  Play,
  Pause,
  Save,
  LogOut,
  X,
  Hammer,
  Map,
  Flag,
  Swords,
  Coins,
  Trees,
  Home,
  Eye,
  CloudLightning,
  Handshake,
  Plus,
  LocateFixed,
  Check,
  Compass,
  Settings,
  Flame,
  MapPin,
  RotateCw,
  Pickaxe,
  Skull,
} from 'lucide-react'
import '@fontsource/cinzel/latin-700.css'
import '@fontsource/cinzel/latin-600.css'
import '@fontsource/alegreya/latin-400.css'
import './style.css'
import { Scene } from './Scene'
import { Wheat } from 'lucide-react'
import {
  caravanPeriod,
  profiles,
  goods,
  value,
  work,
  forecast,
  wall,
  protectedBy,
  landInfo,
  gates,
  output,
} from './economy'
import { yieldInfo, Builder, Town, Atlas, ToolTray, rotate, landMap, selectTool } from './Planning'
import { defenders, stats, lot, decode, served, connected, zones } from './world'
import './planning.css'
import {
  s,
  subscribe,
  snapshot,
  update,
  toast,
  canAccelerate,
  unlock,
  sound,
  host,
  join,
  start,
  menu,
  choose,
  cycle,
  cmd,
  pause,
  center,
  toggleHero,
  copyRoom,
  save,
  loadGame,
  exportGame,
  importGame,
} from './session'
import {
  realm,
  names,
  prices,
  colors,
  distance,
  requirements,
  income,
  threat,
  type Fort,
  type Point,
} from './world'
function go(page: string) {
  s.screen = page
  update()
}
function panel(page: string) {
  s.anchor = s.cursor = null
  if (page === 'Land' && s.panel !== 'Land') return landMap()
  s.panel = s.panel === page ? '' : page
  s.selection = null
  s.tool = ''
  update()
}
function Ornament() {
  return (
    <div className="orn">
      <i />
      <Crown size={34} strokeWidth={1.4} />
      <i />
    </div>
  )
}
function Sound() {
  return (
    <button
      className="icon"
      title={s.muted ? 'Enable sound' : 'Mute sound'}
      onClick={() => {
        s.muted = !s.muted
        localStorage.mute = s.muted ? 'yes' : 'no'
        sound('gold')
        update()
      }}
    >
      {s.muted ? <VolumeX /> : <Volume2 />}
    </button>
  )
}
function Files() {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className="row files">
      <button onClick={() => ref.current?.click()}>
        <Upload />
        Import Save
      </button>
      <button onClick={exportGame} disabled={!s.saved && s.screen !== 'game'}>
        <Download />
        Export Save
      </button>
      <input
        type="file"
        accept=".json"
        hidden
        ref={ref}
        onChange={(e) => {
          if (e.target.files?.[0]) void importGame(e.target.files[0])
          e.target.value = ''
        }}
      />
    </div>
  )
}
function Title() {
  return (
    <section className="title">
      <Ornament />
      <h1>
        Pact <em>&amp;</em>
        <br />
        Plunder
      </h1>
      <div className="tag">
        <i />A kingdom sandbox
        <i />
      </div>
      <nav>
        <button className="primary" onClick={() => go('new')}>
          <Castle />
          New Realm
          <ChevronRight />
        </button>
        <button onClick={() => loadGame()} disabled={!s.saved}>
          <FolderOpen />
          Load Saved Realm
          <ChevronRight />
        </button>
        <button onClick={() => go('join')}>
          <Users />
          Join Room
          <ChevronRight />
        </button>
      </nav>
      <Files />
      {s.saved && (
        <button className="wide" onClick={() => go('campaigns')}>
          Saved campaigns
        </button>
      )}
    </section>
  )
}
function Card({ title, children, back = menu }: { title: string; children: ReactNode; back?: () => void }) {
  return (
    <section className="card frame">
      <button title="Back" className="back plain" onClick={back}>
        <ChevronLeft />
        Back
      </button>
      <Ornament />
      <h2>{title}</h2>
      {children}
    </section>
  )
}
function randomWorldSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(7, '0')
}
function Setup() {
  const [starts, setStarts] = useState(names.map((_, i) => defaultSeat(i)))
  const [count, set] = useState(1),
    [labels, change] = useState([...names]),
    [seed, setName] = useState(randomWorldSeed)
  function setSeed(name: string) {
    setStarts(names.map((_, i) => defaultSeat(i)))
    setName(name)
  }
  return (
    <Card title="New Realm">
      <div className="seats">
        <label>Controlled villages</label>
        <div className="row equal">
          {[1, 2, 3, 4].map((i) => (
            <button
              aria-pressed={i === count}
              key={i}
              onClick={() => {
                if (i > count) {
                  const next = starts.slice(0, count)
                  while (next.length < i) {
                    let pick = defaultSeat(next.length)
                    if (next.some((a) => distance(pick, a) < 99)) {
                      const preview = realm(seed.trim() || 'Riverfall', labels.slice(0, next.length), next)
                      pick = Array.from({ length: 169 }, (_, n) => ({
                        x: ((n % 13) - 6) * 33,
                        z: (Math.floor(n / 13) - 4) * 33,
                      }))
                        .sort((a, b) => distance(a, pick) - distance(b, pick))
                        .find((p) => !siteReason(preview, next.length, p))!
                    }
                    next.push(pick)
                  }
                  setStarts(next)
                }
                set(i)
              }}
            >
              {i}
            </button>
          ))}
        </div>
        <label>Village names</label>
        {labels.slice(0, count).map((name, i) => (
          <div className="row" key={i}>
            <Shield fill={colors[i]} />
            <input
              aria-label={'Village ' + (i + 1)}
              maxLength={22}
              value={name}
              onChange={(e) => change(labels.map((l, j) => (j === i ? e.target.value : l)))}
            />
          </div>
        ))}
        <label>World seed</label>
        <div className="row">
          <input
            aria-label="World seed"
            value={seed}
            maxLength={60}
            onChange={(e) => setSeed(e.target.value)}
          />
          <button title="Random seed" className="icon" onClick={() => setSeed(randomWorldSeed())}>
            <Dices />
          </button>
        </div>
      </div>
      <StartingMap
        seed={seed.trim() || 'Riverfall'}
        names={labels}
        points={starts.slice(0, count)}
        choose={(index, p) => setStarts(starts.map((a, j) => (index === j ? p : a)))}
      />
      <button
        className="wide primary"
        onClick={() =>
          host(
            realm(
              seed.trim() || 'Riverfall',
              labels.slice(0, count).map((l, i) => l.trim() || names[i]),
              starts.slice(0, count),
            ),
          )
        }
      >
        Create Realm
        <ChevronRight />
      </button>
    </Card>
  )
}
function Lobby() {
  return (
    <Card title="Realm Lobby">
      <div className="row between">
        <div>
          <small>Room code</small>
          <h2 className="code">{s.code || 'Direct'}</h2>
        </div>
        <button onClick={copyRoom} disabled={!s.code}>
          <Copy />
          Copy Link
        </button>
      </div>
      <p>
        {s.online} · Seed {s.w.seed}
      </p>
      <label>Claim a village</label>
      {s.w.v.map((v, i) => (
        <button
          key={i}
          className="slot"
          aria-pressed={s.seat === i}
          disabled={reserved(i) || (!!s.claims[i] && s.seat !== i)}
          onClick={() => choose(i)}
        >
          <Shield fill={colors[i]} />
          {v.name}
          <small>{s.seat === i ? 'You' : s.claims[i] ? 'Occupied' : reserved(i) ? 'Reserved' : 'Open'}</small>
        </button>
      ))}
      <p>
        {s.guest
          ? s.seat < 0
            ? 'Select an open village to join.'
            : 'Waiting for the host to start.'
          : 'Start with any number of players. Press Tab in play to switch to an open village.'}
      </p>
      {!s.guest && (
        <button className="primary wide" disabled={s.seat < 0} onClick={start}>
          <Play />
          Start Realm
        </button>
      )}
      <Party />
      {!s.guest && s.w.v.length > 1 && <Direct host />}
    </Card>
  )
}
function Join() {
  const [code, set] = useState(s.code || location.hash.slice(1, 5).toUpperCase())
  return (
    <Card title="Join Room">
      <label>Four-letter room code</label>
      <input
        className="code"
        maxLength={4}
        value={code}
        onChange={(e) => set(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
      />
      <p>{s.online || 'Ask the host for the code in their realm lobby.'}</p>
      <button className="wide primary" disabled={code.length !== 4} onClick={() => join(code)}>
        Join Room
        <ChevronRight />
      </button>
      <Direct host={false} />
    </Card>
  )
}
function Relay() {
  const [draft, setDraft] = useState({
    turn: s.turn,
    username: s.username,
    credential: s.credential,
    signal: s.signal,
  })
  return (
    <Card title="Network" back={() => go('menu')}>
      <p>
        Public STUN servers are enabled. For restrictive networks, configure a TURN relay before creating or
        joining a room. Credentials stay in this tab.
      </p>
      {(['turn', 'username', 'credential'] as const).map((v, i) => (
        <div key={v}>
          <label>{['TURN URL', 'Username', 'Password'][i]}</label>
          <input
            type={i === 2 ? 'password' : 'text'}
            value={draft[v]}
            onChange={(e) => {
              setDraft({ ...draft, [v]: e.target.value })
            }}
          />
        </div>
      ))}
      <label>Optional PeerServer URL</label>
      <input
        aria-label="PeerServer URL"
        placeholder="Default room service"
        value={draft.signal}
        onChange={(e) => {
          setDraft({ ...draft, signal: e.target.value.trim() })
        }}
      />
      <button
        className="wide primary"
        onClick={() => {
          if (draft.signal) {
            try {
              const u = new URL(draft.signal)
              if (
                (u.protocol !== 'https:' &&
                  !(u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname))) ||
                u.username ||
                u.password ||
                u.hash ||
                u.search
              )
                throw Error()
            } catch {
              return toast('Use an HTTPS PeerServer address or leave it empty')
            }
          }

          if (draft.turn && !/^turns?:/i.test(draft.turn)) return toast('Use a turn: or turns: URL')
          Object.assign(sessionStorage, {
            signal: draft.signal,
            turn: draft.turn,
            turnuser: draft.username,
            turnpass: draft.credential,
          })
          Object.assign(s, draft)
          go('menu')
        }}
      >
        <Check />
        Save settings
      </button>
    </Card>
  )
}
function Guide() {
  return (
    <div className="guide">
      <h3>Lord view</h3>
      <p>
        M opens the political map. WASD pans, Q / E or right drag orbits, and the wheel zooms. Click a plot to
        inspect it. Tab switches open seats. Use the crosshair to return home. In solo play, click the speed
        button to advance time.
      </p>
      <p>
        Choose a crown to see its territories and allies. In new realms, courts within 440 m can offer
        protection for 20 gold per minute. Send scouts to reveal local powers and estimate their armies.
        Attacking a stronghold means defeating its reserves before the keep can fall.
      </p>
      <h3>Land and construction</h3>
      <p>
        Press L to survey land. A plus marks a neighboring plot for sale. B opens Build. Drag roads and walls
        to form corners or paint rectangular housing, trade and craft zones. R turns a wall. Select an
        existing wall to rotate it. Fit a gate into a straight wall or any road on your land under Defence.
        Click it to open or close. An open gate allows trade and risks infiltration. Watchtowers help.
        Prolonged closure hurts morale, income and alliances. Troops seek openings and can batter a shut gate.
        Only catapults and cannons can breach walls in combat. Leave space for them in crowded streets.
      </p>
      <h3>Growing a town</h3>
      <p>
        Houses add beds. Food, jobs and morale attract families. Your first new plot needs 30 residents, 30
        timber, two stone and 125 gold. A hall lets you govern ten more plots. Build → Plans includes a
        Citadel for a clear plot and a Kingdom for a clear 3 × 3 block outside your home.
      </p>
      <p>
        Every two to five seconds a zoned site near a road connected to your keep, outpost or annexed fort
        develops. Click the population counter to change taxes and check demand. Citizens travel between
        streets. Traders bring gold and builders repair nearby damage using timber.
      </p>
      <p>
        Roads and a well within 20 units unlock stone homes, workshops and markets. A market within 15 and
        watchtower within 26 plus 2 stone unlock the grand guild tier. Income arrives every six seconds.
      </p>
      <h3>Provisions and crafts</h3>
      <p>
        Click food for the ledger. Feed four residents with one food each harvest. Hunger stops construction
        and cuts taxes. Choose Trades in Build. Connect farms and mills, woodlots in forests and quarries and
        mines on high ground. Smiths supply arms to reduce recruitment costs. Weavers produce cloth for sale.
      </p>
      <p>
        Check Events for forecasts. Cover buildings with wells against fire, ditches against floods and
        shelters against storms and quakes. Click a damaged building to repair. Clear rubble in Lord view
        within a minute to recover stone. Loose rubble never blocks movement.
      </p>
      <h3>Diplomacy</h3>
      <p>
        Send a scout in Frontier to locate courts. Train scouts for more accurate reports. Gifts and exports
        build trust. Each ruler has different terms for an alliance. Warlike rulers may raid a poorly defended
        neighbor. Allied rulers send supplies each minute. Offer an alliance to friends in Diplomacy, then set
        up caravans. The buyer keeps at least 80 gold.
      </p>
      <h3>Conquest</h3>
      <p>
        Guards patrol until ordered to march. Archers provide ranged support. Wounded troops retreat to heal.
        Recruit militia, select a frontier target and march. Annex for tribute or raze for loot. Declare
        hostility and launch a siege in Land. Hold the plot center for ten seconds with no defending troops
        and destroy any keep there. A defeated village resettles. A runaway ruler carries an extra 150 gold
        bounty.
      </p>
      <h3>Hero view · V</h3>
      <p>
        WASD to move, mouse to look, Space to jump, hold Shift to run or tap it to mount. Click to strike, F
        to switch weapons. Hold right click to guard. Rest between strikes to recover stamina. Buildings block
        shots. E fills a bucket at a well or river, douses flames, repairs a bridge, or takes gold from a
        hostile treasury, storehouse or unprotected keep. Press C on foot to sneak. You can now also steal
        from allies and neutral rulers with E. Get 14 m away before suspicion reaches 100%, then use E at your
        keep. If caught, open Frontier to pay or refuse restitution within two minutes.
      </p>
    </div>
  )
}
function Route({ j, f }: { j?: number; f?: Fort }) {
  const i = s.seat,
    v = s.w.v[i],
    route = f ? f.court.routes[i] : v.stock.routes[j!]
  return (
    <>
      <label>Export every {caravanPeriod(s.w, v, f ?? s.w.v[j!])}s</label>
      <select
        aria-label={'Export to ' + (f?.name ?? s.w.v[j!].name)}
        value={route || ''}
        onChange={(e) =>
          f
            ? cmd('envoy', {
                value: f.id,
                j: e.target.value ? goods.indexOf(e.target.value as (typeof goods)[number]) : -4,
              })
            : cmd('convoy', { j, value: e.target.value })
        }
      >
        <option value="">No caravan</option>
        {goods.map((k) => (
          <option key={k} value={k}>
            {k === 'food' ? 6 : 2} {k} for {value[k] * (k === 'food' ? 6 : 2)} gold
          </option>
        ))}
      </select>
      <p>
        Requires open gates, a connected market, enough stock and a buyer with an 80 gold reserve. Keep 15
        food in reserve.
      </p>
      {v.stock.report && <p className="note">{v.stock.report}</p>}
    </>
  )
}
function Court({ f }: { f: Fort }) {
  const i = s.seat,
    c = f.court,
    knownNature = s.w.v[i].reports?.[f.id]?.nature,
    p = profiles[c.nature],
    tie = c.ties[i] || 'Neutral'
  const send = (j: number) => cmd('envoy', { value: f.id, j })
  return (
    <>
      <label>
        {c.lord} · {knownNature ?? 'Unknown disposition'}
      </label>
      <p>
        {tie} · {c.trust[i] ?? 0} trust
      </p>
      <p>
        {!knownNature
          ? 'Send a scout to learn this ruler’s temperament.'
          : knownNature === 'Warlike'
            ? 'Often raids weak neighbors.'
            : knownNature === 'Guarded'
              ? 'May raid undefended holdings.'
              : 'Favors peaceful trade.'}{' '}
        {tie === 'Allied'
          ? 'Sends ' + p.offer + ' each minute and helps repel raids.'
          : tie === 'Hostile'
            ? 'A truce requires 10 trust.'
            : 'Alliance requires ' + threshold(s.w.v[i], c) + ' trust. Trade earns 5 per shipment.'}
      </p>
      <div className="row equal">
        <button onClick={() => send(-2)}>Gift 40g · +10</button>
        {tie !== 'Allied' && (
          <button onClick={() => send(-3)}>{tie === 'Hostile' ? 'Seek truce' : 'Propose alliance'}</button>
        )}
      </div>
      {tie !== 'Hostile' && (
        <>
          <button className="wide" onClick={() => send(-5)}>
            Buy {Math.floor(40 / value[p.offer])} {p.offer} · 40 gold
          </button>
          <Route f={f} />
          <button className="wide" onClick={() => send(-1)}>
            Declare war
          </button>
        </>
      )}
    </>
  )
}
function Fate({ f }: { f: Fort }) {
  return (
    <>
      <h3>{f.name}</h3>
      {f.status === 'Active' && <Lineage f={f} />}
      <p>
        {f.status} · {f.hp} / {f.max} strength
      </p>
      <progress max={f.max} value={f.hp} />
      {f.status === 'Active' && <Intel f={f} />}
      {['Annexed', 'Ruins'].includes(f.status) && s.w.land[lot(f)] === s.seat && (
        <button
          className="primary wide"
          onClick={() => {
            s.zoom = 30
            s.yaw = 0.44
            center(f)
            panel('Build')
          }}
        >
          Develop plot
        </button>
      )}
      {f.status === 'Annexed' && f.owner === s.seat && (
        <button
          onClick={() => {
            cmd('visit', { x: f.x, z: f.z })
            toggleHero()
          }}
        >
          Enter as Hero
        </button>
      )}
      {f.status === 'Active' && (
        <>
          <Court f={f} />
          <p>
            In Hero view, press C on foot to sneak, then E at the gold seal southwest or barrels northeast of
            the fort. Leave quickly and deliver the goods at your keep. Getting caught can cost an alliance.
          </p>
          {f.court.ties[s.seat] !== 'Allied' && (
            <>
              <p>Marching here declares war and cancels trade.</p>
              <button onClick={() => cmd('march', { x: f.x, z: f.z })}>
                <Swords />
                March here
              </button>
            </>
          )}
        </>
      )}
      {f.status === 'Defeated' && f.owner === s.seat && (
        <>
          <p>
            Annex the remaining territories for tribute, or raze the capital for loot and release its
            provinces.
          </p>
          <button className="primary wide" onClick={() => cmd('fate', { value: f.id, j: 1 })}>
            Annex · +14 gold / +7 timber
          </button>
          <button className="wide" onClick={() => cmd('fate', { value: f.id, j: 0 })}>
            <Flame />
            Raze · +450 gold / +120 timber
          </button>
        </>
      )}
    </>
  )
}
function viewFort(f: Fort) {
  courtView(f)
}
function Inspector({ p }: { p: Point }) {
  const w = s.w,
    i = s.seat,
    b = w.buildings.find((b) => distance(p, b) < 0.1),
    f = Object.values(w.forts).find((f) => known(w, i, f) && (distance(f, p) < 5 || sovereign(w, p) === f))
  if (f && (!b || f.status !== 'Ruins')) return <Fate f={f} />
  if (!b)
    return (
      <>
        <h3>
          {w.land[lot(p)] === i ? 'Your land' : w.land[lot(p)] === undefined ? 'Unclaimed' : 'Occupied'}
        </h3>
        <p>
          Grid {p.x}, {p.z} · {landInfo(w, p)}
        </p>
        {w.land[lot(p)] === i ? (
          <button onClick={() => panel('Build')}>
            <Hammer />
            Build
          </button>
        ) : (
          <button onClick={() => landMap(p)}>
            <MapPin />
            Survey plot
          </button>
        )}
      </>
    )
  return (
    <>
      <h3>{b.kind}</h3>
      <p>
        {w.v[b.owner].name} · {b.hp}% integrity
      </p>
      <Infrastructure b={b} />
      {b.owner === i && b.kind === 'Gate' && b.hp > 0 && (
        <>
          <button className="primary wide" onClick={() => cmd('gate', { x: b.x, z: b.z })}>
            {b.open ? 'Close gate' : 'Open gate'}
          </button>
          <p>
            {b.open
              ? 'Caravans can enter. Watchtowers within 26 m and guard towers within 16 m reduce infiltration.'
              : 'Closed to traffic. Closing every gate halts trade and erodes trust every 30s.'}{' '}
            Closed gates lower morale and taxes.
          </p>
        </>
      )}
      {b.owner === i && (wall(b) || tower(b.kind)) && b.hp > 0 && b.tier === 1 && (
        <button className="wide" disabled={w.v[i].stock.stone < 4} onClick={() => cmd('reinforce', p)}>
          Reinforce · 4 stone
        </button>
      )}
      {tower(b.kind) && b.hp > 0 && (
        <p className="note">
          {b.kind === 'Watchtower' ? '26 m · 20 damage per second' : '16 m · 36 damage per second'} ·{' '}
          {b.links
            ? 'Joined to ramparts · resists ordinary attacks'
            : 'Drag walls to this tower to connect it.'}
        </p>
      )}
      {b.corner && <p>Corner tower · joins adjacent walls automatically.</p>}
      {work.includes(b.kind) && (
        <p className="note">
          {!served(b, connected(w, b.owner))
            ? 'Needs a connected road'
            : ['Farm', 'Woodlot', 'Mine', 'Quarry'].includes(b.kind)
              ? yieldInfo(b.kind, b)
              : b.kind === 'Smithy'
                ? '2 ore + 2 timber → 1 arms'
                : b.kind === 'Mill'
                  ? '+3 food for up to two farms'
                  : '1 surplus food → 1 cloth'}
        </p>
      )}
      {!b.planned && !['Wall', 'Gate', 'Road'].includes(b.kind) && (
        <p>
          Protected by{' '}
          {['Well', 'Ditch', 'Shelter'].filter((k) => protectedBy(w, b, b.owner, k)).join(' · ') ||
            'no nearby services'}
        </p>
      )}
      {!b.planned && ['House', 'Market', 'Workshop'].includes(b.kind) && (
        <>
          <h3>
            Tier {b.tier} · {['Timber', 'Stone', 'Grand Guild'][b.tier - 1]}
          </h3>
          {b.tier < 3 && <p>Grand Guild requires 2 stone · {w.v[b.owner].stock.stone} stored</p>}
          {requirements(w, b).map((met, i) => (
            <p key={i}>
              {met ? '✓' : '○'} {['Road access', 'Well', 'Market', 'Tower coverage'][i]}
            </p>
          ))}
        </>
      )}
      {b.planned && (
        <p>
          {served(b, connected(w, b.owner))
            ? 'Scheduled for development'
            : 'Waiting for a road connected to the keep or an outpost'}
        </p>
      )}
      {b.owner === i && (wall(b) || ['Ditch', 'Drawbridge'].includes(b.kind)) && !b.corner && (
        <button className="wide" onClick={rotate}>
          <RotateCw />
          Rotate {b.kind.toLowerCase()} · {b.turn ? 'N–S' : 'E–W'}
        </button>
      )}
      {((b.owner === i && !b.public && b.kind !== 'Keep') ||
        (b.public && b.kind === 'Road' && w.land[lot(b)] === i)) && (
        <button
          className="wide"
          disabled={!!(b.hp && b.fleet?.length)}
          onClick={() => {
            cmd('build', { ...p, value: 'Remove' })
            panel('')
          }}
        >
          <Pickaxe />
          {b.hp && b.fleet?.length ? 'Retire ships to remove' : 'Remove'}
        </button>
      )}
      {b.kind === 'Keep' && b.owner === i && (
        <button
          onClick={() => {
            cmd('visit', { x: b.x, z: b.z })
            toggleHero()
          }}
        >
          Enter as Hero
        </button>
      )}
      {b.hp < 100 && b.owner === i && <button onClick={() => cmd('repair', p)}>Repair · 5 timber</button>}
    </>
  )
}
function Contents() {
  const w = s.w,
    i = s.seat,
    v = w.v[i],
    n = w.units.filter((u) => u.owner === i).length
  switch (s.panel) {
    case 'Town':
      return <Town />
    case 'Build':
      return <Builder />
    case 'Militia':
      return (
        <>
          <p>
            {n} troops · {w.units.filter((u) => u.owner === i && u.role === 'Archer').length} archers
          </p>
          <small>
            {Array.from(new Set(w.units.filter((u) => u.owner === i).map((u) => u.state || 'Ready')))
              .map(
                (st) => st + ' ' + w.units.filter((t) => t.owner === i && (t.state || 'Ready') === st).length,
              )
              .join(' · ')}
          </small>
          <p>
            {v.stock.arms} arms · each saves 15 gold on recruitment. Patrol defends your village. March orders
            the company to a destination. Wounded soldiers withdraw for treatment.
          </p>
          <Muster />
          <button className="wide" onClick={() => cmd('patrol')}>
            <Shield />
            Patrol village
          </button>
          <button
            className="wide"
            onClick={() => {
              s.tool = 'March'
              s.panel = ''
              update()
            }}
          >
            <Flag />
            Set destination
          </button>
          <button className="wide" onClick={() => cmd('march', { x: v.x, z: v.z })}>
            <Home />
            Recall to keep
          </button>
        </>
      )
    case 'Frontier':
      return (
        <>
          <p>
            Choose a court to trade, seek an alliance or march. Annex or raze after victory to claim land.
          </p>
          {v.demand && (
            <section className="demand">
              <h3>{v.demand.name} demands restitution</h3>
              <p>
                Your hero was caught. Pay within {v.demand.due - w.time}s or lose more reputation.{' '}
                {v.demand.reprisal ? 'Refusal also brings a retaliatory raid.' : ''}
              </p>
              <div className="row">
                <button disabled={v.gold < v.demand.gold} onClick={() => cmd('restitution', { j: 1 })}>
                  Pay {v.demand.gold} gold
                </button>
                <button onClick={() => cmd('restitution', { j: 0 })}>Refuse</button>
              </div>
            </section>
          )}
          <Subjects />
          <Council />
          {Object.values(w.forts)
            .filter((f) => known(w, i, f))
            .sort((a, b) => distance(v, a) - distance(v, b))
            .map((f) => (
              <button className="slot" key={f.id} onClick={() => viewFort(f)}>
                <span>
                  {f.name}
                  <br />
                  <small>
                    {v.reports?.[f.id]?.nature ?? 'Unknown'} · {f.court.ties[i] || 'Neutral'}
                  </small>
                </span>
                <small>{f.status === 'Active' ? Math.round(distance(v, f)) + ' m' : f.status}</small>
              </button>
            ))}
        </>
      )
    case 'Diplomacy':
      return (
        <>
          <button onClick={() => cmd('event', { value: 'Aid', ...s.focus })}>
            <Flag />
            Call for Aid
          </button>
          <button className="wide" onClick={() => panel('Frontier')}>
            Visit AI courts
          </button>
          <p>Both rulers must agree to an alliance. Closing every gate for too long can break it.</p>
          {w.v.map((a, j) =>
            i === j ? null : (
              <div key={j}>
                <label>
                  {a.name}
                  {threat(w) === j ? ' · Crown bounty' : ''}
                </label>
                <p>
                  {v.relations[j]}{' '}
                  {v.relations[j] === 'Allied'
                    ? '· ' + v.stock.favor[j] + ' trust'
                    : a.stock.offers[i]
                      ? '· offer sent'
                      : ''}
                </p>
                {v.relations[j] === 'Allied' ? (
                  <>
                    <Route j={j} />
                    <button className="wide" onClick={() => cmd('relation', { j, value: 'Neutral' })}>
                      End alliance
                    </button>
                  </>
                ) : (
                  <button
                    className="wide"
                    disabled={!!a.stock.offers[i] && !v.stock.offers[j]}
                    onClick={() => cmd('relation', { j, value: 'Allied' })}
                  >
                    {v.stock.offers[j] ? 'Accept alliance' : 'Offer alliance'}
                  </button>
                )}
                {v.stock.offers[j] && (
                  <button className="wide" onClick={() => cmd('relation', { j, value: 'Decline' })}>
                    Decline
                  </button>
                )}
                {v.relations[j] !== 'Hostile' && (
                  <button className="wide" onClick={() => cmd('relation', { j, value: 'Hostile' })}>
                    Declare war
                  </button>
                )}
                <button className="wide" onClick={() => center(a)}>
                  Visit {a.name}
                </button>
                {v.relations[j] === 'Allied' && (
                  <button
                    className="wide"
                    onClick={() => {
                      cmd('visit', { x: a.x, z: a.z })
                      toggleHero()
                    }}
                  >
                    Enter as Hero
                  </button>
                )}
              </div>
            ),
          )}
        </>
      )
    case 'Events':
      return (
        <>
          <p className="note">
            Weather · {forecast(w).kind} at {w.v[forecast(w).i].name} in {forecast(w).in}s
          </p>
          <p>
            Wells stop fire within 20 m. Ditches protect crops and riverbanks within 10 m. Shelters protect
            buildings from storms and quakes within 24 m.
          </p>
          {v.stock.alarm && v.stock.alarm !== v.raidLog?.[0]?.message && (
            <p className="note">{v.stock.alarm}</p>
          )}
          <label>Border reports</label>
          {v.raidLog?.length ? (
            v.raidLog.map((entry, n) => (
              <p key={n} className="note">
                Day {1 + Math.floor(entry.at / 180)} · {entry.message}
              </p>
            ))
          ) : (
            <p>
              No raids reported. A truce can stop a raid before it reaches your lands. Close an exposed gate
              to stop an infiltrator.
            </p>
          )}
          <div className="row equal">
            {['Well', 'Ditch', 'Shelter'].map((k) => (
              <button key={k} onClick={() => selectTool(k)}>
                {k}
              </button>
            ))}
          </div>
          <label>Start a local event</label>
          {['Wildfire', 'Storm', 'Flood', 'Earthquake', 'Raid'].map((k) => (
            <button
              className="wide"
              key={k}
              onClick={() => {
                cmd('event', { value: k })
                center(v)
              }}
            >
              {k}
            </button>
          ))}
        </>
      )
    case 'Field Guide':
      return <Guide />
    default:
      return s.selection ? <Inspector p={s.selection} /> : null
  }
}
function PauseMenu() {
  return (
    <div className="overlay">
      <section className="frame card">
        <Ornament />
        <h2>Realm Menu</h2>
        <button
          className="wide"
          aria-pressed={s.music}
          onClick={() => {
            s.music = !s.music
            localStorage.music = s.music ? 'on' : 'off'
            update()
          }}
        >
          Music · {s.music ? 'On' : 'Off'}
        </button>
        <p>
          {s.online} · Room {s.code}
        </p>
        <button className="primary wide" onClick={pause}>
          <Play />
          Resume
        </button>
        <button className="wide" onClick={() => save()}>
          <Save />
          Save Realm
        </button>
        <button className="wide" onClick={() => loadGame()}>
          <FolderOpen />
          Load Saved Realm
        </button>
        <button className="wide" disabled={!s.code} onClick={copyRoom}>
          <Copy />
          Copy Link
        </button>
        <Files />
        <Party />
        {!s.guest && s.w.v.length > 1 && <Direct host />}
        <button className="wide" onClick={menu}>
          <LogOut />
          Main Menu
        </button>
      </section>
    </div>
  )
}
function RaidWarning({ seat }: { seat: number }) {
  const w = s.w,
    v = w.v[seat],
    plan = pending(v)
  if (!plan) return null
  const gate = 'gate' in plan ? plan.gate : undefined
  const f = 'id' in plan ? w.forts[plan.id] : undefined
  const own = seat === s.seat
  const time = plan.at - w.time
  return (
    <button
      className="raidWarning"
      onClick={() => {
        if (s.hero) toggleHero()
        if (!own) return center(v)
        if (gate) {
          center(gate)
          s.selection = { ...gate }
          update()
        } else if (f) viewFort(f)
      }}
    >
      <strong>
        {gate ? 'Infiltration' : f?.name} · {time > 0 ? time + 's' : 'Pending'}
      </strong>
      <span>
        {!own ? v.name + ' · ' : ''}
        {plan.reason}
      </span>
      <small>
        {gate ? 'Gate ' + gate.x + ', ' + gate.z : f ? bearing(v, f) : ''}
        {own ? (gate ? ' · Inspect to close' : ' · Visit court for a truce') : ''}
      </small>
    </button>
  )
}
function HUD() {
  const w = s.w,
    i = s.seat,
    v = w.v[i],
    gain = income(w, i),
    made = output(w, i),
    h = v.hero
  const buttons = [
    ['Build', Hammer],
    ['Land', MapPin],
    ['Militia', Swords],
    ['Frontier', Map],
    ['Diplomacy', Handshake],
    ['Events', CloudLightning],
  ] as const
  const census = stats(w, i)
  const f = Object.values(w.forts).find((t) => t.status === 'Defeated' && t.owner === i)
  return (
    <div className="hud">
      {s.metrics && <output id="performance-meter" aria-live="off" />}
      <div className="top">
        <div className="row bar">
          <button className="plain" title="Switch village · Tab" onClick={cycle}>
            <Shield fill={colors[i]} />
            {v.name}
          </button>
          <span>
            <Coins />
            {v.gold} <small>+{gain.gold}</small>
          </span>
          <span>
            <Trees />
            {v.wood}{' '}
            <small>
              {gain.wood >= made.arms * 2 ? '+' : ''}
              {gain.wood - made.arms * 2}
            </small>
          </span>
          <button
            className="plain"
            title="Town economy"
            aria-label="Town economy"
            onClick={() => {
              if (!s.hero) panel('Town')
            }}
          >
            <Users />
            {census.pop}
            <small>{census.jobs} jobs</small>
          </button>
          <button
            className={'plain ' + (v.stock.hungry ? 'bad' : '')}
            aria-label="Food and stores"
            onClick={() => {
              if (!s.hero) panel('Town')
            }}
          >
            <Wheat />
            {v.stock.food}
            <small>
              {made.food > 0 ? '+' : ''}
              {made.food} · {v.stock.morale}% morale
            </small>
          </button>
          <span>
            <Swords />
            {w.units.filter((u) => u.owner === i).length}
          </span>
        </div>
        <div className="row">
          {!s.hero && (
            <>
              <button
                className="icon"
                title="Return home"
                onClick={() => {
                  s.zoom = 30
                  s.yaw = 0.44
                  center(v)
                }}
              >
                <LocateFixed />
              </button>
              <button className="icon" title="Field Guide" onClick={() => panel('Field Guide')}>
                <BookOpen />
              </button>
            </>
          )}
          {!s.hero && w.domains && (
            <button className="icon" title="Political map" onClick={courts}>
              <Crown />
            </button>
          )}
          {canAccelerate() && (
            <button
              title="Game speed"
              onClick={() => {
                s.speed = s.speed === 1 ? 3 : s.speed === 3 ? 10 : 1
                update()
              }}
            >
              {s.speed}×
            </button>
          )}
          <Sound />
          <button className="icon" title="Realm Menu" onClick={pause}>
            <Pause />
          </button>
        </div>
      </div>
      <div className="messages">
        <div>
          Day {1 + Math.floor(w.time / 180)} · {w.news}
        </div>
        {!s.hero && w.rocks.some((t) => t.owner === i) && (
          <button onClick={() => cmd('clearDebris')}>
            Clear rubble · +{Math.ceil(w.rocks.filter((t) => t.owner === i).length / 3)} stone
          </button>
        )}
        {v.demand && (
          <button
            onClick={() => {
              if (s.hero) toggleHero()
              panel('Frontier')
            }}
          >
            Restitution · {v.demand.gold} gold · {v.demand.due - w.time}s · {s.hero ? 'V then ' : ''}Frontier
          </button>
        )}
        {w.v.map((_, seat) => (
          <RaidWarning key={seat} seat={seat} />
        ))}
        {v.offer && w.forts[v.offer]?.status === 'Active' && !s.hero && (
          <button onClick={() => panel('Frontier')}>Offer of protection</button>
        )}
        {!!v.arrivals?.length && !s.hero && (
          <button onClick={() => panel('Frontier')}>Refugees request shelter</button>
        )}
        {v.stock.hungry && <button onClick={() => panel('Town')}>Food shortage · growth halted</button>}
        {v.stock.offers.some(Boolean) && <button onClick={() => panel('Diplomacy')}>Alliance offered</button>}
        {gates(w, i).locked && <button onClick={() => panel('Town')}>Gates shut · trade suspended</button>}
        {threat(w) >= 0 && <div>♛ Crown bounty · {w.v[threat(w)].name}</div>}
        {Object.entries(w.sieges).map(([id, b]) => (
          <button key={id} onClick={() => center(decode(id))}>
            Siege · {w.v[b.by].name} · {b.progress} / 10 s
          </button>
        ))}
        {w.events
          .filter((e, i, a) => a.findIndex((t) => t.owner === e.owner && t.kind === e.kind) === i)
          .slice(0, 3)
          .map((e, k) => (
            <button key={k} className={e.source ? 'raidWarning' : ''} onClick={() => center(e)}>
              {e.kind} · {w.v[e.owner].name} · {e.end - w.time}s{e.source && <span>{e.source}</span>}
            </button>
          ))}
        {f && !s.hero && <button onClick={() => viewFort(f)}>Decide fate · {f.name}</button>}
      </div>
      {s.hero ? (
        <>
          <div className="aim">+</div>
          <div className="heroStatus">
            <small>
              {h.block ? 'Guarding' : 'Stamina'} · {h.energy ?? 100}
            </small>
            <progress value={h.energy ?? 100} max="100" />
            {h.pursuit ? (
              <>
                <small>
                  Suspicion · {h.pursuit.risk}% · Escape {Math.max(0, Math.ceil(14 - distance(h, h.pursuit)))}{' '}
                  m
                </small>
                <progress className="suspicion" value={h.pursuit.risk} max="100" />
              </>
            ) : h.carry && h.carry !== 'Water' ? (
              <small>E at your keep to deliver</small>
            ) : h.sneak ? (
              <small>E to steal at another ruler’s stores</small>
            ) : null}
          </div>
          <div className="bottom bar">
            HP {h.hp} · {h.mounted ? 'Mounted' : h.sneak ? 'Sneaking' : 'On foot'} · {h.carry || s.weapon}　 C
            Sneak　 F Weapon　 E Interact　V Lord View
          </div>
        </>
      ) : (
        <>
          {s.panel === 'Land' && <Atlas scout={viewFort} />}
          {s.panel === 'Powers' && <Powers inspect={viewFort} />}
          <Place />
          {s.panel !== 'Land' && s.panel !== 'Powers' && (s.panel || s.selection) && (
            <aside key={s.panel || JSON.stringify(s.selection)} className="frame">
              <button className="plain close" title="Close" onClick={() => panel('')}>
                <X />
              </button>
              <h2>{s.panel || 'Inspect'}</h2>
              <Contents />
            </aside>
          )}
          {s.tool && <ToolTray />}
          <div className="bottom bar">
            {buttons.map(([label, Icon]) => (
              <button key={label} aria-pressed={s.panel === label} onClick={() => panel(label)}>
                <Icon />
                {label}
              </button>
            ))}
            <button onClick={toggleHero}>
              <Eye />
              Hero <kbd>V</kbd>
            </button>
          </div>
        </>
      )}
      {s.pause && <PauseMenu />}
    </div>
  )
}
function App() {
  useSyncExternalStore(subscribe, snapshot)
  useEffect(() => {
    let shift = 0
    function key(e: KeyboardEvent) {
      if (
        s.screen !== 'game' ||
        e.repeat ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return
      if (e.code === 'F8') {
        e.preventDefault()
        s.metrics = !s.metrics
        update()
        return
      }
      if (e.key === 'Escape') {
        if (s.panel || s.selection || s.tool) panel('')
        else pause()
        return
      }
      if (s.pause) return
      if (e.key === 'Tab') {
        e.preventDefault()
        cycle()
      }
      if (!s.hero && s.w.domains && e.code === 'KeyM') courts()
      if (!s.hero && e.code === 'KeyR') rotate()
      if (!s.hero && e.code === 'KeyB') panel('Build')
      if (!s.hero && e.code === 'KeyL') panel('Land')
      if (e.code === 'KeyV') toggleHero()
      if (s.hero && e.code === 'KeyC') cmd('sneak')
      if (s.hero && e.code === 'KeyF') {
        s.weapon = s.weapon === 'Sword' ? 'Bow' : 'Sword'
        update()
      }
      if (e.code === 'ShiftLeft') shift = performance.now()
    }
    function up(e: KeyboardEvent) {
      if (
        s.screen === 'game' &&
        !s.pause &&
        s.hero &&
        e.code === 'ShiftLeft' &&
        performance.now() - shift < 240
      )
        cmd('mount')
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', up)
    window.addEventListener('pointerdown', unlock)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', up)
      window.removeEventListener('pointerdown', unlock)
    }
  }, [])
  return (
    <>
      <div className="stage">
        <Scene />
      </div>
      {s.screen === 'game' ? (
        <HUD />
      ) : (
        <main className={s.screen === 'menu' ? '' : 'sub'}>
          <div className="utilities row">
            <button onClick={() => go('guide')}>
              <BookOpen />
              Field Guide
            </button>
            <button className="icon" title="Network settings" onClick={() => go('relay')}>
              <Settings />
            </button>
            <Sound />
          </div>
          {s.screen === 'menu' ? (
            <Title />
          ) : s.screen === 'campaigns' ? (
            <Card title="Saved campaigns">
              <Campaigns />
            </Card>
          ) : s.screen === 'new' ? (
            <Setup />
          ) : s.screen === 'lobby' ? (
            <Lobby />
          ) : s.screen === 'join' ? (
            <Join />
          ) : s.screen === 'relay' ? (
            <Relay />
          ) : (
            <Card title="Field Guide">
              <Guide />
            </Card>
          )}
          <footer>
            <Compass />
            1–4 players <b>◆</b> Endless realms
          </footer>
        </main>
      )}
      {s.toast && <div className="toast bar">{s.toast}</div>}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
