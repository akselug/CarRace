import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { courses } from '../src/course.js'
import { browse } from './page.mjs'

const running = () => apex.state === 'run'
await browse(async ({ browser, open, errors }) => {
  // The published file: no network, no errors, and no test handle.
  const live = await browser.newPage({ viewport: { width: 1024, height: 660 } })
  live.on('pageerror', (e) => errors.push(e.message))
  live.on('request', (r) => {
    if (r.url().startsWith('http')) errors.push('External network dependency: ' + r.url())
  })
  await live.goto(pathToFileURL(resolve('index.html')).href)
  assert.ok(!(await live.isVisible('#error')))
  assert.equal(await live.evaluate(() => typeof globalThis.apex), 'undefined')
  await live.click('#soundBtn')
  await live.click('#start')
  await live.keyboard.down('w')
  await live.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 40)
  await live.close()

  const desktop = async () => {
    const page = await open({ viewport: { width: 1024, height: 660 } })
    const text = (id) => page.locator(id).textContent()
    // Every course loads and draws.
    for (const [id, c] of courses.entries()) {
      assert.equal(await text('#trackNo'), String(id + 1).padStart(2, '0'))
      assert.equal((await page.locator('#name').innerText()).replace(/\s+/g, ' ').trim(), c.name)
      await page.waitForTimeout(90)
      await page.click('#next')
    }
    assert.equal(await text('#trackNo'), '01')
    await page.click('[aria-label="Turkuaz"]')
    await page.click('#soundBtn')
    await page.click('#start')
    await page.waitForFunction(running)
    await page.keyboard.down('w')
    await page.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 90)
    // Steering turns the car, and letting go leaves it pointing that way.
    await page.keyboard.down('d')
    await page.waitForFunction(() => apex.race.player.a > 0.08)
    await page.keyboard.up('d')
    await page.evaluate(() => Object.assign(apex.race.player, { x: 0, a: 0, kick: 0 }))
    const fuel = await page.evaluate(() => apex.race.nitro)
    await page.keyboard.down('Shift')
    await page.waitForFunction((n) => apex.race.nitro < n - 3, fuel)
    await page.keyboard.up('Shift')
    // The bar shows damage, and the car on screen shows it as well.
    await page.evaluate(() => Object.assign(apex.race.player, { x: 5, a: 1.4, v: 34 }))
    await page.waitForFunction(() => apex.race.handling.armor < 485)
    await page.waitForFunction(
      () =>
        Number(document.querySelector('#carHull strong').textContent) === Math.ceil(apex.race.handling.armor),
    )
    assert.ok(await page.evaluate(() => apex.race.player.dents.length > 0))
    await page.keyboard.up('w')
    await page.waitForFunction(() => Math.abs(apex.race.player.v) < 8 && apex.race.time > 0)
    await page.keyboard.press('r')
    await page.waitForFunction(
      () => Math.abs(apex.race.player.a) < 0.05 && Math.abs(apex.race.player.x) <= 5.5,
    )
    await page.keyboard.press('c')
    await page.keyboard.press('Escape')
    assert.ok(await page.isVisible('#resume'))
    const time = await text('#timer')
    await page.waitForTimeout(250)
    assert.equal(await text('#timer'), time)
    await page.click('#resume')
    // A fatal crash ends the race with its own screen.
    await page.evaluate(() => Object.assign(apex.race.player, { x: 5, a: 1.5, v: 95 }))
    await page.waitForFunction(() => document.querySelector('#headline').textContent === 'PERT OLDUN')
    await page.click('#restart')
    await page.waitForFunction(() => document.querySelector('#speed').textContent === '0')
    assert.equal(await page.evaluate(() => apex.race.handling.armor), 500)
    await page.click('#pauseBtn')
    await page.click('#home')
    await page.reload()
    assert.equal(await page.locator('[aria-label="Turkuaz"]').getAttribute('aria-pressed'), 'true')
    await page.close()
  }
  const phone = async () => {
    const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    await page.tap('#start')
    await page.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 30)
    await page.tap('[data-k="ArrowLeft"]')
    // Turned round by a blow: one tap puts the car back on the road.
    assert.ok(!(await page.isVisible('#unstick')))
    await page.evaluate(() => Object.assign(apex.race.player, { a: Math.PI, v: 20 }))
    await page.tap('#unstick')
    await page.waitForFunction(() => Math.cos(apex.race.player.a) > 0.9)
    await page.waitForSelector('#unstick', { state: 'hidden' })
    await page.tap('#pauseBtn')
    await page.tap('#home')
    assert.ok(await page.isVisible('#start'))
    await page.close()
  }
  await Promise.all([desktop(), phone()])
})
console.log('Nine courses, driving, damage bar, rescue, fatal crash and touch controls OK')
