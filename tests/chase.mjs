import assert from 'node:assert/strict'
import { Chase, city, clear, LIMIT } from '../src/chase.js'
import { contact } from '../src/contact.js'

const dt = 1 / 120
function run(r, seconds, control = () => ({}), watch = () => {}) {
  for (let n = 0; n < Math.round(seconds / dt) && !r.done; n++) {
    r.step(dt, control(r))
    assert.ok(Math.max(Math.abs(r.player.x), Math.abs(r.player.z)) < LIMIT)
    assert.ok(r.bots.length <= 9 && r.nitro >= 0 && r.nitro <= 100)
    assert.ok(Number.isFinite(r.player.x + r.player.v + r.player.a))
    watch(r)
  }
  return r
}
const free = (state) => {
  const r = new Chase()
  r.roam()
  r.traffic.cars.length = 0
  Object.assign(r.player, state)
  return r
}
// Position of a car as seen from the driver's seat.
const seenFrom = (p, c) => {
  const f = Math.sin(p.a),
    g = -Math.cos(p.a)
  return { ahead: (c.x - p.x) * f + (c.z - p.z) * g, across: -(c.x - p.x) * g + (c.z - p.z) * f }
}
const holdLane = ({ player: p }) => ({
  gas: true,
  turn: Math.max(-1, Math.min(1, -4 * (p.a + (p.x - 3.8) * 0.022))),
})

assert.equal(city.nodes.length, 81)
assert.ok(clear({ x: 0, z: -560 }, { x: 0, z: 560 }))
const block = city.blocks[0]
assert.ok(!clear({ x: block.x, z: block.z - 80 }, { x: block.x, z: block.z + 80 }))
const turned = (v) => run(free({ x: 0, z: 0, v }), 0.4, () => ({ turn: 1, gas: true })).player.a
assert.ok(turned(22) > 1.5 * turned(55), 'fast entries should need wider turns')

// Buildings and lamp posts stop the car. Full speed is fatal.
const slam = (v) => run(free({ x: 12, z: 238, a: Math.PI / 2, v }), 0.35, () => ({}))
assert.ok(Math.abs(slam(24).player.v) < 2 && slam(24).handling.armor > 480)
assert.ok(slam(90).wrecked && run(slam(90), 2.2).ending === 'wrecked')
{
  const lamp = city.posts.find((o) => o.kind === 'lamp' && clear({ x: o.x, z: o.z + 12 }, o, 1))
  const r = run(free({ x: lamp.x, z: lamp.z + 10, a: 0, v: 36 }), 0.4)
  assert.ok(Math.abs(r.player.v) < 3 && r.handling.armor < 480, 'a lamp post is solid')
}

// Standing still ends in an arrest or worse, never in an escape.
const parked = run(new Chase(), 20)
assert.ok(parked.done && !parked.escaped && parked.time < 14)

// Patrol cars overtake, get in front and take the player's lane.
{
  const r = new Chase()
  r.traffic.cars.length = 0
  let cut = 0,
    flank = 0,
    behind = 0,
    n = 0
  run(r, 25, holdLane, () => {
    n++
    const near = r.bots.map((c) => seenFrom(r.player, c)).filter((s) => Math.abs(s.ahead) < 45)
    if (near.some((s) => s.ahead > 4 && Math.abs(s.across) < 3)) cut++
    if (near.some((s) => Math.abs(s.ahead) < 6 && Math.abs(s.across) < 9)) flank++
    if (near.length > 1 && near.every((s) => s.ahead < -4 && Math.abs(s.across) < 3)) behind++
  })
  assert.ok(cut / n > 0.12, 'police must block the lane ahead: ' + (cut / n).toFixed(2))
  assert.ok(flank / n > 0.08, 'police must come alongside: ' + (flank / n).toFixed(2))
  assert.ok(behind / n < 0.3, 'police must not queue up behind: ' + (behind / n).toFixed(2))
}

