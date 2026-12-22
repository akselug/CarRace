import { contact, loosen, motion, pole, recover, scar, strike, trunk, wall } from './contact.js'
import { LapTimer } from './laps.js'
import { ARMOR, Handling } from './handling.js'
import { follow, official } from './online.js'
import { clamp, damp } from './util.js'

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
// d runs along the road, x across it. a is the heading measured from the road.
const makeDriver = (d, x) => ({
  d,
  x,
  a: 0,
  v: 0,
  side: 0,
  air: 0,
  vy: 0,
  pitch: 0,
  ...motion(),
  roll: 0,
  done: false,
  boost: false,
  brake: false,
})
const rows = [-3.4, 3.4, -3.4, 3.4, 3.4, -3.4]
const grid = rows.map((x, i) => [i < 5 ? -6 - 11 * Math.floor(i / 2) - (i % 2) * 2 : -29, x])
const pace = [0, -5, -2, -8, -11, -9]
export class Race {
  // crew is the starting order of an online race: { cars, me, host }. Every
  // browser drives its own car, the host also drives the computer's.
  constructor(tr, onEvent = () => {}, reference = null, crew = null) {
    this.tr = tr
    this.emit = onEvent
    this.time = 0
    this.crew = crew
    this.result = 0
    const seats = crew ? crew.cars : rows.map((_, i) => ({ id: i, bot: i < 5 }))
    const mine = crew ? seats.findIndex((c) => c.id === crew.me) : 5
    this.me = seats[mine]
    this.player = { ...makeDriver(...grid[mine]), driver: true }
    this.bots = seats
      .map((seat, i) => ({
        ...makeDriver(...grid[i]),
        ...seat,
        rail: !!seat.bot,
        bot: !!seat.bot,
        remote: !!crew && !(crew.host && seat.bot),
        human: !seat.bot,
        slot: i < mine ? i : i - 1,
        stun: 0,
        result: 0,
        skill: i,
        pace: pace[i] + (tr.pace || 75 + tr.id * 2.5) - 3,
        base: grid[i][1],
      }))
      .filter((_, i) => i !== mine)
    this.nitro = 58
    this.rank = 6
    this.lap = 1
    this.hit = 0
    this.shake = 0
    this.drift = 0
    this.airtime = 0
    this.slip = false
    this.handling = new Handling()
    this.perfects = 0
    this.timer = new LapTimer(tr, reference)
    this.impactSide = 0
    this.impactStrength = 0
    this.overtakes = 0
    this.wallDrag = 0
    this.totalDrift = 0
    this.boostLock = false
    this.wrecked = false
    this.wrong = 0
    this.stuck = 0
    this.slowmo = 0
    this.clashes = []
    this.grinding = null
    this.grade = 0
    for (const p of tr.pickups) p.timer = 0
  }
  // advance is the speed along the road's centre line. Rivals follow the road,
  // so theirs is derived from their lane.
  elevation(car, dt, advance = null) {
    const { tr } = this
    // Catch the lip only from the start of the ramp, never by crossing its side.
    const old = tr.rampHeight(car.d, car.x)
    if (!old) car.onRamp = false
    // Do not enter a ramp sideways through its high end.
    if (old > 0.34 && !car.onRamp && car.air < old - 0.12) {
      const ramp = tr.ramps.find((r) => Math.abs(tr.gap(car.d, r.d)) < 16.01)
      if (ramp) {
        const dir = Math.sign(car.x - ramp.x) || 1
        car.x = ramp.x + dir * 2.69
        car.side = dir * 0.6
      }
    }
    if (old > 0 && old < 0.34 && car.air < 0.34) car.onRamp = true
    car.d += advance === null ? tr.advance(car, dt) : advance * dt
    const floor = car.onRamp ? tr.rampHeight(car.d, car.x) : 0
    if (car.onRamp && old > 2 && floor === 0 && car.v > 15 && car.air <= old + 0.05) {
      car.vy = car.v * 0.153 + 1.8
      if (car === this.player) {
        this.launched = true
        this.emit('jump')
      }
    }
    car.vy -= 19.6 * dt
    car.air += car.vy * dt
    const flying = car.air > floor + 0.002
    if (!flying) {
      if (car === this.player && car.vy < -4) {
        this.handling.springSpeed = -Math.min(2.4, -car.vy * 0.16)
        this.shake = 0.19
        if (this.launched) {
          this.emit('land', this.airtime)
          this.nitro = Math.min(100, this.nitro + 13)
          this.launched = false
        }
        this.airtime = 0
      }
      car.vy = 0
      car.air = floor
    } else if (car === this.player) this.airtime += dt
    if (!flying && car === this.player) this.airtime = 0
    car.pitch = damp(
      car.pitch,
      flying ? clamp(car.vy * 0.018, -0.15, 0.21) : floor > 0.01 ? 0.138 : 0,
      12,
      dt,
    )
  }
  rivals(dt) {
    const { player: p, tr } = this
    const hold = 57 * tr.ground.grip
    // Computer drivers stay near the people, wherever those are.
    const people = this.bots.filter((b) => b.human && !b.done)
    if (!p.done || !people.length) people.push(p)
    const middle = people.reduce((sum, c) => sum + c.d, 0) / people.length
    for (const [n, b] of this.bots.entries()) {
      if (b.remote) {
        recover(b, dt, 0, !b.rail)
        follow(b, dt, tr)
        continue
      }
      const i = b.skill
      if (b.rail) recover(b, dt)
      else this.stray(b, dt)
      b.stun = Math.max(0, b.stun - dt)
      if (!b.rail) {
        this.finished(b)
        this.apart(n, b)
        continue
      }
      const a = tr.sample(b.d + Math.max(17, b.v * 0.56))
      const corner = tr.sample(b.d + b.v * 0.98)
      const upcoming = Math.max(Math.abs(a.curve), Math.abs(corner.curve) * 0.84)
      const push = clamp((middle - b.d) * 0.036, -15, 5.2)
      // Rivals obey the same tyres as you do and have to slow for the bend.
      const limit = Math.sqrt((hold * (1.16 - i * 0.035)) / Math.max(upcoming, 0.0004)) + push * 0.5
      const pace = Math.min(b.pace + push + 1.4, limit)
      b.boost = upcoming < 0.005 && b.v > 41 && (push > 2 || Math.cos(b.d * 0.019 + i * 4) > 0.78)
      let target = pace + (b.boost ? 11 : 0)
      const line = clamp(a.curve * 510, -6.5, 6.5) - clamp(corner.curve * 189, -2, 2)
      let dest = b.base * 0.67 + Math.sin(b.d * 0.009 + i * 1.72) * 1.44 + line * (1 - i * 0.1)
      if (b.boost) dest *= 0.77
      for (const other of [...this.bots, p]) {
        if (other === b) continue
        const gap = tr.gap(other.d, b.d)
        const closing = Math.max(0, b.v - other.v * Math.cos(other.a))
        const near = Math.abs(other.x - b.x)
        if (gap > 0 && gap < 19 + closing * 1.5 && near < 3.3) {
          const free = other.x > 5 ? -1 : other.x < -5 ? 1 : b.x > other.x ? 1 : -1
          dest = closing > 14 ? other.x + free * 5 : dest + free * 3.6
          // Lift off if the way round is not open yet.
          if (closing > 14 && near < 2.5) target = Math.min(target, other.v + Math.max(4, gap * 1.1))
        }
      }
      if (b.stun) target = Math.min(target, 12)
      b.brake = b.v > target + 3
      b.v += clamp(target - b.v, -32 * dt, (16.35 - i * 0.64 - b.v * 0.063) * dt)
      b.side = damp(
        b.side,
        clamp((clamp(dest, -7.7, 7.7) - b.x) * 1.74, -9, 9) * Math.min(1, Math.abs(b.v) / 12) +
          b.deflection * Math.min(b.v * 0.55, 25),
        5.2,
        dt,
      )
      b.x = clamp(b.x + b.side * dt, -8.5, 8.5)
      b.yaw = -b.side * 0.014 - b.deflection
      b.roll = clamp((a.curve * b.v * b.v) / 72, -1, 1)
      this.elevation(b, dt)
      this.finished(b)
      this.apart(n, b)
    }
  }
  finished(b) {
    if (b.d < this.tr.total || b.done) return
    b.done = true
    b.result = official(this.time)
  }
  // Keep cars apart even when both drivers choose the same line to pass.
  apart(n, b) {
    for (const [j, other] of this.bots.entries()) {
      if (j === n || (j > n && !other.remote)) continue
      this.collide(b, other, this.tr.gap(other.d, b.d))
    }
  }
  // A rival knocked off its line moves as freely as the player: it slides,
  // spins and meets the barrier, then collects itself and joins in again.
  derail(b) {
    b.rail = false
    b.stray = 0
    b.kick = b.side
    b.yaw = -b.deflection
    loosen(b)
  }
  stray(b, dt) {
    const { tr } = this
    b.stray += dt
    recover(b, dt, 0, true, tr.under(b.x).grip)
    b.boost = false
    if (b.adrift > 0.05) {
      b.brake = true
      b.v -= clamp(b.v, -9 * dt, 9 * dt)
    } else {
      // Turn towards the road ahead and pick up speed again.
      const want = clamp(-b.x * 0.06, -0.4, 0.4)
      const off = wrap(want - b.a)
      const pace = Math.abs(off) > 1 ? 6 : 26
      b.brake = b.v > pace + 3
      b.v += clamp(pace - b.v, -20 * dt, 15 * dt)
      b.a = wrap(b.a + clamp(off * 4, -2.3, 2.3) * dt * Math.min(1, Math.abs(b.v) / 4))
    }
    b.roll = damp(b.roll, 0, 5, dt)
    b.yaw = -b.deflection + b.swing
    this.roll(dt, b)
    this.fence(b, (speed, hit) => scar(b, hit.lateral, hit.forward, speed))
    if (b.adrift || Math.abs(b.a) > 0.16 || Math.abs(b.kick) > 2 || Math.abs(b.x) > 8.2 || b.v < 5) return
    b.rail = true
    b.side = b.v * Math.sin(b.a) + b.kick
    b.v *= Math.cos(b.a)
    b.deflection = clamp(b.a - b.yaw - b.side * 0.014, -0.6, 0.6)
    b.a = b.kick = b.swing = 0
  }
  collide(a, b, gap) {
    if (Math.abs(a.air - b.air) > 1.32) return
    // Online, cars that crossed the line are only scenery for the rest.
    if (this.crew && (a.done || b.done)) return
    const hit = contact(a, b, gap)
    if (!hit) return
    const { nx, nz, depth } = hit
    if (a === this.player) b.near = false
    // The lighter car gives way.
    const share = b.mass / (a.mass + b.mass)
    a.x += nx * depth * share
    a.d -= nz * depth * share
    b.x -= nx * depth * (1 - share)
    b.d += nz * depth * (1 - share)
    // Anything but a brush takes a rival off its line.
    if (hit.closing > 5.5 && a.struck !== b) for (const c of [a, b]) if (c.rail) this.derail(c)
    for (const c of [a, b]) if (c.rail) c.x = clamp(c.x, -8.65, 8.65)
    const at = { d: b.d - hit.z, x: b.x + hit.x }
    const blow = strike(a, b, hit)
    for (const c of [a, b]) if (c.rail) c.v = clamp(c.v, 0, 108)
    if (a === this.player) this.grind(hit, at)
    if (!blow) return
    this.clash(at, Math.max(blow.p, blow.c), a === this.player)
    scar(b, hit.lateral2, hit.forward2, blow.c, hit.patch)
    if (a !== this.player) scar(a, hit.lateral, hit.forward, blow.p, hit.patch)
    if (blow.c > 13) b.stun = Math.max(b.stun, blow.c * 0.05)
    if (a === this.player) this.handling.smash(this, blow.p, hit, 0)
    else if (blow.p > 13) a.stun = Math.max(a.stun, blow.p * 0.05)
  }
  // Notes for the view and the sound: where bodies met and how hard, and where
  // the player's car is rubbing along another one.
  clash(at, power, own) {
    if (power > 2.5 && this.clashes.length < 12) this.clashes.push({ ...at, power, own })
  }
  grind(hit, at) {
    if (hit.rubbing > 3) this.grinding = { ...at, speed: hit.rubbing, side: hit.side, life: 0.07 }
  }
  // Free movement written in road coordinates. The road turning underneath the
  // car changes the relative heading, never the direction the car points in.
  roll(dt, p = this.player) {
    const { tr } = this
    const { curve } = tr.sample(p.d)
    const sn = Math.sin(p.a),
      cs = Math.cos(p.a)
    const advance = (p.v * cs - p.kick * sn) / Math.max(0.24, 1 - curve * p.x)
    p.x += (p.v * sn + p.kick * cs) * dt
    p.a = wrap(p.a - curve * advance * dt)
    this.elevation(p, dt, advance)
  }
  barriers() {
    const { player: p } = this
    this.fence(p, (speed, hit, tree) => {
      this.handling.smash(this, speed, hit)
      if (tree && speed > 12) this.emit('tree')
    })
  }
  // The edge of the road and the trees beside it.
  fence(p, onHit) {
    const { tr } = this
    const body = p.a - p.yaw
    const limit = tr.edge - 1.05 * Math.abs(Math.cos(body)) - 2.36 * Math.abs(Math.sin(body))
    if (Math.abs(p.x) > limit) {
      const dir = Math.sign(p.x)
      p.x = dir * limit
      const ahead = Math.cos(body) * 1.4
      const nose = Math.abs(Math.sin(body)) > 0.5
      const speed = wall(p, -dir, 0)
      if (p === this.player) this.wallDrag = Math.max(this.wallDrag, Math.min(0.2, Math.abs(p.v) * 0.01))
      if (speed > 1.7) {
        const side = dir * (Math.sign(Math.cos(body)) || 1)
        onHit(speed, {
          lateral: nose ? side * 0.5 : side * 1.05,
          forward: nose ? 2.3 * Math.sign(Math.sin(body) * dir) : ahead,
          side,
        })
      }
    }
    if (p.air > 3) return
    for (const t of tr.trees) {
      const gap = tr.gap(t.d, p.d)
      if (Math.abs(gap) > 4) continue
      const hit = pole(p, t.x - p.x, -gap, t.r)
      if (!hit) continue
      p.x += hit.nx * hit.depth
      p.d -= hit.nz * hit.depth
      const speed = trunk(p, hit)
      if (speed > 1.7) onHit(speed, hit, true)
    }
  }
  // Back on the road, pointing the right way, from a standstill.
  rescue(force = false) {
    const p = this.player
    if (!force && (this.wrecked || p.done || this.time < (this.rescued || 0))) return false
    this.rescued = this.time + 2
    // Back on the road, but still battered.
    const { wear, dents } = p
    Object.assign(p, motion(), {
      wear,
      dents,
      x: clamp(p.x, -5, 5),
      a: 0,
      v: 0,
      air: 0,
      vy: 0,
      onRamp: false,
    })
    const h = this.handling
    h.interrupt()
    h.turnRate = h.slide = h.steering = h.recovery = 0
    this.airtime = this.stuck = this.wrong = 0
    return true
  }
  wreck() {
    if (this.wrecked) return
    this.wrecked = true
    this.ending = 1.9
    this.slowmo = 0.7
    this.emit('wreck')
  }
  step(dt, input) {
    const { player: p, tr } = this
    if (dt <= 0 || (p.done && !this.crew)) return
    // Online the others are still racing, so roll out behind the line.
    if (p.done) input = { brake: p.v > 1 ? 0.6 : 0 }
    if (this.wrecked) {
      input = {}
      p.v *= Math.exp(-2.4 * dt)
      this.ending -= dt
      if (this.ending <= 0 && this.crew) {
        // Friends keep playing: a repaired car after a costly wait.
        this.wrecked = false
        this.handling.armor = ARMOR / 2
        p.dents = []
        this.rescue(true)
        this.emit('respawn')
      } else if (this.ending <= 0) {
        p.done = true
        this.emit('totalled')
        return
      }
    }
    this.time += dt
    this.hit = Math.max(0, this.hit - dt)
    this.shake = Math.max(0, this.shake - dt)
    const gaps = this.bots.map((b) => tr.gap(b.d, p.d))
    this.rivals(dt)
    const oldD = p.d
    this.slip = this.bots.some(
      (b, i) => gaps[i] > 5 && gaps[i] < 27 && Math.abs(b.x - p.x) < 1.91 && p.v > 26 && !this.airtime,
    )
    this.wallDrag = Math.max(0, this.wallDrag - dt)
    const ground = tr.under(p.x)
    this.offroad = ground === tr.verge
    this.grade = tr.sample(p.d + 2).grade * Math.cos(p.a)
    recover(p, dt, input.turn || 0, true, ground.grip)
    this.handling.pilot(this, dt, input, ground)
    this.roll(dt)
    this.barriers()
    this.wrong = Math.cos(p.a) < -0.3 && p.v > 4 ? this.wrong + dt : 0
    // Nose against a wall, or left standing across the road.
    this.stuck = Math.hypot(p.v, p.kick) < 2.5 && this.time > 3 ? this.stuck + dt : 0
    for (const [i, b] of this.bots.entries()) {
      const dz = tr.gap(b.d, p.d),
        dx = p.x - b.x
      if (
        Math.abs(dz) < 4.7 &&
        Math.abs(dx) < 3.55 &&
        Math.abs(b.air - p.air) < 1.32 &&
        dz >= 0 &&
        p.v > b.v + 2 &&
        !this.hit
      )
        b.near = true
      if (gaps[i] >= -5 && dz < -5) {
        if (b.near && !this.hit && p.v > 35 && (!b.passed || this.time - b.passed > 6)) {
          b.passed = this.time
          this.nitro = Math.min(100, this.nitro + 16)
          this.overtakes++
          this.emit('pass')
        }
        b.near = false
      }
      if (Math.abs(dz) > 6) b.near = false
      this.collide(p, b, dz)
    }
    if (this.wrecked || (p.done && this.crew)) return
    for (const item of tr.pickups) {
      item.timer = Math.max(0, item.timer - dt)
      if (
        !item.timer &&
        Math.abs(tr.gap(p.d, item.d)) < 1.63 &&
        Math.abs(p.x - item.x) < 1.88 &&
        p.air < 2.32
      ) {
        this.nitro = Math.min(100, this.nitro + 32)
        this.handling.repair(40)
        item.timer = 8
        this.emit('pickup')
      }
    }
    this.rank = 1 + this.bots.filter((b) => b.done || b.d > p.d).length
    this.timer.step(oldD, p.d, this.time, dt)
    if (p.d >= tr.total) {
      this.result = official(this.timer.start)
      if (!this.crew) this.time = this.timer.start
      p.done = true
      this.rank = 1 + this.bots.filter((b) => b.done && (!this.crew || b.result < this.result)).length
      this.emit('finish')
    } else if (p.d >= tr.length * this.lap) {
      this.lap++
      this.emit('lap')
    }
  }
}
