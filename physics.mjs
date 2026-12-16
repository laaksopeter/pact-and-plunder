import { chromium } from 'playwright'
import { realm, act } from './src/world.ts'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ viewport: { width: 920, height: 660 } })
  p.on('pageerror', (e) => console.error(e.message))
  await p.goto(process.env.GAME_URL || 'http://127.0.0.1:4173/pact-and-plunder/')
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const load = async (buffer) => {
    await p
      .locator('input[type=file]')
      .setInputFiles({ name: 'realm.json', mimeType: 'application/json', buffer })
    await click('Start Realm')
    await p.locator('.hud').waitFor()
  }
  if (process.env.LEGACY_SAVE) {
    await load(await fs.readFile(process.env.LEGACY_SAVE))
    await p.getByText('Oldtown').waitFor()
    await p.keyboard.press('Tab')
    await p.getByText('Redport').waitFor()
    await p.waitForTimeout(1200)
    await p.screenshot({ path: 'recordings/legacy.jpg' })
    await click('Realm Menu')
    await click('Main Menu')
    console.log('PASS: previous release world loaded, including multiple seats')
  }
  const world = realm('Riverfall', ['Eastbank'])
  act(world, 0, { type: 'build', value: 'Remove', x: -66, z: 6 })
  act(world, 0, { type: 'build', value: 'Wall', x: -72, z: 6, endX: -60, endZ: 6 })
  const json = JSON.stringify({
    world,
    version: 1,
    sha256: createHash('sha256').update(JSON.stringify(world)).digest('hex'),
  })
  await load(Buffer.from(json))
  await p.keyboard.press('v')
  await p.waitForTimeout(3000)
  await p.keyboard.down('w')
  await p.waitForTimeout(2350)
  await p.keyboard.up('w')
  await p.keyboard.press('v')
  await click('Realm Menu')
  const pending = p.waitForEvent('download')
  await click('Export Save')
  const { world: stored } = JSON.parse(await fs.readFile(await (await pending).path(), 'utf8'))
  const hero = stored.v[0].hero
  console.log('Hero from z=8 to', hero.z, 'with barrier at z=6')
  assert(hero.z > 6.3 && hero.z < 7.95)
  console.log('PASS: movement and wall collision')
} finally {
  await browser.close()
}
