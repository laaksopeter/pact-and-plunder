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
import { Builder, Town, Atlas, ToolTray, rotate, landMap, selectTool } from './Planning'
import { stats, lot, decode, served, connected, zones } from './world'
import './planning.css'
import {
  s,
  subscribe,
  snapshot,
  update,
  toast,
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
        <button onClick={loadGame} disabled={!s.saved}>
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
function Setup() {
  const [count, set] = useState(1),
    [labels, change] = useState([...names]),
    [seed, setSeed] = useState('Riverfall')
  return (
    <Card title="New Realm">
      <label>Controlled villages</label>
      <div className="row equal">
        {[1, 2, 3, 4].map((i) => (
          <button aria-pressed={i === count} key={i} onClick={() => set(i)}>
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
        <button
          title="Random seed"
          className="icon"
          onClick={() => setSeed(Math.random().toString(36).slice(2, 10))}
        >
          <Dices />
        </button>
      </div>
      <button
        className="wide primary"
        onClick={() =>
          host(
            realm(
              seed.trim() || 'Riverfall',
              labels.slice(0, count).map((l, i) => l.trim() || names[i]),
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
          <h2 className="code">{s.code}</h2>
        </div>
        <button onClick={copyRoom}>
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
          disabled={!!s.claims[i] && s.seat !== i}
          onClick={() => choose(i)}
        >
          <Shield fill={colors[i]} />
          {v.name}
          <small>{s.seat === i ? 'You' : s.claims[i] ? 'Occupied' : 'Open'}</small>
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
        <button className="primary wide" onClick={start}>
          <Play />
          Start Realm
        </button>
      )}
    </Card>
  )
}
function Join() {
  const [code, set] = useState(location.hash.slice(1, 5).toUpperCase())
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
    </Card>
  )
}
function Relay() {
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
            value={s[v]}
            onChange={(e) => {
              s[v] = e.target.value
              update()
            }}
          />
        </div>
      ))}
      <button
        className="wide primary"
        onClick={() => {
          if (s.turn && !/^turns?:/i.test(s.turn)) return toast('Use a turn: or turns: URL')
          Object.assign(sessionStorage, { turn: s.turn, turnuser: s.username, turnpass: s.credential })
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
        WASD pans, Q / E or right drag orbits, and the wheel zooms. Click a plot to inspect it. Tab switches
        open seats. Use the compass to return home.
      </p>
      <h3>Land and construction</h3>
      <p>
        Press L to survey land. A plus marks a neighboring plot for sale. B opens Build. Drag roads and walls
        in straight lines or paint rectangular housing, trade and craft zones. R turns a wall. Select an
        existing wall to rotate it. Remove clears a site.
      </p>
      <h3>Growing a town</h3>
      <p>
        Every two to five seconds a zoned site near a road connected to your keep, outpost or annexed fort
        develops. Click the population counter to change taxes and check demand. Citizens travel between
        streets. Traders bring gold and builders repair nearby damage using timber.
      </p>
      <p>
        Roads and a well within 11 units unlock stone homes, workshops and markets. A market within 15 and
        watchtower within 16 unlock the grand guild tier. Income arrives every six seconds.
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
        hostile keep. Return chests to your keep.
      </p>
    </div>
  )
}
function Fate({ f }: { f: Fort }) {
  return (
    <>
      <h3>{f.name}</h3>
      <p>
        {f.status} · {f.hp} / {f.max} strength
      </p>
      <progress max={f.max} value={f.hp} />
      {f.status === 'Active' && (
        <p>
          {s.w.units.filter((u) => u.post === f.id).length || (!f.mustered ? Math.ceil(f.max / 67) : 0)}{' '}
          defenders · {s.w.units.filter((u) => u.owner === s.seat && distance(u, f) < 22).length} friendly
          nearby
        </p>
      )}
      {['Annexed', 'Ruins'].includes(f.status) && s.w.land[lot(f)] === s.seat && (
        <button
          className="primary wide"
          onClick={() => {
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
        <button onClick={() => cmd('march', { x: f.x, z: f.z })}>
          <Swords />
          March here
        </button>
      )}
      {f.status === 'Defeated' && f.owner === s.seat && (
        <>
          <p>
            Victory! Both choices grant this plot. Annex for regular income or raze for loot and a clear site.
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
  center(f)
  s.selection = { x: f.x, z: f.z }
  update()
}
function Inspector({ p }: { p: Point }) {
  const w = s.w,
    i = s.seat,
    b = w.buildings.find((b) => distance(p, b) < 0.1),
    f = Object.values(w.forts).find((f) => distance(f, p) < 5)
  if (f && (!b || f.status !== 'Ruins')) return <Fate f={f} />
  if (!b)
    return (
      <>
        <h3>
          {w.land[lot(p)] === i ? 'Your land' : w.land[lot(p)] === undefined ? 'Unclaimed' : 'Occupied'}
        </h3>
        <p>
          Grid {p.x}, {p.z}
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
      {!b.planned && ['House', 'Market', 'Workshop'].includes(b.kind) && (
        <>
          <h3>
            Tier {b.tier} · {['Timber', 'Stone', 'Grand Guild'][b.tier - 1]}
          </h3>
          {requirements(w, b).map((met, i) => (
            <p key={i}>
              {met ? '✓' : '○'} {['Road access', 'Well', 'Market', 'Watchtower'][i]}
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
      {b.owner === i && b.kind === 'Wall' && (
        <button className="wide" onClick={rotate}>
          <RotateCw />
          Rotate wall · {b.turn ? 'N–S' : 'E–W'}
        </button>
      )}
      {b.owner === i && b.kind !== 'Keep' && !b.public && (
        <button
          className="wide"
          onClick={() => {
            cmd('build', { ...p, value: 'Remove' })
            panel('')
          }}
        >
          <Pickaxe />
          Remove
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
            Patrol defends your village. March orders the company to a destination. Wounded soldiers withdraw
            for treatment.
          </p>
          <button className="wide" disabled={v.gold < 40} onClick={() => cmd('recruit')}>
            <Plus />
            Recruit · 40 gold
          </button>
          <button className="wide" disabled={v.gold < 60} onClick={() => cmd('recruit', { value: 'Archer' })}>
            <Plus />
            Archer · 60 gold
          </button>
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
          <p>Scout a stronghold to send your militia. Both victory choices unlock the surrounding plot.</p>
          {Object.values(w.forts)
            .sort((a, b) => distance(v, a) - distance(v, b))
            .map((f) => (
              <button className="slot" key={f.id} onClick={() => viewFort(f)}>
                {f.name}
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
          {w.v.length === 1 && <p>No other villages in this realm.</p>}
          {w.v.map((a, j) =>
            i === j ? null : (
              <div key={j}>
                <label>
                  {a.name}
                  {threat(w) === j ? ' · Crown bounty' : ''}
                </label>
                <select
                  aria-label={a.name}
                  value={v.relations[j]}
                  onChange={(e) => cmd('relation', { j, value: e.target.value })}
                >
                  {['Allied', 'Neutral', 'Hostile'].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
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
          <p>Events occur naturally. You can also start one in your village.</p>
          {['Wildfire', 'Flood', 'Earthquake', 'Raid'].map((k) => (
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
        <button className="wide" onClick={loadGame}>
          <FolderOpen />
          Load Saved Realm
        </button>
        <button className="wide" onClick={copyRoom}>
          <Copy />
          Copy Link
        </button>
        <Files />
        <button className="wide" onClick={menu}>
          <LogOut />
          Main Menu
        </button>
      </section>
    </div>
  )
}
function HUD() {
  const w = s.w,
    i = s.seat,
    v = w.v[i],
    gain = income(w, i),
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
            {v.wood} <small>+{gain.wood}</small>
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
          <span>
            <Swords />
            {w.units.filter((u) => u.owner === i).length}
          </span>
        </div>
        <div className="row">
          {!s.hero && (
            <>
              <button className="icon" title="Return home" onClick={() => center(v)}>
                <LocateFixed />
              </button>
              <button className="icon" title="Field Guide" onClick={() => panel('Field Guide')}>
                <BookOpen />
              </button>
            </>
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
            <button key={k} onClick={() => center(e)}>
              {e.kind} · {w.v[e.owner].name} · {e.end - w.time}s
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
          </div>
          <div className="bottom bar">
            HP {h.hp} · {h.mounted ? 'Mounted' : 'On foot'} · {h.carry || s.weapon}　 F Weapon　 E Interact　
            V Lord View
          </div>
        </>
      ) : (
        <>
          {s.panel === 'Land' && <Atlas scout={viewFort} />}
          {s.panel !== 'Land' && (s.panel || s.selection) && (
            <aside className="frame">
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
      if (s.screen !== 'game' || e.repeat || e.target instanceof HTMLInputElement) return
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
      if (!s.hero && e.code === 'KeyR') rotate()
      if (!s.hero && e.code === 'KeyB') panel('Build')
      if (!s.hero && e.code === 'KeyL') panel('Land')
      if (e.code === 'KeyV') toggleHero()
      if (s.hero && e.code === 'KeyF') {
        s.weapon = s.weapon === 'Sword' ? 'Bow' : 'Sword'
        update()
      }
      if (e.code === 'ShiftLeft') shift = performance.now()
    }
    function up(e: KeyboardEvent) {
      if (s.hero && e.code === 'ShiftLeft' && performance.now() - shift < 240) cmd('mount')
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
