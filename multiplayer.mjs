import { chromium } from 'playwright'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const url = process.env.GAME_URL || 'https://laaksopeter.github.io/pact-and-plunder/'
const file = JSON.parse(await fs.readFile('campaign-save.json', 'utf8'))
const b = await chromium.launch({
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
})
const errors = []
try {
  const players = []
  const click = (p, name) => p.getByRole('button', { name, exact: true }).evaluate((e) => e.click())
  const join = async (code = '') => {
    const p = await b.newPage({ viewport: { width: 1050, height: 730 }, deviceScaleFactor: 0.68 })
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
      await p.locator('input[type=file]').setInputFiles('campaign-save.json')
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
  const start = Date.now()
  await Promise.all(
    players.map((p) =>
      p.evaluate(() => {
        window.framesSeen = 0
        window.started = performance.now()
        function loop() {
          window.framesSeen++
          requestAnimationFrame(loop)
        }
        requestAnimationFrame(loop)
      }),
    ),
  )
  const shot = async (p, name) => p.screenshot({ path: 'recordings/' + name + '.jpg', quality: 92 })
  const [a, beta, c, d] = players
  console.log('Mature room ready', new Date().toISOString())
  await click(c, 'Build')
  await click(c, 'Trades')
  await c.locator('[data-kind=Woodlot]').waitFor()
  await shot(c, 'trades')
  await click(c, 'Defence')
  await c.locator('[data-kind=Gate]').waitFor()
  await shot(c, 'defence')
  await click(c, 'Build')
  await click(a, 'Town economy')
  await a.locator('.stocks').waitFor()
  await shot(a, 'stores')
  await click(a, 'Town economy')
  await click(d, 'Town economy')
  const toggle = (p, verb) =>
    p
      .locator('aside button.slot')
      .filter({ hasText: verb + ' gate' })
      .first()
      .evaluate((t) => t.click())
  await toggle(d, 'Close')
  await d
    .getByText(/Gates shut/)
    .waitFor({ timeout: 20000 })
    .catch(async (e) => {
      console.log(await d.locator('.hud').innerText())
      throw e
    })
  await shot(d, 'gate-closed')
  await toggle(d, 'Open')
  await d.getByText(/Gates shut/).waitFor({ state: 'hidden' })
  await click(d, 'Town economy')
  console.log('PASS guest gate close/reopen')
  await click(a, 'Diplomacy')
  await a
    .getByRole('button', { name: 'Offer alliance', exact: true })
    .first()
    .evaluate((t) => t.click())
  await c.getByText('Alliance offered').waitFor()
  await click(c, 'Diplomacy')
  await click(c, 'Accept alliance')
  await a.getByLabel('Export to Greenford').waitFor()
  await a.getByLabel('Export to Greenford').selectOption('timber')
  await c.getByLabel('Export to Harborkeep').selectOption('food')
  await shot(c, 'co-op')
  await click(c, 'Diplomacy')
  await click(a, 'Diplomacy')
  console.log('PASS new reciprocal alliance and trade orders over PeerJS')
  await click(beta, 'Frontier')
  await click(beta, /^Send scout/)
  await beta
    .getByText(/Scout returned/)
    .first()
    .waitFor({ timeout: 45000 })
  await beta
    .locator('aside .slot')
    .filter({ hasNotText: /Unknown/ })
    .first()
    .evaluate((t) => t.click())
  await beta
    .getByText(/ residents · /)
    .first()
    .waitFor()
  await shot(beta, 'court')
  await click(beta, 'Gift 40g · +10')
  await click(beta, 'Return home')
  await click(d, 'Events')
  await click(d, 'Raid')
  await Promise.all(
    players.map((p) =>
      p
        .locator('.messages button')
        .filter({ hasText: /Raid · Ashwick/ })
        .waitFor(),
    ),
  )
  await shot(d, 'defending')
  console.log('PASS guest event synchronized')
  await a.waitForTimeout(Math.max(35000, 125000 - (Date.now() - start)))
  await shot(a, 'capital')
  await click(a, 'Realm Menu')
  const pending = a.waitForEvent('download')
  await click(a, 'Export Save')
  const { world: w } = JSON.parse(await fs.readFile(await (await pending).path(), 'utf8'))
  const fps = await Promise.all(
    players.map((p) =>
      p.evaluate(() => +((window.framesSeen * 1000) / (performance.now() - window.started)).toFixed(2)),
    ),
  )
  const report = {
    wallSeconds: (Date.now() - start) / 1000,
    simulationSeconds: w.time - file.world.time,
    framesPerSecond: fps,
    structures: w.buildings.length,
    shipments: w.v.map((v, i) => v.stock.shipments - file.world.v[i].stock.shipments),
    errors,
  }
  console.log(JSON.stringify(report))
  await fs.writeFile('browser-results.json', JSON.stringify(report, null, 2))
  assert.equal(w.v[0].relations[2], 'Allied')
  assert.equal(w.v[2].stock.routes[0], 'food')
  assert.equal(w.v[0].stock.routes[2], 'timber')
  assert(report.shipments.every((n) => n > 0))
  assert(w.buildings.some((b) => b.kind === 'Gate' && b.open && b.owner === 3))
  assert.deepEqual(errors, [])
  console.log('PASS mature four-client campaign')
} finally {
  await b.close()
}
