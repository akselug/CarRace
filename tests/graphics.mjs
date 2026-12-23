import assert from 'node:assert/strict'
import { browse } from './page.mjs'

await browse(async ({ open, errors }) => {
  const page = await open({ viewport: { width: 960, height: 540 } }, async (p) => {
    p.on('console', (m) => {
      if (m.type() === 'warning' && /WebGL: INVALID|GL_INVALID/.test(m.text())) errors.push(m.text())
    })
    await p.addInitScript(() => localStorage.setItem('ar1.look', 'high'))
  })
  // A short stall must not override a manual preference. Sustained
  // overload can lower the live tier, without changing the next launch.
  assert.deepEqual(
    await page.evaluate(() => {
      const q = apex.view.quality
      const initial = q.tier
      for (let i = 0; i < 180; i++) q.tick(1 / 30)
      for (let i = 0; i < 5; i++) q.tick(0.09)
      const afterStall = q.tier
      for (let i = 0; i < 30; i++) q.tick(0.09)
      const reduced = q.tier
      const saved = localStorage.getItem('ar1.look')
      q.choose('high')
      return [initial, afterStall, reduced, saved]
    }),
    [2, 2, 1, 'high'],
  )
  await page.click('#chase')
  await page.waitForFunction(() => apex.state === 'run')
  const lose = async () => {
    await page.evaluate(() => apex.view.renderer.forceContextLoss())
    await page.waitForSelector('#error')
    assert.equal(await page.evaluate(() => apex.state), 'paused')
    const time = await page.evaluate(() => apex.race.time)
    await page.waitForTimeout(250)
    await page.evaluate(() => apex.view.renderer.forceContextRestore())
    await page.waitForSelector('#error', { state: 'hidden' })
    assert.deepEqual(
      await page.evaluate(() => [
        apex.view.picture.tier,
        apex.race.time,
        apex.view.renderer.getContext().getError(),
      ]),
      [0, time, 0],
    )
    await page.click('#resume')
    await page.waitForFunction((t) => apex.race.time > t + 0.1, time)
  }
  await lose()
  assert.equal(await page.evaluate(() => localStorage.getItem('ar1.look')), 'high')
  await lose()
  await page.click('#pauseBtn')
  await page.click('#home')
  await page.click('#next')
  assert.equal(await page.evaluate(() => apex.view.renderer.getContext().getError()), 0)
  await page.close()
})
console.log('Manual quality, sustained overload, repeated context loss and resume OK')
