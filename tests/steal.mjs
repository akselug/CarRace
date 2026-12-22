import assert from 'node:assert/strict'
import { Chase } from '../src/chase.js'

const dt = 1 / 120
function run(r, seconds, input = {}, watch = () => {}) {
  for (let i = 0; i < Math.round(seconds * 120) && !r.done; i++) {
    r.step(dt, typeof input === 'function' ? input(r) : input)
    assert.ok(Number.isFinite(r.player.x + r.player.v + r.street.hp))
    watch(r)
  }
  return r
}
// On foot beside a sedan that has stopped, with nobody else around.
function beside(emit) {
  const r = new Chase(emit)
  r.roam()
  r.street.toggle()
  const c = r.traffic.cars.find((c) => Math.abs(c.x - 5.7) < 0.1 && c.z > 100 && c.z < 300)
  Object.assign(r.player, { x: 300, z: 300 })
  Object.assign(r.foot, { x: c.x - 2, z: c.z })
  c.v = 0
  return { r, c, s: r.street, theft: r.street.theft }
}
let beat = 0
const mash = (r) => {
  if (r.street.theft.jack && ++beat % 24 === 0) r.street.toggle()
  return {}
}

// The driver is hauled out, gets up, hits back, and is gone five seconds after
// the player drives off.
{
  const events = []
  const { r, c, s, theft } = beside((e) => events.push(e))
  assert.equal(theft.choice, c)
  s.toggle()
  assert.ok(theft.jack.phase === 'pull' && ['man', 'woman'].includes(theft.jack.who))
  const start = theft.jack.npc
  run(r, 0.4)
  assert.ok(theft.jack && theft.jack.grip > 0.05 && theft.jack.grip < 0.6, 'it is a struggle')
  assert.ok(Math.abs(c.v) < 3 && r.foot.pull > 0 && start.struggle)
  run(
    r,
    5,
    (r) => (theft.citizens.length ? {} : mash(r)),
    () => {},
  )
  assert.ok(events.includes('pulled') && events.includes('enter') && !r.foot)
  assert.equal(r.player.kind, 'sedan')
  assert.equal(r.handling.full, 300)
  assert.ok(c.gone && !s.vehicles.includes(c), 'there is only one of it')
}
{
  const { r, s, theft } = beside()
  s.toggle()
  for (let i = 0; i < 12; i++) theft.tug()
  run(r, 0.05)
  assert.equal(theft.citizens.length, 1)
  run(r, 1)
  assert.ok(!r.foot)
  run(r, 4.3)
  assert.equal(theft.citizens.length, 1, 'still running after the car')
  run(r, 1)
  assert.equal(theft.citizens.length, 0, 'gone after five seconds')
  run(r, 2, { gas: true })
  assert.ok(r.player.v > 12, 'the sedan drives')
}
// Someone who stays to fight gets hit, and can lose.
{
  const events = []
  const { r, s, theft } = beside((e) => events.push(e))
  s.toggle()
  for (let i = 0; i < 12; i++) theft.tug()
  run(r, 0.05)
  theft.release()
  run(r, 5)
  assert.ok(events.includes('punch') && s.hp < 90 && r.foot)
  s.hp = 5
  run(r, 4)
  assert.equal(r.ending, 'beaten')
  s.wound(1)
  assert.ok(!s.beaten, 'a bullet after the punch counts as shot')
}
// Too slow, or no strength left: the driver gets away.
{
  const events = []
  const { r, c, s, theft } = beside((e) => events.push(e))
  s.toggle()
  theft.jack.strength = 1.6
  run(r, 5.4)
  assert.ok(events.includes('escapedYou') && !theft.jack && r.foot && c.panic > 0)
  run(r, 2.5)
  assert.ok(c.v > 8, 'and speeds off')
}
// Police cars too. An empty one takes a moment, a manned one a fight.
for (const manned of [true, false]) {
  const events = []
  const r = new Chase((e) => events.push(e))
  r.traffic.cars.length = 0
  r.bots = r.bots.slice(0, 1)
  r.police.reinforce = () => {}
  const c = r.bots[0]
  r.street.toggle()
  Object.assign(c, { x: 3, z: 150, a: 0, v: 0, hp: 180, readyAt: manned ? 0 : 99 })
  Object.assign(r.foot, { x: 1, z: 150 })
  r.street.deploy = () => {}
  const t = r.street.theft
  assert.equal(t.choice, c)
  r.street.toggle()
  assert.equal(t.jack.who, manned ? 'cop' : null)
  if (manned) for (let i = 0; i < 12; i++) t.tug()
  run(r, 1.2)
  assert.ok(!r.foot && r.player.kind === 'cruiser' && r.handling.full === 420 && !r.bots.includes(c))
  assert.ok(r.player.mass > 1.3 && r.handling.shape < 0.85, 'its damage comes with it')
  assert.equal(t.citizens.length, manned ? 1 : 0)
}
// One blow that destroys a healthy car is fatal. A worn car dies alone.
{
  const fresh = new Chase()
  fresh.handling.wear(fresh, 600)
  assert.ok(fresh.wrecked && !fresh.player.dead)

  const events = []
  const r = new Chase((e) => events.push(e))
  r.roam()
  r.traffic.cars.length = 0
  Object.assign(r.player, { x: 12, z: 238, a: Math.PI / 2, v: 34 })
  r.handling.armor = 10
  run(r, 0.4)
  assert.ok(r.player.dead && !r.wrecked && !r.done && r.street.hp === 100, 'only the car died')
  run(r, 2, { gas: true, boost: true })
  assert.ok(Math.abs(r.player.v) < 1, 'it will not start again')
  r.street.toggle()
  assert.ok(r.foot && !r.street.canEnter)
  run(r, 2.4)
  assert.ok(r.player.gone && events.includes('boom') && !r.street.vehicles.length, 'and is cleared away')
  run(r, 1, { walk: 1 })
  assert.equal(r.street.theft.choice, null)
  r.roam()
  assert.ok(!r.player.gone && !r.foot && r.player.kind === 'apex' && r.handling.armor === 500)
  run(r, 1, { gas: true })
  assert.ok(r.player.v > 8 && r.handling.armor === 500, 'on open road')
}
// Shooting from the driver's seat, with the mouse and without.
{
  const r = new Chase()
  r.traffic.cars.length = 0
  r.bots = r.bots.slice(0, 1)
  r.police.patrol = () => {}
  const c = r.bots[0],
    p = r.player
  Object.assign(p, { x: 0, z: 200, a: 0, v: 20 })
  Object.assign(c, { x: 2, z: 170, a: 0, v: 20 })
  const hp = c.hp
  run(r, dt, { fire: true })
  assert.ok(c.hp < hp && r.street.rounds === 11 && r.street.shots.length === 1)
  run(r, 0.3)
  const eye = { x: p.x, y: 4, z: p.z + 8 }
  const ray = (x, z) => ({
    ...eye,
    d: 8,
    a: Math.atan2(x - eye.x, eye.z - z),
    pitch: -Math.atan2(3.2, Math.hypot(x - eye.x, z - eye.z)),
  })
  const before = c.hp
  run(r, dt, { fire: true, ray: ray(-9, 170) })
  assert.equal(c.hp, before, 'the mouse decides, not the game')
  run(r, 0.3)
  run(r, dt, { fire: true, ray: ray(c.x, c.z) })
  assert.ok(c.hp < before)
  run(r, 5, { fire: true })
  assert.ok(r.street.rounds < 12, 'and it reloads by itself')
}
// A stolen car is replaced later, out of sight.
{
  const { r, c, theft } = beside()
  c.empty = true
  r.street.toggle()
  assert.equal(theft.jack.phase, 'board')
  run(r, 0.7)
  assert.ok(c.gone)
  Object.assign(r.player, { x: -500, z: -426, v: 0 })
  run(r, 21)
  assert.ok(!c.gone && !c.empty && Math.abs(c.x) < 600)
}
console.log('Hauling drivers out, punches, police cars, dead cars and shooting while driving OK')
