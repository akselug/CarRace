import assert from 'node:assert/strict'
import { Course } from '../src/course.js'
import { Race } from '../src/race.js'
import { Chase } from '../src/chase.js'
import { motion, contact, pole, strike, trunk, wall } from '../src/contact.js'

const dt = 1 / 120,
  track = new Course(0)
const car = (state, mass = 1) => ({ ...motion(mass), x: 0, z: 0, a: 0, v: 0, ...state })
// Momentum along the compass axes of a freely moving car.
const momentum = (c) => [
  c.mass * (Math.sin(c.a) * c.v + Math.cos(c.a) * c.kick),
  c.mass * (-Math.cos(c.a) * c.v + Math.sin(c.a) * c.kick),
]

// Whatever the angle or weight, a blow only passes momentum on.
for (const mass of [0.8, 1, 1.35, 2])
  for (const a of [0, 0.4, 1.2, 2, Math.PI]) {
    const p = car({ v: 40 }),
      c = car({ x: 0.7 + Math.sin(a), z: -4, a, v: 5 }, mass)
    let hit
    for (let i = 0; i < 60 && !hit; i++) {
      p.z -= p.v * dt
      hit = contact(p, c)
    }
    const before = momentum(p).map((m, i) => m + momentum(c)[i])
    assert.ok(strike(p, c, hit))
    momentum(p).forEach((m, i) => assert.ok(Math.abs(m + momentum(c)[i] - before[i]) < 1e-6))
  }
// The weight of a struck car is felt: a heavy one takes more speed away.
const ram = (mass) => {
  const p = car({ v: 40 }),
    c = car({ z: -4.85 }, mass)
  const blow = strike(p, c, contact(p, c))
  return { p, c, blow }
}
const light = ram(0.6),
  equal = ram(1),
  heavy = ram(2.5)
assert.ok(light.p.v > equal.p.v && equal.p.v > heavy.p.v)
assert.ok(equal.p.v > 14 && equal.p.v < 21 && equal.c.v > 19, 'equal cars share the speed')
assert.ok(heavy.blow.p > heavy.blow.c * 2.4)

// Side contact ahead of the axle and behind it must induce opposite rotations.
function sideHit(z) {
  const a = car({ v: 25 }),
    b = car({ x: 2.05, z, v: 25, kick: -11 })
  const hit = contact(a, b)
  assert.ok(strike(a, b, hit))
  assert.equal(strike(a, b, contact(a, b)), null, 'one blow is reported once')
  assert.ok(a.kick < 0 && b.kick > -11 && Math.abs(a.kick + b.kick + 11) < 1e-6)
  return a.spin
}
assert.ok(sideHit(-2) < -1 && sideHit(2) > 1)
assert.ok(Math.abs(sideHit(0)) < 1e-6)

// A square hit stops the car, a shallow one turns it along the face.
const square = car({ v: 50 })
assert.ok(wall(square, 0, 1) > 49 && Math.abs(square.v) < 2)
const shallow = car({ v: 50, a: Math.PI / 2 - 0.15 })
wall(shallow, 0, 1)
assert.ok(shallow.v > 42 && Math.abs(shallow.a - Math.PI / 2) < 0.08)
const post = (x) => {
  const c = car({ v: 40 })
  const hit = pole(c, x, -2.5, 0.35)
  return { c, speed: trunk(c, hit) }
}
assert.ok(Math.abs(post(0).c.v) < 2 && post(0).speed > 39)
assert.ok(post(0.95).c.v > 5 && Math.abs(post(0.95).c.spin) > 2, 'one headlight tears the car round')

// On a straight stretch a rival catches the player's rear bumper.
function rear(x) {
  const race = new Race(track)
  race.bots.length = 1
  const p = race.player,
    other = race.bots[0]
  Object.assign(p, { d: 33, x, v: 45 })
  Object.assign(other, { d: 28.1, x: 0, v: 85 })
  for (let i = 0; i < 27; i++) race.step(dt, { gas: true })
  assert.ok(race.impactPoint.forward < -2)
  assert.ok(Math.hypot(p.v, p.kick) > 50 && Math.hypot(other.v, other.kick) < 76)
  assert.equal(race.handling.armor, 500)
  return { p, other }
}
assert.ok(Math.abs(rear(0).p.yaw) < 0.02, 'central rear impact must not pull to one side')
for (const dir of [-1, 1]) {
  const { p } = rear(1.25 * dir)
  // Pushed forward on its left, a car turns to the right.
  assert.ok((p.a - p.yaw) * dir > 0.1, 'a corner hit turns the car round')
}

