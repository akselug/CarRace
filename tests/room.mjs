import assert from 'node:assert/strict'
import { browse } from './page.mjs'

// Stands in for the PeerJS broker, so no test traffic leaves this computer.
// The browsers still talk to each other over real WebRTC.
function broker() {
  const people = new Map()
  return async (page) => {
    await page.routeWebSocket(/peerjs/, (ws) => {
      const id = new URL(ws.url()).searchParams.get('id')
      people.set(id, ws)
      ws.send(JSON.stringify({ type: 'OPEN' }))
      ws.onMessage((text) => {
        const m = JSON.parse(text)
        if (!m.dst) return
        const to = people.get(m.dst)
        if (to) to.send(JSON.stringify({ ...m, src: id }))
        else ws.send(JSON.stringify({ type: 'EXPIRE', src: m.dst, dst: id }))
      })
      ws.onClose(() => people.delete(id))
    })
    await page.addInitScript(() => {
      const Real = RTCPeerConnection
      globalThis.RTCPeerConnection = class extends Real {
        constructor(config) {
          super({ ...config, iceServers: [] })
        }
      }
    })
  }
}
await browse(async ({ open }) => {
  const prepare = broker()
  const size = { viewport: { width: 800, height: 520 } }
  const enter = async (page, name) => {
    await page.click('#friends')
    await page.fill('#nick', name)
  }
  const [host, guest, phone] = await Promise.all([
    open(size, prepare),
    open(size, prepare),
    open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, prepare),
  ])
  await enter(host, 'Ada<b>')
  await host.click('#openRoom')
  await host.waitForFunction(() => /^[A-Z2-9]{5}$/.test(document.querySelector('#roomCode').textContent))
  const code = await host.locator('#roomCode').textContent()

  // Typing in a field must not drive the game or open anything.
  await enter(guest, 'Memo')
  assert.equal(await guest.inputValue('#nick'), 'Memo')
  await guest.fill('#codeIn', 'AB')
  await guest.click('#joinRoom')
  assert.ok((await guest.innerText('#roomNote')).includes('5'))
  await guest.fill('#codeIn', code === 'ZZZZZ' ? 'YYYYY' : 'ZZZZZ')
  await guest.click('#joinRoom')
  await guest.waitForFunction(() =>
    document.querySelector('#roomNote').textContent.includes('açık bir oda yok'),
  )
  await guest.fill('#codeIn', code.toLowerCase())
  await guest.click('#joinRoom')
  await enter(phone, 'Ece')
  await phone.fill('#codeIn', code)
  await phone.tap('#joinRoom')
  const names = (page) => page.locator('#roomList span').allInnerTexts()
  for (const page of [host, guest, phone])
    await page.waitForFunction(() => document.querySelectorAll('#roomList div:not(.empty)').length === 3)
  const list = (await names(host)).slice(0, 3).join()
  assert.ok(list.startsWith('Adab') && list.includes('Memo') && list.includes('Ece'), list)
  assert.ok(!(await guest.isVisible('#roomGo')), 'only the host starts')

  // The host picks the track for everybody.
  await host.click('#roomNext')
  await host.click('#roomFill')
  for (const page of [guest, phone])
    await page.waitForFunction(() => document.querySelector('#roomTrack').textContent === 'NEON GECE')
  await host.click('#roomGo')
  const all = [host, guest, phone]
  await Promise.all(all.map((p) => p.waitForFunction(() => apex.state === 'run' && apex.race.crew)))
  assert.deepEqual(await Promise.all(all.map((p) => p.evaluate(() => apex.race.bots.length))), [2, 2, 2])
  assert.equal(await guest.locator('#rivals').textContent(), '/3')

  // Movement on one screen shows up on the others.
  await guest.keyboard.down('w')
  await guest.waitForFunction(() => apex.race.player.v > 25)
  const real = await guest.evaluate(() => apex.race.player.d)
  for (const page of [host, phone])
    await page.waitForFunction((d) => apex.race.bots.some((b) => b.name === 'Memo' && b.d > d), real)
  await guest.keyboard.up('w')

  // The menu does not stop an online race.
  await host.keyboard.press('Escape')
  const before = await host.evaluate(() => apex.race.time)
  await host.waitForTimeout(400)
  assert.ok((await host.evaluate(() => apex.race.time)) > before + 0.2)
  assert.ok((await host.isVisible('#gather')) && !(await host.isVisible('#restart')))
  await host.click('#resume')

  // Somebody leaves, the others finish and see one common result.
  await phone.tap('#pauseBtn')
  await phone.tap('#home')
  for (const page of [host, guest]) await page.waitForFunction(() => apex.race.bots.length === 1)
  const finish = (page, left) =>
    page.evaluate((left) => {
      const r = apex.race
      Object.assign(r.player, { d: r.tr.total - left, x: 0, a: 0, v: 40 })
      r.lap = 2
      r.timer.start ??= 0
      r.timer.times = [30]
      r.timer.current = Array.from({ length: r.timer.splits }, (_, i) => i / 10)
    }, left)
  await finish(guest, 45)
  await guest.waitForFunction(() => document.querySelector('#headline').textContent === 'ZAFER!')
  await finish(host, 45)
  await host.waitForFunction(() => document.querySelector('#headline').textContent === '2. OLDUN')
  await guest.waitForFunction(() => !document.querySelector('#results').textContent.includes('yarışıyor'))
  const results = (page) => page.locator('#results div').allInnerTexts()
  assert.deepEqual(await results(host), await results(guest))

  // Back to the lobby together, then the host closes the room.
  await host.click('#gather')
  for (const page of [host, guest]) await page.waitForSelector('#roomInside')
  await host.click('#roomBack')
  await guest.waitForFunction(() => document.querySelector('#roomNote').textContent === 'Oda kapandı.')
  await guest.click('#roomBack')
  await guest.click('#start')
  await guest.waitForFunction(() => apex.state === 'run' && !apex.race.crew && apex.race.bots.length === 5)
})
console.log('Room codes, three browsers over WebRTC, shared race, results and leaving OK')
