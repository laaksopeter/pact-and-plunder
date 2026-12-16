import { createHash } from 'node:crypto'
import { act } from './src/world.ts'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import * as T from 'three'
const url = process.env.GAME_URL || 'http://127.0.0.1:4173/pact-and-plunder/'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
await fs.mkdir('recordings', { recursive: true })
const errors = []
async function run(count) {
  const size = { width: 1100, height: 720 }
  const ctx = await browser.newContext({ viewport: size, recordVideo: { dir: 'recordings', size } })
  const p = await ctx.newPage()
  p.setDefaultTimeout(30000)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e)
  })
  const shot = async (name) => {
    await p.waitForTimeout(700)
    await p.screenshot({ path: 'recordings/' + name + '.jpg', quality: 90 })
    console.log(new Date().toISOString(), name)
  }
  const click = async (name) =>
    p
      .getByRole('button', { name, exact: typeof name === 'string' })
      .first()
      .click()
  const text = async (pat) => p.getByText(pat).first().waitFor()
  const key = (k) => p.keyboard.press(k)
  try {
    await p.goto(url)
    await text('New Realm')
    if (count === 1) await shot('title')
    await click('New Realm')
    await click(String(count))
    await p.getByLabel('Village 1').fill('Northreach')
    if (count === 4) await shot('setup')
    await click('Create Realm')
    assert.equal(await p.locator('.slot').count(), count)
    const code = await p.locator('.code').textContent()
    await click('Start Realm')
    await text('Northreach')
    await shot('village-' + count)
    if (count !== 1) {
      for (let i = 1; i < count; i++) {
        await key('Tab')
        await text(['', 'Ironvale', 'Greenford', 'Ashwick'][i])
      }
      await shot('seat-' + count)
      return
    }
    await key('m')
    await text('Crowns of the realm')
    await p.getByLabel('Known crowns').selectOption({ label: 'Solenne Empire' })
    await shot('crowns')
    await click('View capital')
    await click('Return home')
    await click('Land')
    await click('Buyable plot -99, 0')
    assert(await p.getByRole('button', { name: /^Buy plot/ }).isDisabled())
    await key('Escape')
    // Use the game's save format to reach the expansion threshold without
    // leaving the real-time browser running through a full generation.
    await click('Realm Menu')
    const opening = p.waitForEvent('download')
    await click('Export Save')
    const expanded = JSON.parse(await fs.readFile(await (await opening).path(), 'utf8'))
    Object.assign(expanded.world.v[0], { residents: 40, gold: 3500, wood: 800 })
    expanded.sha256 = createHash('sha256').update(JSON.stringify(expanded.world)).digest('hex')
    await p.locator('input[type=file]').setInputFiles({
      name: 'expansion.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(expanded)),
    })
    await click('Start Realm')
    await click('Frontier')
    await click(/^Send scout/)
    await key('Escape')
    const cam = new T.PerspectiveCamera(53, 1100 / 720, 0.035, 220)
    cam.position.set(22.5 * Math.sin(0.44), 20.7, 22.5 * Math.cos(0.44))
    cam.lookAt(0, 0, 0)
    cam.updateMatrixWorld()
    async function build(kind, x, z) {
      await click('Build')
      await click(new RegExp('^' + kind))
      const a = new T.Vector3(x, 0, z).project(cam)
      await p.mouse.click((a.x + 1) * 550, (1 - a.y) * 360)
      await key('Escape')
      await p.waitForTimeout(1700)
    }
    const point = (x, z) => {
      const a = new T.Vector3(x, 0, z).project(cam)
      return [(a.x + 1) * 550, (1 - a.y) * 360]
    }
    async function stroke(x, z, endX, endZ) {
      await p.mouse.move(...point(x, z))
      await p.mouse.down()
      await p.mouse.move(...point(endX, endZ), { steps: 4 })
      await p.mouse.up()
    }
    await click('Land')
    await click('Buyable plot -99, 0')
    await shot('land')
    await click(/^Buy plot/)
    await text('Develop plot')
    await click('Develop plot')
    await shot('builder')
    await click(/^Outpost/)
    await p.mouse.click(...point(-9, 0))
    await key('Escape')
    await key('b')
    await click(/^Road/)
    await stroke(-6, 0, 6, 0)
    await text(/Road built/)
    await key('Escape')
    await key('b')
    await click(/^House/)
    await stroke(-6, 3, 6, 3)
    await shot('zoning')
    await key('Escape')
    await key('b')
    await click(/^Wall/)
    await key('r')
    await p.mouse.click(...point(9, 0))
    await key('Escape')
    await p.mouse.click(...point(9, 0))
    await text(/Rotate wall · N/)
    await key('r')
    await text(/Rotate wall · E/)
    await shot('wall')
    await key('Escape')
    await key('b')
    await click(/^Wall/)
    await stroke(-9, -6, 6, -6)
    await key('Escape')
    await click('Town economy')
    await click('8%')
    await shot('economy')
    await click('10%')
    await key('Escape')
    await shot('district')
    await click('Return home')
    await build('Well', -3, 3)
    await build('Watchtower', -3, -3)
    await click('Build')
    await click(/^House.*Tier/i)
    await shot('upgrades')
    await text(/Tier 3 · Grand Guild/i)
    await key('Escape')
    await key('v')
    await text(/HP 100/)
    await p.waitForTimeout(2000)
    await shot('hero')
    await p.mouse.down({ button: 'right' })
    await text(/Guarding/)
    await p.mouse.up({ button: 'right' })
    await p.keyboard.down('KeyW')
    await p.waitForTimeout(900)
    await p.keyboard.up('KeyW')
    await key('f')
    await text(/Bow/)
    await p.mouse.click(550, 360)
    await key('ShiftLeft')
    await text(/Mounted/)
    await key('v')
    await click('Militia')
    for (let i = 0; i < 3; i++) await click(/^Recruit/)
    await click(/^Archer ·/)
    await key('Escape')
    // Retain the town built in the UI. Stage a late-game army for the two consecutive sieges.
    await click('Realm Menu')
    const stagedDownload = p.waitForEvent('download')
    await click('Export Save')
    const staged = JSON.parse(await fs.readFile(await (await stagedDownload).path(), 'utf8'))
    const army = staged.world
    army.v[0].residents = 130
    const targets = ['c-165,0', 'c-165,99'].map((id) => army.forts[id])
    for (const target of targets) target.court.ties[0] = 'Neutral'
    army.v[0].gold += 6000
    army.v[0].wood += 100
    army.v[0].stock.stone += 18
    act(army, 0, { type: 'build', value: 'Barracks', x: -78, z: 12 })
    for (let n = 0; n < 2; n++) act(army, 0, { type: 'barracks', x: -78, z: 12 })
    for (let n = 0; n < 19; n++) act(army, 0, { type: 'recruit', value: n % 3 ? 'Pikeman' : 'Cannon' })
    assert(army.units.some((u) => u.role === 'Cannon'))
    staged.sha256 = createHash('sha256').update(JSON.stringify(army)).digest('hex')
    await p.locator('input[type=file]').setInputFiles({
      name: 'siege.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(staged)),
    })
    await click('Start Realm')
    for (const [idx, fate] of ['Annex', 'Raze'].entries()) {
      await click('Frontier')
      await p.locator('aside .slot').filter({ hasText: targets[idx].name }).first().click()
      await click('March here')
      await p.waitForTimeout(idx ? 37000 : 18000)
      await shot('siege-' + idx)
      await p.getByRole('button', { name: /^Annex/ }).waitFor({ timeout: 50000 })
      await shot('victory-' + idx)
      await click(new RegExp('^' + fate))
      await text(idx ? /Ruins ·/ : /Annexed ·/)
      await shot(fate.toLowerCase())
      if (!idx) await key('Escape')
    }
    await click('Develop plot')
    await click(/^Well/)
    await p.mouse.click(...point(6, 0))
    await key('Escape')
    await shot('settled-ruins')
    await click('Events')
    await click('Raid')
    await text(/Raid at/)
    await shot('raid')
    await click('Realm Menu')
    await click('Save Realm')
    await text(/saved on this device/)
    const pending = p.waitForEvent('download')
    await click('Export Save')
    const file = await pending
    const data = JSON.parse(await fs.readFile(await file.path(), 'utf8'))
    console.log(
      'Saved district',
      data.world.buildings.filter((b) => Math.abs(b.x + 99) < 16).map((b) => [b.kind, b.x, b.z, b.planned]),
    )
    assert.equal(data.world.land['-99,0'], 0)
    assert(data.world.buildings.filter((b) => b.kind === 'Wall').length >= 7)
    assert(data.world.buildings.filter((b) => b.kind === 'House' && !b.planned).length >= 7)
    assert(data.world.citizens.length > 5)
    assert(
      data.world.buildings.some((b) => b.kind === 'Well' && Math.abs(b.z) > 90),
      'can develop the razed plot',
    )
    assert(data.sha256.length === 64)
    assert(data.world.events.some((e) => e.kind === 'Raid'))
    assert(Object.values(data.world.forts).some((f) => f.status === 'Annexed'))
    assert(Object.values(data.world.forts).some((f) => f.status === 'Ruins'))
    assert(data.world.buildings.some((b) => b.tier === 3 && b.kind === 'House'))
    await p.reload()
    await click('Load Saved Realm')
    await text(/Northreach/)
    assert.notEqual(await p.locator('.code').textContent(), code)
    await click('Start Realm')
    await text(/Raid/)
    await shot('restored')
    await click('Realm Menu')
    const upload = (buffer) =>
      p
        .locator('input[type=file]')
        .setInputFiles({ name: 'realm.json', mimeType: 'application/json', buffer })
    await upload(Buffer.from(JSON.stringify({ ...data, sha256: 'bad' })))
    await text(/SHA-256 mismatch/)
    await upload(Buffer.from(JSON.stringify(data)))
    await text('Realm Lobby')
    console.log('PASS: JSON tamper rejection and verified restore')
  } catch (e) {
    await shot('failed').catch(() => {})
    throw e
  } finally {
    const video = p.video()
    await ctx.close()
    await video.saveAs('recordings/realm-' + count + '.webm')
    await video.delete()
  }
}
try {
  for (const count of (process.env.COUNTS || '1,3,4').split(',').map(Number)) await run(count)
  assert.deepEqual(errors, [])
  console.log('PASS: browser scenarios')
} finally {
  await browser.close()
}
