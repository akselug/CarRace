import { motion } from './contact.js'
import { clamp, damp } from './util.js'
import { angle, bearing, distance } from './layout.js'

// Every car in the city can be driven. tune scales engine and top speed.
export const kinds = {
  apex: { armor: 500, tune: 1, mass: 1 },
  sedan: { armor: 300, tune: 0.86, mass: 1.1 },
  cruiser: { armor: 420, tune: 0.97, mass: 1.35 },
}
export const FAR = 1e5
const REACH = 3.9
const BOARD = 0.55
const GIVE_UP = 5.2
// People left behind chase the thief for a moment and are then taken away.
const LINGER = 5
const offset = (p, right, ahead) => ({
  x: p.x + Math.cos(p.a) * right + Math.sin(p.a) * ahead,
  z: p.z + Math.sin(p.a) * right - Math.cos(p.a) * ahead,
})

export class Theft {
  constructor(street) {
    this.s = street
    this.jack = null
    this.citizens = []
  }
  get r() {
    return this.s.r
  }
  reset() {
    this.release()
    this.citizens = []
  }
  kind(c) {
    return this.r.bots.includes(c) ? 'cruiser' : 'sedan'
  }
  // Who is behind the wheel, or null for an empty car.
  who(c) {
    if (this.kind(c) === 'cruiser')
      return c.readyAt > this.r.time || this.s.officers.some((o) => o.car === c) ? null : 'cop'
    if (c.empty) return null
    return (c.who ??= this.s.rng() < 0.5 ? 'man' : 'woman')
  }
  // The car the player would get into: their own or the nearest other one.
  get choice() {
    const { r, s } = this,
      p = r.foot
    if (!p) return null
    let best = s.canEnter ? r.player : null,
      near = best ? s.range - 0.6 : REACH
    for (const c of [...r.bots, ...r.traffic.cars]) {
      const d = distance(c, p)
      if (d < near && !c.wreck && !c.gone && Math.abs(c.v) < 7 && s.clear(p, c, 0.12)) {
        near = d
        best = c
      }
    }
    return best
  }
  door(c, side, out = 1.62) {
    return offset({ x: c.x, z: c.z, a: c.a - c.yaw }, side * out, 0.1)
  }
  begin(c) {
    const { r, s } = this,
      p = r.foot
    if (s.heal) return
    // The driver's door is on the left. Use the other one when it is blocked.
    const near = [-1, 1].filter((side) => s.open(this.door(c, side)))
    if (!near.length) {
      r.emit('blocked')
      return
    }
    const who = this.who(c)
    p.crouching = false
    p.goal = null
    s.reload = 0
    this.jack = {
      car: c,
      side: near[0],
      who,
      t: 0,
      grip: 0,
      tug: 0,
      pulse: 0.75,
      phase: who ? 'pull' : 'board',
      strength: who === 'cop' ? 1 : 0.35 + s.rng() * 0.35,
      npc: who && {
        kind: who,
        v: 0,
        stride: 0,
        flash: 0,
        crouch: 0.75,
        hit: 0,
        struggle: 1,
        x: c.x,
        z: c.z,
        a: 0,
      },
    }
    r.emit(who ? 'jack' : 'open')
  }
  // Every press of the key is one more pull.
  tug() {
    const j = this.jack
    if (j?.phase !== 'pull') return
    j.grip += 0.12
    j.tug = 1
  }
  release() {
    if (this.jack) this.jack.car.held = 0
    this.jack = null
  }
  step(dt, input) {
    const { r, s } = this,
      j = this.jack,
      p = r.foot,
      c = j.car
    if (c.wreck || c.gone || s.hp <= 0) {
      this.release()
      return
    }
    j.t += dt
    j.tug = Math.max(0, j.tug - dt * 5)
    const door = this.door(c, j.side)
    p.x = damp(p.x, door.x, 13, dt)
    p.z = damp(p.z, door.z, 13, dt)
    p.v = 0
    p.crouch = damp(p.crouch, 0, 13, dt)
    // The camera swings to the side so that both people can be seen.
    p.face = bearing(p, c)
    p.a = angle(p.a + clamp(angle(p.face - 0.85 - p.a), -4.5 * dt, 4.5 * dt))
    p.pitch = damp(p.pitch, -0.12, 6, dt)
    if (j.phase === 'pull') {
      // The driver hangs on and tries to pull away.
      j.grip += dt * (0.6 - 0.34 * j.strength)
      j.pulse -= dt
      if (j.pulse < 0) {
        j.pulse = 0.75
        j.grip = Math.max(0, j.grip - 0.13 * j.strength)
        j.jerk = 1
      }
      j.jerk = Math.max(0, (j.jerk || 0) - dt * 3)
      c.held = 0.25
      const seat = this.door(c, j.side, 0.45 + 0.95 * clamp(j.grip, 0, 1))
      Object.assign(j.npc, seat, { a: bearing(seat, p), t: j.t })
      p.pull = 0.6 + 0.4 * j.tug
      if (j.t > 0.3 && input.walk < -0.4) this.release()
      else if (j.grip >= 1) this.out()
      else if (j.t > GIVE_UP) this.escape()
    } else {
      p.pull = 0.25
      if (j.t > BOARD) this.board()
    }
    if (!this.jack) {
      p.pull = 0
      p.face = null
    }
  }
  // On the ground first, then up again and furious.
  out() {
    const { r, s } = this,
      j = this.jack,
      c = j.car
    c.empty = true
    if (j.who === 'cop') c.readyAt = r.time + 60
    // Beside the player, never between them and the camera.
    const spots = [1.8, 2.3, 3].flatMap((w) =>
      [2.3 * j.side, -2.3 * j.side, 3.2, -3.2].map((ahead) =>
        offset({ x: c.x, z: c.z, a: c.a - c.yaw }, j.side * w, ahead),
      ),
    )
    const at = spots.find((q) => s.open(q)) || this.door(c, j.side)
    this.citizens.push({
      ...at,
      kind: j.who,
      a: bearing(at, r.foot),
      v: 0,
      stride: 0,
      flash: 0,
      crouch: 0,
      hit: 0,
      punch: 0,
      hp: j.who === 'cop' ? 3 : 2,
      down: 0.75,
      delay: 0.5,
      leaving: null,
    })
    if (this.citizens.length > 4) this.citizens.shift()
    j.phase = 'board'
    j.t = -0.35
    j.npc = null
    r.emit('pulled')
  }
  // They got away. A crew jumps out instead of driving off.
  escape() {
    const { r, s } = this,
      c = this.jack.car
    this.release()
    s.wound(4)
    if (r.bots.includes(c)) s.deploy(c)
    else c.panic = 6
    r.emit('escapedYou')
  }
  board() {
    const { r } = this,
      c = this.jack.car,
      p = r.player
    const kind = this.kind(c),
      spec = kinds[kind]
    const left = kind === 'cruiser' ? c.hp / 220 : 1 - 0.8 * c.wear
    this.release()
    // The player only ever owns one car. The old one is gone from here on.
    Object.assign(p, motion(spec.mass), {
      kind,
      tune: spec.tune,
      x: c.x,
      z: c.z,
      a: angle(c.a - c.yaw),
      v: 0,
      side: 0,
      roll: 0,
      paint: c.paint || 0,
      wear: c.wear,
      dents: [...c.dents],
      dead: false,
      gone: false,
      flash: 0,
    })
    r.scrap = 0
    r.handling.fit(spec.armor, clamp(left, 0.25, 1))
    if (kind === 'cruiser') r.bots.splice(r.bots.indexOf(c), 1)
    else r.traffic.take(c)
    if (!r.free) r.heat += 2.5
    this.s.enter()
  }
  // People who lost their car. They run after the player and hit, crews shoot.
  update(dt) {
    const { r, s } = this
    for (const o of this.citizens) {
      const p = r.foot || r.player,
        d = distance(o, p)
      if (o.leaving === null && (!r.foot || d > 38)) o.leaving = LINGER
      if (o.leaving !== null) o.leaving -= dt
      o.flash = Math.max(0, o.flash - dt)
      o.hit = Math.max(0, o.hit - dt)
      o.punch = Math.max(0, o.punch - dt)
      o.down = Math.max(0, o.down - dt)
      o.a = bearing(o, p)
      o.v = 0
      if (o.down) continue
      o.delay -= dt
      const armed = o.kind === 'cop'
      const stop = armed ? 8 : r.foot ? 1.05 : 2.6
      const pace = d > stop ? 5.6 : 0
      if (pace) s.move(o, Math.sin(o.a) * pace, -Math.cos(o.a) * pace, dt)
      if (o.delay > 0 || o.hit) continue
      if (armed && d < 40 && s.clear(o, p)) {
        o.delay = 1.3 + s.rng() * 0.5
        const hits = s.rng() < 0.72
        const at = hits ? { x: p.x, z: p.z } : offset({ ...p, a: o.a }, 1.7, 1)
        s.shot(o, { ...at, y: 1.1 }, true)
        if (hits && r.foot) s.wound(8)
        else if (hits) r.handling.wear(r, 5)
      } else if (!armed && r.foot && d < 1.4) {
        o.delay = 0.85
        o.punch = 0.32
        s.wound(6, true)
        r.emit('punch')
      }
    }
    this.citizens = this.citizens.filter((o) => o.leaving === null || o.leaving > 0)
  }
}
