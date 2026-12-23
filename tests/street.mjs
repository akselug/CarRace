import assert from 'node:assert/strict'
import { Chase, city } from '../src/chase.js'
import { HEAL, RELOAD } from '../src/street.js'

const dt = 1 / 120
function run(r, seconds, input = {}, watch = () => {}) {
  for (let i = 0; i < Math.round(seconds * 120) && !r.done; i++) {
    r.step(dt, typeof input === 'function' ? input(r) : input)
    assert.ok(r.street.hp >= 0 && r.street.hp <= 100)
    assert.ok(r.street.rounds >= 0 && r.street.rounds <= 12)
    assert.ok(r.bots.length <= 9)
    watch(r)
  }
  return r
}
const walk = (emit) => {
  const r = new Chase(emit)
  r.roam()
  r.traffic.cars.length = 0
  r.street.toggle()
  assert.ok(r.foot)
  return r
}
// Put one officer at a chosen spot. The crew never fires unless asked to.
const officer = (r, right, ahead, delay = 99) => {
  const p = r.foot
  const at = {
    x: p.x + Math.cos(p.a) * right + Math.sin(p.a) * ahead,
    z: p.z + Math.sin(p.a) * right - Math.cos(p.a) * ahead,
  }
  const car = r.bots[0] || {
    ...r.player,
    driver: false,
    x: at.x + 9,
    z: at.z - 9,
    dents: [],
    hp: 100,
    readyAt: 0,
  }
  if (!r.bots.length) r.bots.push(car)
  const o = { ...at, a: 0, v: 0, stride: 0, flash: 0, crouch: 0, hp: 3, car, delay, flank: 1, hit: 0 }
  r.street.officers.push(o)
  return o
}

// Leaving the car, walking away and coming back.
const roam = new Chase()
roam.roam()
roam.traffic.cars.length = 0
roam.player.v = 45
roam.stopping = true
run(roam, 3)
assert.ok(roam.foot && roam.player.v === 0)
const parked = { x: roam.player.x, z: roam.player.z }
run(roam, 1.42, { walk: 1, sprint: true })
assert.ok(roam.street.range > 10)
roam.street.toggle()
assert.ok(roam.foot, 'too far away to get in')
run(roam, 1.42, { walk: -1, sprint: true })
run(roam, 0.6, { walk: -1 })
assert.deepEqual({ x: roam.player.x, z: roam.player.z }, parked)
while (!roam.street.canEnter) run(roam, 0.1, { walk: roam.street.range > 4 ? 1 : -1 })
roam.street.toggle()
assert.ok(!roam.foot)
run(roam, 1, { gas: true })
assert.ok(roam.player.v > 10)

