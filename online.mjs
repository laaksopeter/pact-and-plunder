import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const url = process.env.GAME_URL || 'http://127.0.0.1:4173/pact-and-plunder/'
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const pages = await Promise.all(
    [1, 2].map(async (i) => {
      const page = await b.newPage({ viewport: { width: 850, height: 640 } })
      page.on('console', (m) => {
        if (m.type() === 'error') console.log('console', i, m.text())
      })
      page.on('pageerror', (e) => console.error('pageerror', i, e))
      page.on('websocket', (ws) => {
        console.log('PeerJS socket', i)
        ws.on('framereceived', (f) => console.log('signal', i, JSON.parse(f.payload).type))
      })
      await page.goto(url)
      return page
    }),
  )
  const [a, g] = pages
  const click = (page, name) => page.getByRole('button', { name, exact: true }).evaluate((e) => e.click())
  await click(a, 'New Realm')
  await click(a, '3')
  await click(a, 'Create Realm')
  const code = await a.locator('.code').textContent()
  await a.getByText(/Online · Seed/).waitFor({ timeout: 25000 })
  await click(g, 'Join Room')
  await g.locator('input.code').fill(code)
  await click(g, 'Join Room')
  await g
    .locator('.slot')
    .nth(1)
    .evaluate((e) => e.click(), {}, { timeout: 25000 })
  await a.getByText('Occupied').waitFor({ timeout: 15000 })
  console.log('Guest claimed second seat')
  await click(a, 'Start Realm')
  await g.locator('.hud').waitFor()
  assert.match(await g.locator('.top').innerText(), /Ironvale/i)
  await click(g, 'Land')
  await click(g, 'Buyable plot 33, 0')
  assert(await g.getByRole('button', { name: /^Buy plot/ }).isDisabled())
  await click(g, 'Close land map')
  await click(g, 'Town economy')
  await click(g, '8%')
  await a
    .getByText(/tax set to 8%/)
    .first()
    .waitFor()
  await click(g, 'Town economy')
  console.log('PASS growth threshold and synchronized tax rate')
  await click(g, 'Events')
  await click(g, 'Wildfire')
  await a.getByText(/Wildfire at Ironvale/).waitFor({ timeout: 20000 })
  await a.keyboard.press('Tab')
  assert.match(await a.locator('.top').innerText(), /Greenford/i)
  console.log('PASS: synchronized world, event and seat exclusivity')
} finally {
  await b.close()
}
