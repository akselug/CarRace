import assert from 'node:assert/strict'
import { Course } from '../src/course.js'
import { Race } from '../src/race.js'
import { RATE, official, pack, receive, standings, valid } from '../src/online.js'
import { pilot } from './driver.mjs'

const dt = 1 / 120
const cars = [
  { id: 0, name: 'Ada', paint: 0, bot: false },
  { id: 1, name: 'Can', paint: 2, bot: false },
  { id: -2, name: 'Bot', paint: -1, bot: true },
  { id: -3, name: 'Bot', paint: -1, bot: true },
]
// Two browsers with 70 ms between them. The first one is the host.
function pair(track) {
  const events = [[], []]
  const races = [0, 1].map(
    (me) => new Race(new Course(track), (e) => events[me].push(e), null, { cars, me, host: me === 0 }),
  )
  const mail = []
  let clock = 0,
    since = 0
  const deliver = (to, id, s) => {
    const c = races[to].bots.find((b) => b.id === id && b.remote)
    assert.ok(c && receive(c, JSON.parse(JSON.stringify(s))))
  }
  const step = (inputs) => {
    clock += dt
    since += dt
    races.forEach((r, i) => r.step(dt, inputs[i]))
    if (since >= RATE) {
      since = 0
      const own = (r) => pack({ ...r.player, wreck: r.wrecked }, r.result)
      mail.push([clock + 0.07, 0, 1, own(races[1])], [clock + 0.07, 1, 0, own(races[0])])
      for (const b of races[0].bots) if (!b.remote) mail.push([clock + 0.07, 1, b.id, pack(b, b.result)])
    }
    while (mail.length && mail[0][0] <= clock) {
      const [, to, id, s] = mail.shift()
      deliver(to, id, s)
    }
  }
  return { races, events, step }
}
{
  const { races, events, step } = pair(0)
  const [host, guest] = races
  assert.equal(host.bots.length, 3)
  assert.ok(host.player.d !== guest.player.d, 'everyone has a seat of their own')
  assert.deepEqual(
    host.bots.map((b) => b.remote),
    [true, false, false],
  )
  assert.ok(guest.bots.every((b) => b.remote))
  let far = 0,
    n = 0
  for (let i = 0; i < 120 * 120 && !races.every((r) => r.player.done); i++) {
    step(races.map((r, k) => pilot(r, { courage: 1 - k * 0.12 })))
    if (i > 240 && !host.player.done && !guest.player.done) {
      const seen = host.bots[0],
        real = guest.player
      far += Math.hypot(seen.d - real.d, seen.x - real.x)
      n++
      assert.ok(Math.abs(seen.d - real.d) < 9, 'never far from the truth')
    }
  }
  assert.ok(far / n < 1.8, 'friends are drawn where they are: ' + (far / n).toFixed(2) + ' m')
  assert.ok(races.every((r) => r.player.done && r.result > 50))
  // Let the last positions arrive. The race goes on for the others meanwhile.
  for (let i = 0; i < 120 * 12; i++) step([{}, {}])
  const order = (r) => standings(r).map((c) => c.id)
  assert.deepEqual(order(host), order(guest), 'both browsers agree on the result')
  assert.ok(events.every((e) => e.filter((x) => x === 'finish').length === 1))
  assert.ok(Math.abs(host.player.v) < 1, 'finished cars roll to a stop')
}
// A wreck costs time, but nobody has to watch the rest of the race.
{
  const { races, events, step } = pair(3)
  races[1].handling.wear(races[1], 1e4)
  assert.ok(races[1].wrecked)
  for (let i = 0; i < 120 * 3; i++) step([{ gas: true }, { gas: true }])
  assert.ok(!races[1].wrecked && !races[1].player.done && events[1].includes('respawn'))
  assert.equal(races[1].handling.armor, 250)
}
// Other people's browsers may send anything.
const good = pack({ d: 5, x: 1, a: 0, v: 3, kick: 0, yaw: 0, air: 0, pitch: 0, roll: 0, wear: 0 })
assert.ok(valid(good))
for (const bad of [
  null,
  {},
  [],
  good.slice(1),
  [...good, 1],
  good.map(() => NaN),
  good.map(() => '1'),
  good.with(1, 1e9),
  good.with(3, -9999),
  good.with(9, 2.5),
])
  assert.ok(!valid(bad), JSON.stringify(bad))
// A result must survive the trip to the other screen without losing a millisecond.
for (let i = 0; i < 20000; i++) {
  const t = official(50 + i * 0.0123457)
  assert.equal(
    official(pack({ d: 0, x: 0, a: 0, v: 0, yaw: 0, air: 0, pitch: 0, roll: 0, kick: 0, wear: 0 }, t)[10]),
    t,
  )
}
console.log('Shared race, positions, common result, respawn and bad data OK')
