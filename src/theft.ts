import { act, distance, notify, type Fort, type Point, type World } from './world.ts'
import { protection, treaty, war, type Good } from './economy.ts'
import { renown } from './frontier.ts'

type Victim = { name: string; court?: string; player?: number }
export type Pursuit = Victim & Point & { risk: number; relation: string; amount: number }
export type Demand = Victim & { gold: number; due: number; reprisal: boolean }

export function take(w: World, i: number, target: Fort | number, amount?: number) {
  const h = w.v[i].hero
  if (!h.carry) return
  const other = typeof target === 'number' ? w.v[target] : undefined
  const relation = typeof target === 'number' ? w.v[i].relations[target] : target.court.ties[i]
  const who =
    typeof target === 'number'
      ? { player: target, name: other!.name }
      : { court: target.id, name: target.name }
  h.pursuit = {
    ...who,
    x: h.x,
    z: h.z,
    relation: relation || 'Neutral',
    amount: amount ?? Number(h.carry.split(' ')[1]),
    risk: h.sneak ? 8 : 35,
  }
  notify(w, 'Carrying ' + h.carry + ' · escape 14 m, then return to your keep', 'gold')
}

function caught(w: World, i: number, p: Pursuit) {
  const v = w.v[i],
    h = v.hero
  const f = p.court ? w.forts[p.court] : undefined
  const other = p.player === undefined ? undefined : w.v[p.player]
  const good = h.carry.split(' ')[0] as Good | 'Gold'
  if (f) {
    if (good === 'Gold') f.court.wealth += p.amount
    else f.court.grain = (f.court.grain ?? 0) + p.amount
  } else if (other) {
    if (good === 'Gold') other.gold += p.amount
    else if (good === 'timber') other.wood += p.amount
    else other.stock[good] += p.amount
  }
  delete h.pursuit
  h.carry = ''
  h.sneak = false
  const ally = p.relation === 'Allied',
    enemy = p.relation === 'Hostile'
  const nature = f?.court.nature
  const severity = nature === 'Warlike' ? 95 : nature === 'Guarded' ? 50 : nature === 'Hospitable' ? 0 : 25
  const fine = Math.max(
    30,
    (enemy ? 135 : ally ? 60 : 85) + severity + Math.ceil(p.amount / 2) - Math.trunc((v.reputation ?? 0) / 2),
  )
  if (f) {
    const c = f.court
    if (c.ties[i] === 'Allied') c.ties[i] = 'Neutral'
    c.routes[i] = ''
    c.trust[i] = Math.max(-100, (c.trust[i] ?? 0) - (ally ? 55 : 30))
    if (v.patron === f.id) delete v.patron
    if (v.offer === f.id) delete v.offer
  } else if (other && p.player !== undefined) {
    if (v.relations[p.player] === 'Allied') treaty(w, i, p.player, 'Neutral')
    other.stock.favor[i] = v.stock.favor[p.player] = -30
    other.stock.offers[i] = v.stock.offers[p.player] = false
  }
  renown(v, ally ? -18 : enemy ? -5 : -10)
  v.demand = {
    name: p.name,
    court: p.court,
    player: p.player,
    gold: fine,
    due: w.time + 120,
    reprisal: !!f && (enemy || nature === 'Warlike'),
  }
  notify(w, v.name + ' caught at ' + p.name + ' · loot seized · ' + fine + ' gold due in Frontier', 'clash')
}

export function answerDemand(w: World, i: number, pay: boolean) {
  const v = w.v[i],
    d = v.demand
  if (!d) return
  const f = d.court ? w.forts[d.court] : undefined
  if (d.court && f?.status !== 'Active') {
    delete v.demand
    return
  }
  const other = d.player === undefined ? undefined : w.v[d.player]
  if (pay) {
    if (v.gold < d.gold) return notify(w, 'Insufficient gold for restitution')
    v.gold -= d.gold
    if (f) {
      f.court.wealth += d.gold
      f.court.trust[i] += 10
    }
    if (other && d.player !== undefined) {
      other.gold += d.gold
      other.stock.favor[i] = v.stock.favor[d.player] = -20
    }
    notify(w, v.name + ' paid ' + d.gold + ' gold to ' + d.name, 'gold')
  } else {
    renown(v, -6)
    if (f) {
      f.court.trust[i] -= 20
      if (d.reprisal) {
        war(w, i, f, true)
        v.reprisal = { id: f.id, at: w.time + 30 }
      }
    }
    notify(w, v.name + ' refused restitution to ' + d.name + (d.reprisal ? ' · retaliation in 30s' : ''))
  }
  delete v.demand
}

export function theftTick(w: World, i: number) {
  const v = w.v[i],
    h = v.hero,
    p = h.pursuit
  if (p) {
    if (!h.carry || (p.court && w.forts[p.court]?.status !== 'Active')) delete h.pursuit
    else if (distance(h, p) >= 14) {
      delete h.pursuit
      notify(w, 'Escaped ' + p.name + ' · E at your keep to deliver ' + h.carry, 'gold')
    } else {
      const near = w.units.some(
        (u) => u.hp > 0 && (p.court ? u.post === p.court : u.owner === p.player) && distance(h, u) < 6,
      )
      const seen =
        p.player !== undefined &&
        w.buildings.some(
          (b) =>
            b.owner === p.player &&
            b.hp &&
            !b.planned &&
            b.kind === 'Watchtower' &&
            distance(b, h) <= protection.Watchtower,
        )
      p.risk += (h.sneak ? 9 : 28) + (near ? 6 : 0) + (seen ? 5 : 0) + (p.relation === 'Hostile' ? 3 : 0)
      if (p.risk >= 100 || h.hp <= 0) caught(w, i, p)
    }
  }
  if (
    v.demand &&
    (w.time >= v.demand.due || (v.demand.court && w.forts[v.demand.court]?.status !== 'Active'))
  )
    answerDemand(w, i, false)
  const r = v.reprisal
  if (!r) return
  const f = w.forts[r.id]
  if (f?.status !== 'Active' || f.court.ties[i] !== 'Hostile') {
    delete v.reprisal
    return
  }
  if (w.time >= r.at && !w.events.some((e) => e.kind === 'Raid' && e.owner === i)) {
    delete v.reprisal
    act(w, i, { type: 'event', value: 'Raid' })
    notify(w, f.name + ' retaliates for theft · ' + v.stock.alarm, 'clash')
  }
}