// A roadblock rolls back and forth to stay in the way.
{
  const r = new Chase()
  r.traffic.cars.length = 0
  r.bots = r.bots.slice(0, 1)
  const c = r.bots[0]
  const post = { x: 3, z: 120 }
  Object.assign(c, { x: 3, z: 120, a: Math.PI / 2, v: 0, role: 'block', post, until: 99, share: 0, brain: 0 })
  r.blockAt = 99
  r.police.wait = 99
  const reach = { min: Infinity, max: -Infinity }
  let forward = false,
    back = false
  for (const lane of [-7, 7, -7]) {
    for (let i = 0; i < 180; i++) {
      Object.assign(r.player, { x: lane, z: 180, a: 0, v: 20 })
      r.step(dt, {})
      reach.min = Math.min(reach.min, c.x)
      reach.max = Math.max(reach.max, c.x)
      forward ||= c.v > 2
      back ||= c.v < -2
    }
    assert.ok(Math.abs(c.x - lane) < 3, 'the block follows the lane, ' + c.x.toFixed(1) + ' for ' + lane)
  }
  assert.ok(forward && back && reach.max - reach.min > 8)
}

// Crews shoot at the car, and the car wears out.
{
  const events = []
  const r = new Chase((e) => events.push(e))
  r.traffic.cars.length = 0
  r.heat = 40
  run(r, 25, holdLane)
  assert.ok(events.includes('returnFire') && events.includes('bullet'), 'police fire from their cars')
  assert.ok(r.handling.armor < 490 && r.player.dents.length > 0)
}
// Driving straight on is not a way out, whichever dice are rolled.
const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647
for (let seed = 1; seed <= 8; seed++) {
  const r = new Chase()
  r.rng = seeded(seed * 97)
  run(r, 45, holdLane)
  assert.notEqual(r.ending, 'escaped')
}
// Losing them is: stay out of sight long enough. Hitting them hard also works.
{
  const r = new Chase()
  r.traffic.cars.length = 0
  r.bots = r.bots.slice(0, 1)
  Object.assign(r.player, { x: 426, z: 426, v: 0 })
  Object.assign(r.bots[0], { x: -426, z: -426, v: 0 })
  r.last = { ...r.player, x: -426, z: -300 }
  r.seen = false
  run(r, r.timeout + 0.5)
  assert.ok(r.escaped && r.score > 700)
  r.roam()
  run(r, 2, () => ({ brake: 1 }))
  assert.ok(r.player.v < 0 && !r.bots.length && r.stars === 0)

  const ram = new Chase()
  ram.traffic.cars.length = 0
  const c = ram.bots[0]
  ram.police.hurt(c, 90, true)
  assert.ok(c.wreck && ram.downed === 1)
  run(ram, 1)
  assert.ok(!c.seen && !ram.police.active.includes(c))
}
// Packages raise the wanted level, mend the car and hold a syringe.
{
  const levels = []
  const heat = new Chase((e, v) => e === 'stars' && levels.push(v))
  heat.traffic.cars.length = 0
  heat.street.kits = 0
  for (let i = 0; i < 4; i++) {
    heat.handling.armor = 100
    Object.assign(heat.packages[i], { x: heat.player.x, z: heat.player.z })
    run(heat, dt, holdLane)
    assert.ok(heat.handling.armor >= 295)
    heat.bust = 0
  }
  assert.equal(heat.collected, 4)
  assert.deepEqual(levels, [2, 3, 4, 5])
  assert.equal(heat.street.kits, 3)
}
// Cars never end up inside each other, whatever the angle.
for (const degrees of [0, 30, 60, 90, 120, 150, 180]) {
  const r = new Chase()
  r.roam()
  const sedan = r.traffic.cars.find((c) => Math.abs(c.x - 5.7) < 0.1 && c.z > 170 && c.z < 240)
  const a = (degrees * Math.PI) / 180,
    { x, z } = sedan
  Object.assign(r.player, { x: x - 9 * Math.sin(a), z: z + 9 * Math.cos(a) - 1.5, v: 45, a })
  for (let i = 0; i < 40; i++) {
    r.step(dt, { gas: true })
    const overlap = contact(r.player, sedan)
    assert.ok(!overlap || overlap.depth < 0.12, degrees + ' deg: ' + overlap?.depth)
  }
  assert.ok(sedan.loose, degrees + ' deg')
}
console.log('City, crashes, cut-ins, moving roadblocks, gunfire, arrest, escape and heat levels OK')
