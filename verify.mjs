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
    await key('f')
    await text(/Bow/)
    await key('ShiftLeft')
    await text(/Mounted/)
    await key('v')
    await click('Militia')
    for (let i = 0; i < 4; i++) await click(/Recruit/)
    await key('Escape')
    for (const [idx, fate] of ['Annex', 'Raze'].entries()) {
      await click('Frontier')
      await p.locator('aside .slot').nth(idx).click()
      await click('March here')
      await p.getByRole('button', { name: /^Annex/ }).waitFor({ timeout: 50000 })
      await shot('victory-' + idx)
      await click(new RegExp('^' + fate))
      await text(idx ? /Ruins ·/ : /Annexed ·/)
      await shot(fate.toLowerCase())
      await key('Escape')
    }
    await click('Events')
    await click('Wildfire')
    await text(/Wildfire at/)
    await shot('wildfire')
    await click('Realm Menu')
    await click('Save Realm')
    await text(/saved on this device/)
    const pending = p.waitForEvent('download')
    await click('Export Save')
    const file = await pending
    const data = JSON.parse(await fs.readFile(await file.path(), 'utf8'))
    assert(data.sha256.length === 64)
    assert(data.world.events.some((e) => e.kind === 'Wildfire'))
    assert(Object.values(data.world.forts).some((f) => f.status === 'Annexed'))
    assert(Object.values(data.world.forts).some((f) => f.status === 'Ruins'))
    assert(data.world.buildings.some((b) => b.tier === 3 && b.kind === 'House'))
    await p.reload()
    await click('Load Saved Realm')
    await text(/Northreach/)
    assert.notEqual(await p.locator('.code').textContent(), code)
    await click('Start Realm')
    await text(/Wildfire/)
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