// The same mouse travel always turns the view by the same angle, and a shot
// lands exactly on the line through the middle of the screen.
{
  const r = walk(),
    s = r.street
  const a = r.foot.a
  for (let i = 0; i < 10; i++) s.turn(0.05, 0)
  const slow = r.foot.a - a
  s.turn(0.5, 0)
  assert.ok(Math.abs(slow - 0.5) < 1e-9 && Math.abs(r.foot.a - a - 1) < 1e-9)
  s.turn(-1, 0)
  for (const [x, y] of [
    [0, 0],
    [0.3, 0.05],
    [-0.4, -0.2],
    [0.1, 0.2],
  ]) {
    s.turn(x, y)
    const e = s.eye(),
      { to } = s.trace(false)
    const ahead = (to.x - e.x) * Math.sin(r.foot.a) - (to.z - e.z) * Math.cos(r.foot.a)
    const aside = (to.x - e.x) * Math.cos(r.foot.a) + (to.z - e.z) * Math.sin(r.foot.a)
    assert.ok(Math.abs(aside) < 1e-6, 'no sideways error')
    assert.ok(Math.abs(to.y - Math.max(0.03, e.y + Math.tan(r.foot.pitch) * ahead)) < 1e-6, 'no height error')
  }
}
{
  const r = walk(),
    o = officer(r, 0, 20),
    e = r.street.eye()
  const on = Math.atan2(o.x - e.x, e.z - o.z)
  r.foot.a = on
  assert.equal(r.street.trace(false).officer, o)
  r.foot.a = on + 0.06
  assert.equal(r.street.trace(false).officer, null, 'the mouse gets no hidden help')
  assert.equal(r.street.trace(true).officer, o, 'keys and touch do')
}
// Q swings the view round at a steady pace. It never jumps.
{
  const r = walk(),
    o = officer(r, 14, -14)
  let last = r.foot.a,
    fastest = 0
  const spot = { x: r.foot.x, z: r.foot.z }
  run(r, 1.6, { lock: true }, () => {
    const step = Math.abs(Math.atan2(Math.sin(r.foot.a - last), Math.cos(r.foot.a - last)))
    fastest = Math.max(fastest, step)
    last = r.foot.a
  })
  assert.ok(fastest <= 3.4 * dt + 1e-9 && fastest > 0.01)
  assert.ok(Math.hypot(r.foot.x - spot.x, r.foot.z - spot.z) < 0.01, 'the player stays put')
  assert.equal(r.street.target, o, 'and ends on the officer')
}
// Twelve rounds, then a 1.5 second magazine change.
{
  const events = []
  const r = walk((e) => events.push(e)),
    s = r.street
  run(r, 0.05, { fire: true })
  assert.ok(!r.free && r.stars === 1 && r.bots.length >= 1, 'a shot starts a pursuit')
  assert.equal(s.rounds, 11)
  s.startReload()
  run(r, RELOAD * 0.5)
  assert.ok(r.foot.load > 0.4 && r.foot.load < 0.6 && s.rounds === 11)
  run(r, RELOAD * 0.5 + 0.02, { fire: true })
  assert.ok(s.rounds >= 11 && events.includes('reload'))
  s.rounds = 1
  s.reload = s.cool = 0
  run(r, 0.02, { fire: true })
  assert.ok(s.rounds === 0 && s.reload > 0, 'an empty magazine is changed at once')
}
// A syringe takes three seconds and fills the bar.
{
  const r = walk(),
    s = r.street
  assert.equal(s.inject(), false, 'not when healthy')
  s.hp = 20
  assert.ok(s.inject() && s.kits === 2 && !s.inject())
  run(r, HEAL * 0.45, { fire: true })
  assert.ok(s.hp < 30 && s.rounds === 12 && r.free && r.foot.heal > 0.4, 'no shooting meanwhile')
  run(r, HEAL * 0.55 + 0.02)
  assert.ok(s.hp === 100 && !s.heal)
  s.kits = 0
  s.hp = 50
  assert.equal(s.inject(), false)
}
// Behind a car the bodywork takes the rounds, in the open the player does.
function siege(cover) {
  const r = walk(),
    s = r.street,
    c = r.player
  Object.assign(r.foot, { x: c.x - 1.6, z: c.z, a: Math.PI / 2 })
  const o = officer(r, 0, 14)
  r.free = false
  r.police.patrol = () => {}
  if (cover) {
    s.cover()
    run(r, 1.2)
    assert.ok(r.foot.crouch > 0.9 && s.covered, 'C goes to the safe side of the car')
  }
  run(r, 9, () => {
    // Hold the officer still so that only the cover differs.
    Object.assign(o, { x: c.x + 12, z: c.z })
    o.delay = Math.min(o.delay, 0.3)
    s.quiet = 0
    return {}
  })
  return s.hp
}
const open = siege(false),
  hidden = siege(true)
assert.ok(hidden === 100 && open < 60, 'cover works: ' + hidden + ' against ' + open)

