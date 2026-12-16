import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const url = process.env.GAME_URL || 'http://127.0.0.1:4173/pact-and-plunder/'
const direct = !!process.env.DIRECT
const count = Number(process.env.SEATS || 4)
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: [
    '--allow-loopback-in-peer-connection',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
})
const pages = [],
  errors = []
const click = (p, name) =>
  p
    .getByRole('button', { name, exact: true })
    .first()
    .evaluate((e) => e.click())
const text = (p, name) => p.getByText(name).first().waitFor()
const title = (p, i) =>
  p
    .locator('.top')
    .getByText(['Harborkeep', 'Ironvale', 'Greenford', 'Ashwick'][i], { exact: true })
    .first()
    .waitFor()
const checkpoint = (p) =>
  p.evaluate(
    async () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('pact-realm')
        req.onsuccess = () => {
          let op = req.result.transaction('realms').objectStore('realms').get('last')
          op.onsuccess = () => resolve(op.result)
          op.onerror = reject
        }
        req.onerror = reject
      }),
  )
async function connect(host, guest, i, returning = false) {
  await click(guest, 'Join Room')
  if (direct) {
    for (const p of [host, guest]) await p.locator('details.direct').evaluate((e) => (e.open = true))
    await click(host, 'Make direct invite')
    await guest.getByLabel('Host invite').fill(await host.getByLabel('Your invite').inputValue())
    await click(guest, 'Create reply')
    await host.getByLabel('Friend reply').fill(await guest.getByLabel('Your reply').inputValue())
    await click(host, 'Accept reply')
  } else {
    await guest.locator('input.code').fill(await host.locator('.code').textContent())
    await click(guest, 'Join Room')
  }
  await text(guest, 'Realm Lobby')
  if (!returning)
    await guest
      .locator('.slot')
      .nth(i)
      .evaluate((e) => e.click())
  await guest.locator('.slot').nth(i).getByText('You', { exact: true }).waitFor()
  console.log('Village', i + 1, returning ? 'reclaimed' : 'claimed')
}
try {
  for (let i = 0; i < count; i++) {
    const p = await browser.newPage({ viewport: { width: 860, height: 620 }, deviceScaleFactor: 0.6 })
    pages.push(p)
    p.setDefaultTimeout(80000)
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.log('ERROR', i, e.message)
    })
    p.on('console', (m) => {
      if (m.type() === 'error') console.log('console', i, m.text().slice(0, 180))
    })
    await p.addInitScript(
      (settings) => {
        Object.assign(sessionStorage, settings)
        const frame = window.requestAnimationFrame.bind(window)
        window.requestAnimationFrame = (callback) => frame((t) => setTimeout(() => callback(t), 250))
      },
      {
        signal: process.env.SIGNAL_URL || '',
        turn: process.env.TURN_URL || '',
        turnuser: process.env.TURN_USER || '',
        turnpass: process.env.TURN_PASSWORD || '',
      },
    )
  }
  await Promise.all(pages.map((p) => p.goto(url)))
  const a = pages[0]
  await click(a, 'New Realm')
  await click(a, String(count))
  await click(a, 'Create Realm')
  if (!direct) await text(a, /Online · Seed/)
  const room = await a.locator('.code').textContent()
  console.log('Room opened')
  for (let i = 1; i < count; i++) await connect(a, pages[i], i)
  await click(a, 'Start Realm')
  await Promise.all(pages.map(title))
  console.log('Game started')
  const g = pages.at(-1)
  if (!direct) {
    // Rejoin a running game by code without selecting a different seat.
    await g.reload()
    await click(g, 'Join Room')
    await g.locator('input.code').fill(room)
    await click(g, 'Join Room')
    await title(g, count - 1)
    console.log('Guest rejoined a running world')
  }
  await click(g, 'Town economy')
  await click(g, '8%')
  await g.waitForTimeout(1800)
  await click(a, 'Realm Menu')
  await click(a, 'Save Realm')
  for (let n = 0; n < 30; n++) {
    await a.waitForTimeout(500)
    if ((await checkpoint(a))?.v[count - 1].tax === 8) break
  }
  const snap = await checkpoint(a)
  assert.equal(snap.v[count - 1].tax, 8)
  assert.equal(Object.keys(snap.party.seats).length, count)
  for (const p of pages) {
    for (let n = 0; n < 40; n++) {
      if ((await checkpoint(p))?.v[count - 1].tax === 8) break
      await p.waitForTimeout(350)
    }
    const local = await checkpoint(p)
    assert.equal(local.party.id, snap.party.id)
    assert.equal(local.v[count - 1].tax, 8)
  }
  console.log('Guest action reached host, every player has a local campaign')
  await Promise.all(pages.map((p) => p.reload()))
  const host = pages[1]
  await host.getByRole('button', { name: 'Load Saved Realm' }).click()
  await host.locator('.slot').nth(1).getByText('You', { exact: true }).waitFor()
  assert.equal(await host.getByText('Reserved', { exact: true }).count(), count - 1)
  if (!direct) await text(host, /Online · Seed/)
  console.log('A former guest re-hosted with reservations intact')
  for (let i = count - 1; i >= 0; i--) if (i !== 1) await connect(host, pages[i], i, true)
  await click(host, 'Start Realm')
  await Promise.all(pages.map(title))
  await host.waitForTimeout(1800)
  for (const p of pages) {
    const saved = await checkpoint(p)
    assert.equal(saved.party.id, snap.party.id)
    assert.equal(saved.v[count - 1].tax, 8)
    assert(saved.time >= snap.time - 1)
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS',
    count,
    'players, reconnect with a different host, retained village controls and shared progress',
  )
} catch (err) {
  for (const p of pages)
    console.error(
      (
        await p
          .locator('body')
          .innerText({ timeout: 4000 })
          .catch(() => '')
      ).slice(0, 255),
    )
  throw err
} finally {
  await browser.close()
}
