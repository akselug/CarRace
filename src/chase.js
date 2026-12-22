import * as T from 'three'
import { Street } from './street.js'
import { traffic } from './traffic.js'
import { Police, solid, unit } from './police.js'
import { contact, motion, recover, scar, strike } from './contact.js'
import { clamp, random, V } from './util.js'
import { Handling } from './handling.js'
import { FAR, kinds } from './steal.js'
import { LIMIT, N, STEP, angle, axis, cardinal, clear, distance, districts } from './layout.js'
export { LIMIT, N, STEP, city, clear, district, districts, makeCity } from './layout.js'

const up = V(0, 1, 0)
const ground = { grip: 1, drag: 0 }
export class Chase {
  constructor(emit = () => {}) {
    this.foot = null
    this.street = new Street(this, clear, LIMIT)
    this.chase = true
    this.emit = emit
    this.player = {
      driver: true,
      x: 3.8,
      z: 227,
      a: 0,
      v: 0,
      side: 0,
      ...motion(),
      air: 0,
      roll: 0,
      brake: false,
      d: 0,
      kind: 'apex',
      tune: 1,
      dead: false,
      gone: false,
      flash: 0,
    }
    this.scrap = 0
    this.handling = new Handling()
    this.traffic = traffic(STEP, N)
    this.police = new Police(this)
    this.downed = 0
    this.wrecked = false
    this.slowmo = 0
    this.clashes = []
    this.grinding = null
    this.ending = null
    this.bots = [unit(-2, 240, 0, 'tail'), unit(9, 249, 0, 'tail'), unit(-58, 142, Math.PI / 2, 'cut')]
    this.bots[2].v = 14
    this.time =
      this.drift =
      this.totalDrift =
      this.perfects =
      this.hit =
      this.shake =
      this.airtime =
      this.wallDrag =
        0
    this.nitro = 76
    this.heat = 0
    this.stars = 1
    this.bust = 0
    this.lost = 0
    this.seen = true
    this.distance = 0
    this.last = { ...this.player }
    this.done = false
    this.free = false
    this.blockAt = 8
    this.maxStars = 1
    this.packages = districts.map(({ x, z }, i) => ({ x: x === 0 ? -7 : x, z: axis(z), taken: false, id: i }))
    this.collected = 0
    this.rng = random(443)
    // Local road frame for tyre marks and sparks on freely rotated cars.
    const q = new T.Quaternion(),
      p = this.player
    const point = (forward, x, h) =>
      V(x - p.x, h, -forward)
        .applyQuaternion(q)
        .add(V(p.x, 0, p.z))
    this.tr = {
      sample: () => ({ q, curve: 0, grade: 0 }),
      point,
      place(o, ...args) {
        o.position.copy(point(...args))
        o.quaternion.copy(q)
      },
    }
    this.frame = q
    this.frame.setFromAxisAngle(up, 0)
  }
  get timeout() {
    return 6 + this.stars * 1.4
  }
  get turnRate() {
    return this.foot ? 0 : this.handling.turnRate
  }
  get score() {
    return Math.floor(
      this.distance * 0.2 +
        this.time * 5 +
        this.collected * 550 +
        this.perfects * 100 +
        this.downed * 250 +
        (this.maxStars - 1) * 350 +
        (this.escaped ? this.maxStars * 700 : 0),
    )
  }
  wreck(fatal = true) {
    if (this.wrecked) return
    if (!fatal) {
      // The car is finished, the driver is not. Get out and find another one.
      this.player.dead = true
      this.player.boost = false
      this.slowmo = 0.3
      this.emit('dead')
      return
    }
    this.wrecked = true
    this.burning = 1.9
    this.slowmo = 0.7
    this.emit('wreck')
  }
  solid() {
    solid(this.player, true, (speed, hit, post) => {
      this.wallDrag = Math.max(this.wallDrag, Math.min(0.17, speed * 0.02))
      this.handling.smash(this, speed, hit)
      if (post && speed > 12) this.emit(post.kind)
    })
  }
  drive(dt, input) {
    const p = this.player,
      h = this.handling
    p.flash = Math.max(0, p.flash - dt)
    if (p.dead) input = { turn: input.turn, brake: p.v > 0.6 ? 0.35 : 0 }
    recover(p, dt, input.turn || 0, true)
    const speed = h.pilot(this, dt, input, ground)
    // Straighten the last few degrees when the wheel is released on an avenue.
    const snap = cardinal(p.a) - p.a
    if (!input.turn && !input.drift && !h.recovery && !p.grace && Math.abs(snap) < 0.07)
      p.a += snap * (1 - Math.exp(-2.4 * dt))
    p.a = angle(p.a)
    p.x += (Math.sin(p.a) * p.v + Math.cos(p.a) * p.kick) * dt
    p.z += (-Math.cos(p.a) * p.v + Math.sin(p.a) * p.kick) * dt
    this.solid()
    this.distance += Math.abs(p.v) * dt
    this.frame.setFromAxisAngle(up, -p.a)
    this.nitro = Math.min(100, this.nitro + (p.boost ? 0 : dt * (speed > 17 ? 2.6 : 1)))
    this.collect(p)
  }
  collect(p) {
    for (const item of this.packages) {
      if (!item.taken && distance(item, p) < 4.1) {
        item.taken = true
        this.collected++
        this.nitro = 100
        this.handling.repair(200)
        this.player.wear = Math.max(0, this.player.wear - 0.4)
        this.street.kits = Math.min(3, this.street.kits + 1)
        if (this.handling.shape > 0.8) this.player.dents = []
        if (!this.free) this.heat += 13
        this.emit('package', this.collected)
      }
    }
  }
  cityTraffic(dt) {
    const drivers = [this.player, ...this.bots]
    this.traffic.advance(
      dt,
      this.foot ? [...drivers, this.foot, ...this.street.officers] : drivers,
      this.foot || this.player,
    )
    for (const c of this.traffic.cars)
      for (const p of drivers) {
        if (this.foot && p.driver) continue
        const hit = contact(p, c)
        if (!hit) continue
        const { nx, nz, depth } = hit
        const share = c.loose ? c.mass / (p.mass + c.mass) : 1
        p.x += nx * depth * share
        p.z += nz * depth * share
        c.x -= nx * depth * (1 - share)
        c.z -= nz * depth * (1 - share)
        const blow = strike(p, c, hit)
        if (blow) {
          this.clash({ x: c.x + hit.x, z: c.z + hit.z }, Math.max(blow.p, blow.c), p.driver)
          scar(c, hit.lateral2, hit.forward2, blow.c, hit.patch)
          if (blow.c > 4) this.traffic.release(c)
          if (p.driver) this.handling.smash(this, blow.p, hit, 0)
          else {
            scar(p, hit.lateral, hit.forward, blow.p, hit.patch)
            this.police.hurt(p, blow.p, p.rammed > this.time)
          }
        }
        if (p.driver) {
          this.grind(hit, { x: c.x + hit.x, z: c.z + hit.z })
          this.solid()
        } else solid(p, false)
      }
  }
  // Where bodies met and how hard, for the view and the sound.
  clash(at, power, own) {
    if (power > 2.5 && this.clashes.length < 12) this.clashes.push({ ...at, power, own })
  }
  grind(hit, at) {
    if (hit.rubbing > 3) this.grinding = { ...at, speed: hit.rubbing, side: hit.side, life: 0.07 }
  }
  step(dt, input) {
    if (this.done || dt <= 0) return
    if (!this.free) this.time += dt
    this.hit = Math.max(0, this.hit - dt)
    this.shake = Math.max(0, this.shake - dt)
    this.wallDrag = Math.max(0, this.wallDrag - dt)
    this.street.tick(dt)
    if (this.wrecked) {
      input = {}
      this.player.v *= Math.exp(-2.6 * dt)
      this.burning -= dt
      if (this.burning <= 0) {
        this.finish('wrecked')
        return
      }
    }
    if (this.stopping) {
      input = this.player.v < 0 ? { gas: true } : { brake: true }
      if (Math.abs(this.player.v) < 2) {
        this.stopping = false
        this.street.toggle()
      }
    }
    if (this.foot) this.street.walk(dt, input)
    else {
      this.drive(dt, input)
      this.street.driveBy(input)
    }
    // An abandoned wreck burns out and is taken off the street.
    if (this.scrap > 0 && this.foot) {
      this.scrap -= dt
      if (this.scrap <= 0) {
        this.blast = { x: this.player.x, z: this.player.z }
        Object.assign(this.player, { gone: true, x: FAR, z: FAR, v: 0 })
        this.emit('boom')
      }
    }
    if (!this.free) this.police.patrol(dt)
    this.cityTraffic(dt)
    if (this.foot) this.street.fight(dt, input)
    if (this.street.hp <= 0 && !this.wrecked) {
      this.finish(this.street.beaten ? 'beaten' : 'shot')
      return
    }
    if (this.free || this.wrecked) return
    if (this.seen) {
      this.heat += dt * (0.72 + Math.max(0, this.player.v - 42) * 0.009)
      this.lost = 0
    } else this.lost += dt
    const stars = Math.min(5, 1 + Math.floor(this.heat / 13))
    if (stars > this.stars) {
      this.stars = this.maxStars = stars
      this.emit('stars', stars)
    }
    const p = this.foot || this.player
    const nearby = this.foot
      ? 0
      : this.police.active.filter((c) => distance(p, c) < 8.5 && clear(c, p)).length
    // Sliding sideways is not standing still, and a driver who has just been hit
    // gets a moment to sort the car out.
    const still = Math.hypot(p.v, p.kick || 0) < 4.5
    const dazed = !this.foot && (p.adrift > 0 || this.handling.recovery > 0 || this.hit > 0)
    const caught = nearby && still
    this.bust = clamp(this.bust + dt * (!caught ? -2 : dazed ? 0 : 0.5 + nearby * 0.11), 0, 3)
    if (this.bust >= 3) this.finish('busted')
    else if (this.lost >= this.timeout) this.finish('escaped')
    else if (this.seen) this.police.reinforce(dt)
    else this.police.sweep(p)
  }
  finish(ending) {
    this.done = true
    this.ending = ending
    this.escaped = ending === 'escaped'
    this.emit('result', this.escaped ? 1 : 0)
  }
  alert() {
    const p = this.foot || this.player
    this.free = false
    this.time = this.heat = this.lost = this.bust = this.distance = 0
    this.stars = this.maxStars = 1
    this.blockAt = 8
    this.downed = 0
    this.escaped = false
    this.last = { ...p }
    this.seen = true
    this.bots = []
    for (let i = 0; i < 12 && this.bots.length < 2; i++) {
      const a = p.a + (Math.floor((i + 1) / 2) * (i % 2 ? 1 : -1) * Math.PI) / 6
      const x = p.x + Math.sin(a) * 25,
        z = p.z - Math.cos(a) * 25
      if (
        Math.max(Math.abs(x), Math.abs(z)) > LIMIT - 4 ||
        !clear(p, { x, z }, 0.2) ||
        !clear({ x, z }, { x, z }, 2.8)
      )
        continue
      this.bots.push(unit(x, z, a + Math.PI, 'tail'))
    }
    this.emit('alert')
  }
  roam() {
    const s = this.street
    s.hp = 100
    s.kits = 3
    s.hurt = s.heal = 0
    if (this.wrecked || this.ending === 'wrecked') this.player.v = 0
    this.wrecked = false
    this.slowmo = 0
    s.theft.reset()
    s.beaten = false
    const car = this.player,
      at = this.foot || car
    if (car.dead || car.gone || this.ending === 'wrecked') {
      // Start again with the Apex, just off the nearest crossing.
      Object.assign(car, motion(), { kind: 'apex', tune: 1, dead: false, gone: false, v: 0, a: 0 })
      if (at.x < FAR) Object.assign(car, { x: axis(at.x) + 3.8, z: axis(at.z) + (at.z > 0 ? -24 : 24) })
      this.foot = null
    }
    this.scrap = 0
    this.handling.fit(kinds[car.kind].armor)
    this.handling.recovery = 0
    this.player.wear = 0
    this.player.dents = []
    this.fresh = true
    s.officers = []
    s.fallen = []
    s.shots = []
    s.target = null
    this.free = true
    this.done = false
    this.bots = []
    this.hit = this.shake = 0
    this.stars = 0
    this.bust = 0
    this.lost = 0
    this.seen = false
  }
}