// The two officers start behind the driver's left and right shoulders.
// Take the front of the car, even if C is pressed before they get out.
{
  const r = new Chase()
  r.traffic.cars.length = 0
  r.street.toggle()
  const s = r.street,
    p = r.foot
  s.cover()
  run(r, 1.2, { aim: true, lock: true }, () => assert.ok(s.open(p)))
  assert.ok(!p.goal && s.officers.length >= 2 && s.covered)
  assert.ok(p.z < r.player.z - 2.7 && p.zoom > 0.9 && p.crouch > 0.95)
  run(r, 0.08, { fire: true, aim: true, lock: true })
  assert.ok(s.rounds === 11 && !s.covered && p.crouch < 0.55)
  run(r, 0.21, { aim: true, lock: true })
  assert.ok(p.crouching && p.crouch > 0.95 && s.covered)
  s.startReload()
  run(r, 0.6, { fire: true, lock: true }, () => assert.ok(s.covered))
  assert.equal(s.rounds, 11)
  Object.assign(s.officers[0], { x: p.x, z: p.z - 7 })
  assert.ok(!s.covered, 'no green cover indicator when flanked')
  s.cover()
  run(r, 0.2)
  assert.ok(!p.crouching && p.crouch < 0.05)
}
// Even holding the trigger returns to cover between shots. A sprint cancels it.
{
  const r = walk(),
    s = r.street
  s.cover()
  run(r, 1)
  let dips = 0,
    wasUp = false
  run(r, 1, { fire: true }, () => {
    if (r.foot.crouch < 0.55) wasUp = true
    if (wasUp && r.foot.crouch > 0.9) {
      dips++
      wasUp = false
    }
  })
  assert.ok(dips >= 3 && s.rounds <= 9)
  run(r, 0.3, { walk: 1, sprint: true })
  assert.ok(!r.foot.crouching && r.foot.crouch < 0.05)
}
// Manual movement takes over immediately, even on the long route around a car.
{
  const r = walk(),
    s = r.street,
    p = r.foot
  officer(r, -14, 0)
  s.cover()
  assert.ok(p.goal.path.length >= 3)
  run(r, 0.1, { strafe: -1 })
  assert.ok(!p.goal && p.crouching)
}

// A shot officer falls over, lies there for two seconds and is gone.
{
  const events = []
  const r = walk((e) => events.push(e)),
    s = r.street,
    o = officer(r, 0, 12)
  r.free = false
  r.police.patrol = () => {}
  o.hp = 1
  const e = s.eye()
  r.foot.a = Math.atan2(o.x - e.x, e.z - o.z)
  run(r, 0.02, { fire: true })
  assert.ok(events.includes('clearUnit') && !s.officers.includes(o) && s.fallen.length === 1)
  const { x, z } = s.fallen[0]
  assert.ok(Math.hypot(x - o.x, z - o.z) < 0.01, 'where he stood')
  run(r, 2.4)
  assert.equal(s.fallen.length, 1)
  run(r, 0.3)
  assert.equal(s.fallen.length, 0)
}
// Buildings stop bullets.
{
  const r = walk(),
    b = city.blocks[0]
  assert.ok(!r.street.clear({ x: b.x - 70, z: b.z }, { x: b.x + 70, z: b.z }))
}
// A gunfight on foot ends either way.
{
  const events = []
  const r = new Chase((e) => events.push(e))
  r.traffic.cars.length = 0
  r.street.toggle()
  run(r, 0.1)
  assert.ok(r.street.officers.length >= 2)
  run(r, 6, { fire: true, lock: true, assist: true })
  assert.ok(events.includes('clearUnit') && r.stars >= 2)

  const lost = new Chase()
  lost.street.toggle()
  run(lost, 40)
  assert.ok(lost.done && lost.ending === 'shot' && lost.street.hp === 0)
  lost.roam()
  assert.ok(lost.street.hp === 100 && !lost.street.officers.length && lost.street.kits === 3)
}
console.log('Parking, exact aim, smooth lock, reload, syringe, cover and gunfight OK')
