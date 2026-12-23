import assert from 'node:assert/strict'
import { browse } from './page.mjs'
import { lock, sideways, wheel } from '../src/tilt.js'

// Steering angle from the sensor, for each way of holding the phone.
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, a + ' is not ' + b)
near(wheel(60, 0, 0), 0)
near(wheel(0, -90, 90), 0)
near(wheel(0, 90, 270), 0)
assert.ok(wheel(60, 20, 0) > 5, 'right edge down steers right')
assert.ok(wheel(-20, -60, 90) < -5, 'and the other way steers left')
assert.ok(wheel(20, -60, 90) > 5, 'sideways: turning clockwise steers right')
assert.equal(wheel(0, 0, 0), null)
assert.equal(lock(2), 0)
assert.equal(lock(60), 0.99)
assert.ok(lock(-15) < -0.1 && lock(-15) > -0.6)
assert.equal(
  sideways('@media (max-width: 5px) and (orientation: portrait) {a{top:2vh;left:3vw}}', 90),
  '@media (max-height: 5px) and (orientation: landscape) {a{top:2vw;left:3vh}}',
)

await browse(async ({ open }) => {
  const page = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })
  page.setDefaultTimeout(9000)
  const shot = (name) =>
    process.env.SHOTS && page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' })
  await shot('hint')
  // The toolbar hint leaves by itself.
  assert.ok(await page.isVisible('#barHint'))
  await page.waitForFunction(() => document.querySelector('#barHint').hidden, null, { timeout: 5000 })
  // Real key presses must reach the room code.
  await page.tap('#friends')
  await page.tap('#codeIn')
  await page.keyboard.type('ab3kx')
  assert.equal(await page.inputValue('#codeIn'), 'AB3KX')
  await page.tap('#roomBack')

  // Arrange the buttons from the pause screen.
  await page.tap('#start')
  await page.waitForFunction(() => apex.state === 'run')
  await page.tap('#pauseBtn')
  await page.tap('#setPad')
  const box = (s) => page.locator(s).boundingBox()
  const brake = '#touch [data-k=ArrowDown]'
  const before = await box(brake)
  const x = before.x + before.width / 2,
    y = before.y + before.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 60, y - 70, { steps: 4 })
  await page.mouse.up()
  const after = await box(brake)
  assert.ok(Math.abs(after.x - before.x + 60) < 2 && Math.abs(after.y - before.y + 70) < 2)
  await page.mouse.move(x - 60, y - 70)
  await page.mouse.down()
  await page.mouse.move(-300, 900, { steps: 3 })
  await page.mouse.up()
  const edge = await box(brake)
  assert.ok(edge.x >= 0 && edge.y + edge.height <= 390, 'a button cannot leave the screen')
  await page.tap('#padGas')
  assert.ok(await page.isVisible('#gasBtn'))
  await shot('arrange')
  await page.tap('#padDone')
  await shot('paused')
  assert.ok(await page.isVisible('#resume'))
  // Without automatic gas the car waits for the pedal.
  await page.tap('#resume')
  await page.waitForTimeout(500)
  const v = await page.evaluate(() => apex.race.player.v)
  assert.ok(v < 8, 'rolling at ' + v)
  const pedal = await box('#gasBtn')
  await page.mouse.move(pedal.x + 20, pedal.y + 20)
  await page.mouse.down()
  await page.waitForFunction((n) => apex.race.player.v > n + 8, v)
  await page.mouse.up()
  await page.tap('#pauseBtn')
  await page.tap('#home')
  await page.tap('#padBtn')
  assert.ok(Math.abs((await box(brake)).x - edge.x) < 2, 'the layout is kept')
  await page.tap('#padReset')
  assert.ok(Math.abs((await box(brake)).x - before.x) < 2)

  // Steer by turning the phone, while the browser rotates the screen.
  await page.evaluate(() => {
    window.pose = [0, -70]
    window.facing = 90
    Object.defineProperty(window, 'orientation', { get: () => facing, configurable: true })
    setInterval(
      () =>
        dispatchEvent(
          new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: pose[0], gamma: pose[1] }),
        ),
      30,
    )
  })
  await page.tap('#padPanel .tiltBtn')
  await page.waitForFunction(() => /ÇEVİR/.test(document.querySelector('.tiltBtn').textContent))
  await page.tap('#padDone')
  await page.tap('#start')
  await page.waitForFunction(() => apex.state === 'run')
  assert.ok(!(await page.isVisible('#touch [data-k=ArrowLeft]')))
  await page.evaluate(() => (pose = [35, -50]))
  await page.waitForFunction(() => apex.race.handling.steering > 0.3)
  await page.evaluate(() => (facing = 0))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => document.body.style.transform.includes('90deg'))
  await page.waitForTimeout(400)
  assert.ok(Math.abs((await page.evaluate(() => apex.view.camera.aspect)) - 844 / 390) < 0.01)
  assert.ok(await page.evaluate(() => apex.race.handling.steering > 0.3), 'steering survives the rotation')
  const pauseAt = await box('#pauseBtn')
  assert.ok(pauseAt.y > 700 && pauseAt.x > 290, 'the page kept its angle to the player')
  await shot('turned')
  await page.tap('#pauseBtn')
  await page.waitForFunction(() => !document.body.style.transform)
  await page.tap('#home')
  await shot('menuTall')
  await page.tap('#padBtn')
  await page.waitForTimeout(100)
  await page.tap('#padGas')
  const boost = await box('#touch [data-k=ShiftLeft]')
  assert.ok(boost.x + boost.width <= 390, 'six buttons fit an upright phone')
  await shot('arrangeTall')
})