// A sedan hit at speed leaves its loop, slides, stays put and returns later.
for (const dir of [-1, 1]) {
  const city = new Chase()
  city.roam()
  const sedan = city.traffic.cars.find((c) => Math.abs(c.x - 5.7) < 0.1 && c.z > 170 && c.z < 240)
  const p = city.player
  Object.assign(p, { x: sedan.x + dir * 0.7, z: sedan.z + 7, v: 48 })
  const pace = sedan.v
  for (let i = 0; i < 40; i++) city.step(dt, {})
  assert.ok(sedan.loose && sedan.v > pace + 8 && p.v < 42, 'speed moves from the player to the sedan')
  assert.ok(sedan.dents.length && p.dents.length, 'both cars show it')
  assert.equal(city.handling.armor, 500, 'fighting with other cars costs no armor')
  for (let i = 0; i < 600; i++) city.step(dt, { brake: p.v > 1 })
  assert.ok(Math.abs(sedan.v) < 0.5, 'the wreck stays in the road')
  Object.assign(p, { x: -426, z: -426, v: 0 })
  for (let i = 0; i < 400; i++) city.step(dt, {})
  assert.ok(!sedan.loose && !sedan.dents.length)
}
// Bodies are as big as they look. Two cars that meet corner to corner touch,
// and are never left inside each other.
{
  const outline = (c) => {
    const b = c.a - c.yaw,
      s = Math.sin(b),
      k = Math.cos(b)
    return [-1, 1].flatMap((u) => [-1, 1].map((v) => [c.x + u * k + v * 2.3 * s, c.z + u * s - v * 2.3 * k]))
  }
  const inside = ([x, z], c) => {
    const b = c.a - c.yaw,
      dx = x - c.x,
      dz = z - c.z
    return Math.min(
      1 - Math.abs(dx * Math.cos(b) + dz * Math.sin(b)),
      2.3 - Math.abs(dx * Math.sin(b) - dz * Math.cos(b)),
    )
  }
  const energy = (o) => o.v ** 2 + o.kick ** 2 + o.spin ** 2 / 0.56
  let hits = 0
  for (let n = 0; n < 900; n++) {
    const bearing = n * 1.93
    const c = car({ a: n * 0.7 }),
      p = car({
        x: Math.sin(bearing) * 9 + (n % 7) * 0.3,
        z: -Math.cos(bearing) * 9,
        a: bearing + Math.PI,
        v: 5 + (n % 50),
      })
    for (let i = 0; i < 240; i++) {
      for (const o of [p, c]) {
        o.x += (Math.sin(o.a) * o.v + Math.cos(o.a) * o.kick) * dt
        o.z += (-Math.cos(o.a) * o.v + Math.sin(o.a) * o.kick) * dt
      }
      const hit = contact(p, c)
      if (!hit) continue
      hits++
      assert.ok(Math.abs(Math.hypot(hit.nx, hit.nz) - 1) < 1e-9 && hit.depth > 0 && hit.depth < 1.2)
      p.x += hit.nx * hit.depth
      p.z += hit.nz * hit.depth
      const before = energy(p) + energy(c)
      strike(p, c, hit)
      // yielding() may add a little spin at the rear quarter, nothing else may.
      if (!p.snap && !c.snap) assert.ok(energy(p) + energy(c) <= before + 1e-6, 'a crash never creates speed')
      const left = Math.max(...outline(p).map((q) => inside(q, c)), ...outline(c).map((q) => inside(q, p)))
      assert.ok(left < 0.1, 'overlap ' + left.toFixed(2))
    }
  }
  assert.ok(hits > 500)
}
// How far a car turns after a blow from the player, in radians.
function shove(player, other, input = {}) {
  const city = new Chase()
  city.roam()
  city.traffic.cars.length = 1
  const c = city.traffic.cars[0],
    p = city.player
  Object.assign(p, { x: 3.8, z: 150, a: 0, v: 0 }, player)
  Object.assign(c, { a: 0, v: 0, loose: 0.001 }, other, { x: 3.8 + other.x, z: 150 + other.z })
  let turned = 0,
    rocked = 0,
    last = c.a
  for (let i = 0; i < 300; i++) {
    city.step(dt, i < 70 ? input : {})
    const now = c.a - c.yaw
    turned += Math.atan2(Math.sin(now - last), Math.cos(now - last))
    last = now
    rocked = Math.max(rocked, Math.abs(c.nod), Math.abs(c.tilt))
  }
  return { turned, rocked }
}
const central = shove({ v: 33 }, { x: 0, z: -9, v: 16 })
assert.ok(Math.abs(central.turned) < 0.05 && central.rocked > 0.03, 'a square blow only rocks a car')
assert.ok(shove({ v: 33 }, { x: 1.3, z: -9, v: 16 }).turned > 0.25, 'one corner of the bumper turns it')
assert.ok(shove({ v: 22 }, { x: -1.7, z: -8, a: Math.PI / 2 }).turned < -1.2, 'a hit rear wheel spins it')
const nudge = shove({ v: 34, a: 0.1 }, { x: 2.5, z: -4.3, v: 32 }, { gas: true, turn: 0.35 })
assert.ok(Math.abs(nudge.turned) > 0.6, 'a push on the rear quarter takes the tail away')
// A blow from behind shakes the player, but the car stays in the player's hands.
for (const [name, v, faster, x, z, a] of [
  ['corner', 45, 25, 1.3, 5.3, 0],
  ['quarter', 45, 12, 2.8, 4, -0.3],
  ['quarter at speed', 65, 12, 2.8, 4, -0.3],
])
  for (const side of [-1, 1]) {
    const city = new Chase()
    city.roam()
    city.traffic.cars.length = 1
    const p = city.player,
      c = city.traffic.cars[0]
    Object.assign(p, { x: 0, z: 200, a: 0, v })
    Object.assign(c, { mass: 1.35, x: side * x, z: 200 + z, a: side * a, v: v + faster, loose: 0.001 })
    let most = 0,
      late = 0,
      struck = false
    for (let i = 0; i < 200; i++) {
      const body = Math.atan2(Math.sin(p.a - p.yaw), Math.cos(p.a - p.yaw))
      // The driver needs a quarter of a second to react.
      city.step(dt, { gas: true, turn: i < 30 ? 0 : Math.max(-1, Math.min(1, -body * 2.5)) })
      struck ||= !!p.struck
      most = Math.max(most, Math.abs(body))
      if (i > 170) late = Math.max(late, Math.abs(p.yaw))
    }
    assert.ok(struck && most > 0.17, name + ' is felt: ' + most.toFixed(2))
    assert.ok(most < 0.75 && late < 0.25, name + ' is caught: ' + most.toFixed(2) + ' ' + late.toFixed(2))
  }
// Doors that rub cost the faster car speed and drag the slower one along.
{
  const p = car({ v: 40, kick: 4 }),
    c = car({ x: 2.05, v: 20 })
  strike(p, c, contact(p, c))
  assert.ok(p.v < 39.5 && c.v > 20.5)
}
// A rival leaves its line after a hard blow and finds back to the road.
{
  const race = new Race(track)
  race.bots.length = 1
  const [b] = race.bots
  Object.assign(race.player, { d: 33, x: 1.2, v: 80 })
  Object.assign(b, { d: 42, x: 0, v: 50 })
  let free = 0,
    most = 0
  for (let i = 0; i < 120 * 14; i++) {
    race.step(dt, i < 90 ? { gas: true } : { brake: race.player.v > 1 })
    if (!b.rail) free++
    most = Math.max(most, Math.abs(Math.atan2(Math.sin(b.a - b.yaw), Math.cos(b.a - b.yaw))))
    assert.ok(Math.abs(b.x) < track.edge)
  }
  assert.ok(free > 60 && most > 0.5, 'it slides')
  assert.ok(b.rail && b.v > 40, 'and races on')
}
console.log('Momentum, weight, spin, exact bodies, rubbing, walls, poles and wrecked traffic OK')
