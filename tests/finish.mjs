import assert from 'node:assert/strict'
import { browse } from './page.mjs'
import { pilot } from './driver.mjs'
// A whole race through the keyboard: real key events, real frames, about four
// times faster than real time.
await browse(async ({ open }) => {
  const page = await open({ viewport: { width: 640, height: 420 } }, (p) =>
    p.addInitScript(() => {
      let t = 0
      const channel = new MessageChannel(),
        waiting = []
      channel.port1.onmessage = () => {
        t += 1000 / 60
        for (const f of waiting.splice(0)) f(t)
      }
      window.requestAnimationFrame = (f) => {
        waiting.push(f)
        channel.port2.postMessage(0)
      }
    }),
  )
  await page.click('#soundBtn')
  await page.click('#start')
  await page.evaluate((source) => {
    const pilot = new Function('return ' + source)()
    const held = {}
    const key = (code, on) => {
      if (!!held[code] === !!on) return
      held[code] = on
      dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }))
    }
    const steer = () => {
      if (apex.state === 'finish') return
      if (apex.state === 'run') {
        const i = pilot(apex.race, { keys: true })
        key('KeyW', i.gas)
        key('KeyS', i.brake)
        key('KeyA', i.turn < 0)
        key('KeyD', i.turn > 0)
        key('ShiftLeft', i.boost)
      }
      requestAnimationFrame(steer)
    }
    steer()
  }, pilot.toString())
  await page.waitForSelector('#results div', { timeout: 120000 })
  const headline = await page.innerText('#headline')
  assert.ok(headline === 'ZAFER!' || /OLDUN/.test(headline))
  assert.notEqual(headline, 'PERT OLDUN')
  const time = await page.locator('#results div b').nth(1).textContent()
  console.log((await page.locator('#dialog').innerText()).replace(/\n+/g, '  '))
  await page.click('#home')
  assert.equal(await page.locator('#best').textContent(), time)
  await page.reload()
  assert.equal(await page.locator('#best').textContent(), time)
})
console.log('Full race by keyboard, results and stored record OK')
