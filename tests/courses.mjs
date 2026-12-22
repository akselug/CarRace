import assert from 'node:assert/strict'
import { Course, courses } from '../src/course.js'
import { Race } from '../src/race.js'
import { pilot } from './driver.mjs'

const dt = 1 / 120
// A person who gets stuck presses R after a moment.
function event(track, control, limit = 260) {
  const events = []
  const race = new Race(track, (e) => events.push(e)),
    p = race.player
  let still = 0,
    top = 0,
    t = 0
  for (; t < limit && !p.done; t += dt) {
    race.step(dt, control(race))
    assert.ok(Number.isFinite(p.x + p.v + p.d) && Math.abs(p.x) < track.edge)
    top = Math.max(top, p.v)
    still = Math.abs(p.v) < 1.5 && t > 4 ? still + 1 : 0
    if (still > 90) race.rescue()
  }
  return { race, events, top }
}
const seen = new Set()
for (const id of courses.keys()) {
  const track = new Course(id)
  assert.ok(!seen.has(track.recordId) && seen.add(track.recordId), 'records are kept apart')
  assert.ok(track.point(0).distanceTo(track.point(track.length)) < 0.01, 'the lap closes')
  for (const t of track.trees)
    assert.ok(Math.abs(t.x) > 12.5 && Math.abs(t.x) < track.edge, 'trees stand off the road')
  for (const [from, to] of track.bridges || []) assert.ok(from < to && to < track.length)

  const good = event(track, (r) => pilot(r, { keys: true }))
  assert.ok(good.race.player.done && !good.race.wrecked, track.name + ' can be finished')
  assert.ok(good.race.rank <= 3, track.name + ' can be won with the keyboard, got ' + good.race.rank)
  assert.equal(good.race.lap, 2)
  assert.equal(good.race.timer.times.length, 2)
  for (const e of ['finish', 'lap']) assert.equal(good.events.filter((t) => t === e).length, 1)
  assert.ok(good.events.includes('pickup') && good.top > 70)

  const jumper = event(track, (r) => pilot(r, { jumps: true }))
  const jumps = jumper.events.filter((e) => e === 'jump').length
  assert.ok(jumps >= 4 && jumper.events.includes('land'), track.name + ' ramps work: ' + jumps)
  assert.ok(!jumper.race.wrecked, track.name + ' ramps have a fair landing')

  // Holding the throttle alone used to follow the road to the finish.
  const lazy = event(track, () => ({ gas: true }), 100)
  assert.ok(!lazy.events.includes('finish'), track.name + ' must be steered')
  console.log(
    track.name.padEnd(16),
    good.race.rank + '/6',
    good.race.time.toFixed(1) + ' s,',
    jumps,
    'jumps, armor',
    good.race.handling.armor.toFixed(0) + '/' + jumper.race.handling.armor.toFixed(0),
  )
}
