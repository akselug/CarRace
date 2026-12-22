import assert from 'node:assert/strict'
import { Course } from '../src/course.js'
import { Race } from '../src/race.js'
import { LapTimer } from '../src/laps.js'
import { advance } from '../src/clock.js'
import { ARMOR } from '../src/handling.js'
import { damage } from '../src/contact.js'

const dt = 1 / 120,
  tr = new Course(0)
const go = (race, seconds, input = { gas: true }) => {
  for (let i = 0; i < Math.round(seconds * 120); i++) race.step(dt, input)
}
const alone = (state, course = tr, emit) => {
  const r = new Race(course, emit)
  r.bots = []
  Object.assign(r.player, state)
  return r
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const compass = (r) => r.tr.heading(r.player.d) + r.player.a

// The road must never steer for the player. Without input the car keeps its
// compass heading through a bend and runs straight off the line.
{
  const bend = tr.samples.findIndex((s, i) => i > 200 && Math.abs(s.curve) > 0.008)
  const r = alone({ d: bend - 25, x: 0, v: 50 })
  const before = compass(r)
  let widest = 0
  while (!r.hit && r.time < 3) {
    r.step(dt, { gas: true })
    if (!r.hit) assert.ok(Math.abs(wrap(compass(r) - before)) < 0.02, 'heading changed without steering')
    widest = Math.max(widest, Math.abs(r.player.x))
  }
  assert.ok(r.hit && widest > 8, 'an unsteered car has to leave the bend')
}
// It can be pointed anywhere, including back the way it came.
{
  const r = alone({ d: 60, x: 0, v: 16 })
  let turned = 0,
    last = compass(r)
  for (let i = 0; i < 360 && Math.abs(turned) < 2.6; i++) {
    r.step(dt, { gas: r.player.v < 14, turn: 1 })
    turned += wrap(compass(r) - last)
    last = compass(r)
  }
  assert.ok(turned > 2.6, 'a slow car can turn round on the road')
  assert.ok(r.rescue() && r.player.a === 0 && r.player.v === 0)
}
// A tyre has a fixed amount of grip, so fast corners are wide and snow is wider.
{
  const radius = (v, course) => {
    const r = alone({ d: 60, x: -6, v }, course)
    let a = compass(r),
      turned = 0,
      run = 0
    for (let i = 0; i < 50; i++) {
      r.step(dt, { gas: true, turn: 1 })
      if (i > 24) {
        turned += wrap(compass(r) - a)
        run += r.player.v * dt
      }
      a = compass(r)
    }
    return run / turned
  }
  assert.ok(radius(75, tr) > 2.5 * radius(35, tr))
  assert.ok(radius(50, new Course(6)) > 1.3 * radius(50, tr))
}

// Hitting something solid head on stops the car. Speed decides who survives.
const crash = (v, a = Math.PI / 2) => {
  const events = []
  const r = alone({ d: 60, x: 4, v, a }, tr, (e) => events.push(e))
  for (let i = 0; i < 120 && !r.hit; i++) r.step(dt, { gas: true })
  assert.ok(r.hit)
  return { r, events, left: r.handling.armor }
}
{
  const town = crash(14),
    hard = crash(36),
    fatal = crash(90)
  for (const { r } of [town, hard, fatal]) assert.ok(Math.abs(r.player.v) < 2, 'a wall takes all the speed')
  assert.equal(ARMOR, 500)
  assert.ok(town.left > 490 && hard.left < 475 && hard.left > 440)
  assert.ok(crash(62).left > 380, 'a new car survives several heavy crashes')
  assert.ok(fatal.left === 0 && fatal.r.wrecked && fatal.events.includes('wreck'))
  go(fatal.r, 2.2)
  assert.ok(fatal.r.player.done && fatal.events.includes('totalled') && !fatal.events.includes('finish'))
  const graze = crash(60, 0.09)
  assert.ok(graze.r.player.v > 48 && graze.left > 490, 'brushing the barrier is not a crash')
  assert.ok(hard.r.handling.recovery > 0.5 && !hard.r.player.boost)
  assert.ok(damage(6) === 0 && damage(60) > 95 && damage(30) < 30 && damage(86) > 500)
  assert.ok(hard.r.player.dents.length && hard.r.player.wear > 0.1, 'the bodywork shows the blow')
}
// A tree is no softer than a wall.
{
  const sand = new Course(3),
    events = []
  const t = sand.trees.find((t) => !sand.ramps.some((r) => Math.abs(sand.gap(r.d, t.d)) < 60))
  const r = alone({ d: t.d - 14, x: t.x, v: 40 }, sand, (e) => events.push(e))
  r.player.a = 0
  // Hold the line to the trunk even where the road bends.
  for (let i = 0; i < 90 && !events.includes('tree'); i++) {
    r.player.x = t.x
    r.step(dt, { gas: true })
  }
  assert.ok(events.includes('tree') && Math.abs(r.player.v) < 3 && r.handling.armor < 475)
}
// A worn car is slower, and pickups mend it a little.
{
  const top = (armor) => {
    const r = alone({ d: 60, x: 0, v: 60 })
    r.handling.armor = armor
    for (let i = 0; i < 700; i++) {
      Object.assign(r.player, { d: 60, x: 0, a: 0 })
      r.step(dt, { gas: true })
    }
    return r.player.v
  }
  assert.ok(top(ARMOR) > top(75) + 8)
  const h = alone({}).handling
  h.armor = ARMOR - 20
  h.repair(40)
  assert.equal(h.armor, ARMOR)
}
// A hard blow slows the clock, not the physics.
{
  const time = (slowmo) => {
    const r = alone({ d: 60, x: 0, v: 30 })
    r.slowmo = slowmo
    for (let i = 0; i < 12; i++) advance(r, 1 / 60, { gas: true })
    return r.time
  }
  assert.ok(Math.abs(time(0) - 0.2) < 1e-9 && Math.abs(time(1) - 0.072) < 1e-9)
}

// Drift for at least 32 metres, let go, then hit nitro within 1.1 seconds.
function slide() {
  const r = alone({ d: 31, x: -6, v: 59 })
  go(r, 0.635, { turn: 1, gas: true, drift: true })
  assert.ok(r.handling.clean > 32 && r.player.yaw < -0.35)
  go(r, 0.05)
  assert.ok(r.handling.window > 0)
  return r
}
const quick = slide(),
  fuel = quick.nitro
go(quick, 0.1, { gas: true, boost: true })
assert.equal(quick.perfects, 1)
assert.ok(quick.nitro > fuel - 8 && quick.handling.turbo > 0)
const late = slide()
late.handling.window = 0.001
go(late, 0.05)
go(late, 0.1, { gas: true, boost: true })
assert.equal(late.perfects, 0)
const hit = slide()
hit.handling.impact(hit, 1, 1)
assert.equal(hit.handling.window, 0)
assert.ok(hit.handling.recovery > 2, 'nitro is cut after a hard blow')
// A light touch must not shield a later hard impact.
const touch = alone({ d: 60, v: 40 })
assert.ok(touch.handling.impact(touch, 1, 0.15) && !touch.handling.recovery)
assert.ok(touch.handling.impact(touch, 1, 1) && touch.handling.recovery > 2)

// Letting go of the drift key does not straighten the car at once.
{
  const sweep = (hold, after = {}, course = tr) => {
    const r = alone({ d: 31, x: -7, v: 55 }, course)
    go(r, hold, { turn: 1, gas: true, drift: true })
    const angle = r.handling.slide
    let time = 0
    while (r.handling.slide > 0.25 && time < 3) {
      // Only the car's own recovery matters here, not the next bend.
      Object.assign(r.player, { d: 60, x: 0, a: 0, v: 55 })
      r.step(dt, { gas: true, ...after })
      time += dt
    }
    return { angle, time }
  }
  const long = sweep(0.7),
    tap = sweep(0.12)
  assert.ok(long.angle > 0.85 && long.time > 0.45, 'the tail stays out: ' + long.time.toFixed(2))
  assert.ok(long.time < 1.5, 'but not for ever')
  assert.ok(tap.time < 0.2, 'a tap recovers quickly')
  assert.ok(sweep(0.7, { turn: -1 }).time < long.time * 0.6, 'opposite lock catches it')
  assert.ok(sweep(0.7, {}, new Course(6)).time > long.time, 'snow keeps it out longer')
}

const timer = new LapTimer({ length: 100 })
for (let i = 0; i < 200; i++) timer.step(i, i + 1, (i + 1) * 0.1, 0.1)
assert.deepEqual(timer.times, [10, 10])
assert.equal(timer.delta, 0)
const chase = new LapTimer({ length: 100 }, timer.best)
for (let i = 0; i < 100; i++) chase.step(i, i + 1, (i + 1) * 0.09, 0.09)
assert.equal(chase.delta, -1)
assert.equal(chase.best.at(-1), 9)
console.log('Free steering, grip, fatal and minor crashes, trees, wear, drift timing and laps OK')
