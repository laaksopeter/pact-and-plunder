import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const url = process.env.GAME_URL || 'https://laaksopeter.github.io/pact-and-plunder/'
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  const players = []
  const click = (p, name) => p.getByRole('button', { name, exact: true }).evaluate((e) => e.click())
  const join = async (code = '') => {
    const p = await b.newPage({ viewport: { width: 800, height: 570 }, deviceScaleFactor: 0.68 })
    p.setDefaultTimeout(65000)
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e)
    })
    p.on('response', (r) => {
      if (r.status() >= 400) console.log('HTTP', r.status(), new URL(r.url()).pathname)
    })
    await p.goto(url + (code ? '#' + code : ''))
    assert.equal(await p.title(), 'Pact & Plunder')
    if (!code) {
      await click(p, 'New Realm')
      await click(p, '4')
      await click(p, 'Create Realm')
      await p.getByText(/Online · Seed/).waitFor()
    } else {
      await click(p, 'Join Room')
      await p
        .locator('.slot')
        .nth(players.length)
        .evaluate((e) => e.click())
      await p.getByText('You', { exact: true }).waitFor()
    }
    players.push(p)
    console.log('Connected', players.length)
    return p
  }
  const host = await join(),
    code = await host.locator('.code').textContent()
  for (let i = 0; i < 3; i++) await join(code)
  assert.equal(await host.getByText('Occupied').count(), 3)
  await click(host, 'Start Realm')
  await Promise.all(
    players.map(async (p, i) => {
      await p.locator('.hud').waitFor({ timeout: 45000 })
      assert.match(
        await p.locator('.top').innerText(),
        new RegExp(['Harborkeep', 'Ironvale', 'Greenford', 'Ashwick'][i], 'i'),
      )
    }),
  )
  await click(players[3], 'Land')
  await click(players[3], 'Buyable plot 33, 132')
  await click(players[3], 'Buy plot · 125 gold')
  await players[3].getByText('Develop plot').waitFor()
  await click(players[3], 'Close land map')
  await click(host, 'Land')
  await host.getByRole('button', { name: 'Ashwick plot 33, 132' }).waitFor()
  await host.screenshot({ path: 'live-land.jpg' })
  await click(host, 'Close land map')
  console.log('PASS Ashwick purchased a new parcel in the live four-seat room')
  await click(players[3], 'Events')
  await click(players[3], 'Flood')
  await Promise.all(players.map((p) => p.getByText(/Flood at Ashwick/).waitFor()))
  await host.screenshot({ path: 'live.jpg' })
  assert.deepEqual(errors, [])
  console.log('PASS four simultaneous browser clients and remote event sync on public deployment')
} finally {
  await b.close()
}
