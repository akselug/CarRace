import assert from 'node:assert/strict'
import { browse } from './page.mjs'

const running = () => apex.state === 'run'
// Boxes of the visible controls must stay on screen and off each other.
const layout = (ids) =>
  ids
    .map((id) => [id, document.querySelector(id)])
    .filter(([, o]) => o && o.getClientRects().length)
    .map(([id, o]) => {
      const { left, top, right, bottom } = o.getBoundingClientRect()
      return { id, left, top, right, bottom }
    })
function tidy(boxes, width, height) {
  for (const [i, a] of boxes.entries()) {
    assert.ok(
      a.left >= -1 && a.top >= -1 && a.right <= width + 1 && a.bottom <= height + 1,
      a.id + ' is off screen',
    )
    for (const b of boxes.slice(0, i)) {
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left),
        y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      assert.ok(x < 2 || y < 2, a.id + ' covers ' + b.id + ' on ' + width + 'x' + height)
    }
  }
}
await browse(async ({ open }) => {
  const desktop = async () => {
    const page = await open({ viewport: { width: 1280, height: 720 } })
    await page.click('#soundBtn')
    await page.click('#chase')
    await page.waitForFunction(running)
    assert.ok(await page.isVisible('#wanted'))
    await page.keyboard.down('w')
    await page.waitForFunction(() => parseInt(document.querySelector('#speed').textContent) > 42)
    await page.keyboard.up('w')
    await page.keyboard.press('Tab')
    await page.waitForSelector('#overview')
    await page.click('#closeMap')
    await page.click('#pauseBtn')
    assert.ok(await page.isVisible('#senseRange'))
    await page.click('#roam')
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'SERBEST SÜRÜŞ')

    // On foot. The pointer is captured, so only its movement matters.
    await page.evaluate(() => Object.assign(apex.race.player, { v: 0 }))
    await page.keyboard.press('e')
    await page.waitForSelector('#kit')
    assert.ok(!(await page.isVisible('.gauge')))
    const look = () => page.evaluate(() => [apex.race.foot.a, apex.race.foot.pitch])
    await page.mouse.move(500, 300)
    await page.waitForTimeout(80)
    const [a, b] = await look()
    await page.mouse.move(600, 300)
    await page.waitForTimeout(80)
    const [c, d] = await look()
    await page.mouse.move(700, 280)
    await page.waitForTimeout(80)
    const [e, f] = await look()
    assert.ok(c - a > 0.15 && Math.abs(e - c - (c - a)) < 0.01, 'equal travel, equal turn')
    assert.ok(Math.abs(d - b) < 0.001 && f > d, 'moving the mouse up looks up')
    // The crosshair sits in the middle of the picture and the bullet flies there.
    const aim = await page.evaluate(() => {
      const box = document.querySelector('#aim').getBoundingClientRect()
      const { to } = apex.race.street.trace(false)
      const { camera } = apex.view
      camera.updateMatrixWorld()
      const p = camera.position.clone().set(to.x, to.y, to.z).project(camera)
      return {
        x: box.left + box.width / 2 - innerWidth / 2,
        y: box.top + box.height / 2 - innerHeight / 2,
        dx: (p.x * innerWidth) / 2,
        dy: (p.y * innerHeight) / 2,
      }
    })
    assert.ok(Math.abs(aim.x) < 1.5 && Math.abs(aim.y) < 1.5, 'crosshair is centred')
    assert.ok(Math.hypot(aim.dx, aim.dy) < 6, 'the shot lands under it: ' + JSON.stringify(aim))

    // Syringe, cover and magazine change, each with its label.
    await page.evaluate(() => (apex.race.street.hp = 30))
    await page.keyboard.press('h')
    await page.waitForFunction(() => document.querySelector('#magLabel').textContent === 'İĞNE')
    await page.waitForFunction(() => apex.race.street.hp === 100, null, { timeout: 9000 })
    assert.ok((await page.locator('#kitCount').textContent()).endsWith('✚✚'))
    await page.keyboard.press('c')
    await page.waitForSelector('#coverTag')
    await page.mouse.down({ button: 'right' })
    await page.mouse.down()
    await page.waitForFunction(() => Number(document.getElementById('ammo').innerText) < 12)
    await page.mouse.up()
    await page.waitForFunction(() => apex.race.foot.crouch > 0.9 && apex.race.foot.zoom > 0.9)
    await page.mouse.up({ button: 'right' })
    await page.keyboard.press('c')
    await page.keyboard.press('r')
    await page.waitForFunction(() => document.querySelector('#magLabel').textContent === 'DOLDURULUYOR')
    await page.waitForFunction(() => document.getElementById('ammo').innerText === '12')
    tidy(
      await page.evaluate(layout, ['#kit', '#walkHelp', '#map', '#wanted', '#vehicle', '#raceTools']),
      1280,
      720,
    )
    // Take somebody else's car: pull with E, then drive and shoot with the mouse.
    await page.evaluate(() => {
      const r = apex.race
      r.roam()
      const c = r.traffic.cars.find((c) => Math.abs(c.x - 5.7) < 0.1 && c.z > 60 && c.z < 330)
      c.v = 0
      Object.assign(r.player, { x: 300, z: 300 })
      Object.assign(r.foot, { x: c.x - 2, z: c.z })
    })
    await page.waitForFunction(() => document.querySelector('#vehicle').textContent.includes('ARABAYI AL'))
    await page.keyboard.press('e')
    await page.waitForFunction(() => document.querySelector('#vehicle').textContent.includes('ÇEK!'))
    for (let i = 0; i < 12; i++) await page.keyboard.press('e', { delay: 25 })
    await page.waitForFunction(() => !apex.race.foot && apex.race.player.kind === 'sedan')
    assert.ok(await page.isVisible('.gauge'))
    await page.waitForFunction(() => document.querySelector('#carHull strong').textContent === '300')
    await page.mouse.move(700, 250)
    await page.waitForSelector('#sight:not([hidden])', { state: 'attached' })
    await page.mouse.down()
    await page.waitForFunction(() => apex.race.street.rounds < 12)
    await page.mouse.up()
    await page.evaluate(() => {
      const r = apex.race
      r.roam()
      Object.assign(r.player, { x: 3.8, z: 150, a: 0, v: 0 })
    })
    await page.keyboard.press('e')
    await page.waitForSelector('#kit')
    // Getting shot shows on the bar and ends the pursuit.
    await page.evaluate(() => apex.race.street.wound(40))
    await page.waitForFunction(() => Number(document.querySelector('#footLife strong').textContent) < 65)
    await page.evaluate(() => apex.race.street.wound(100))
    await page.waitForFunction(() => document.querySelector('#headline').textContent === 'VURULDUN')
    await page.click('#restart')
    await page.waitForFunction(running)
    await page.evaluate(() => Object.assign(apex.race.player, { x: 12, a: 1.57, v: 95 }))
    await page.waitForFunction(() => document.querySelector('#headline').textContent === 'ARACIN PATLADI')
    await page.click('#home')
    await page.click('#start')
    await page.waitForSelector('#rank')
    assert.ok(!(await page.isVisible('#wanted')) && !(await page.isVisible('#vehicle')))
    await page.close()
  }
  const phone = async (width, height) => {
    const page = await open({ viewport: { width, height }, hasTouch: true, isMobile: true })
    await page.tap('#chase')
    await page.waitForFunction(running)
    const gauges = ['#gun', '.gauge', '#map', '#wanted', '#raceTools', '#vehicle']
    tidy(await page.evaluate(layout, gauges), width, height)
    await page.waitForFunction(() => parseInt(document.querySelector('#speed').textContent) > 42)
    await page.tap('#map')
    await page.waitForSelector('#overview')
    await page.tap('#closeMap')
    await page.tap('#pauseBtn')
    await page.tap('#roam')
    // Crash into a car. It is seen, heard and leaves nothing broken behind.
    await page.evaluate(() => {
      const r = apex.race,
        c = r.traffic.cars[0]
      Object.assign(r.player, { x: 3.8, z: 210, a: 0, v: 40 })
      Object.assign(c, { x: 4.9, z: 195, a: 0, v: 8, loose: 0.001 })
    })
    await page.waitForFunction(() => apex.race.impactCar && apex.race.traffic.cars[0].dents.length > 0)
    await page.waitForFunction(() => apex.race.clashes.length === 0)
    await page.evaluate(() => Object.assign(apex.race.player, { x: 3.8, z: 150, a: 0, v: 0 }))
    await page.tap('#vehicle')
    await page.waitForSelector('#kit')
    const hand = ['KeyC', 'KeyH', 'KeyQ', 'Space'].map((k) => '#hand [data-k=' + k + ']')
    tidy(
      await page.evaluate(layout, ['#stick', ...hand, '#kit', '#map', '#wanted', '#raceTools', '#vehicle']),
      width,
      height,
    )
    await page.tap('#hand [data-k=KeyC]')
    await page.waitForFunction(() => apex.race.foot.crouching)
    await page.tap('#hand [data-k=Space]')
    await page.waitForFunction(() => Number(document.getElementById('ammo').innerText) < 12)
    await page.waitForFunction(() => apex.race.foot.crouch > 0.9 && !apex.race.foot.peek)
    await page.evaluate(() => (apex.race.street.hp = 40))
    await page.tap('#hand [data-k=KeyH]')
    await page.waitForFunction(() => apex.race.street.heal > 0)
    await page.close()
  }
  await Promise.all([desktop(), phone(844, 390), phone(390, 844), phone(750, 342)])
})
console.log('City driving, exact mouse aim, syringe, cover, reload, endings and touch layout OK')
