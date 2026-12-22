import { clamp, damp, mix } from './util.js'
import { damage, scar } from './contact.js'

// Velocities in metres/second. The car goes where its nose and momentum take it.
// Nothing here knows which way the road bends.
export const ARMOR = 500
const ratios = [19, 32, 45, 58, 72, 86, 104]
export class Handling {
  throttle = 0
  steering = 0
  slide = 0
  load = 0
  scrub = 0
  gear = 1
  rpm = 950
  shift = 0
  spring = 0
  springSpeed = 0
  acceleration = 0
  turbo = 0
  window = 0
  power = 0
  clean = 0
  prevBoost = false
  recovery = 0
  duration = 0
  recoil = 0
  turnRate = 0
  hold = 0
  full = ARMOR
  armor = ARMOR
  depth = 0
  hurt = 0
  lost = 0
  get shock() {
    return this.duration ? this.recovery / this.duration : 0
  }

  // A worn car is slower. The last third of the bar hurts the most.
  get health() {
    return 0.72 + 0.28 * Math.min(1, this.shape / 0.45)
  }
  // Share of the bodywork that is left, from 1 to 0.
  get shape() {
    return this.armor / this.full
  }
  wear(race, amount) {
    if (amount <= 0 || race.wrecked || race.player.dead) return
    // One blow that destroys a healthy car takes the driver with it. A car that
    // was already worn out only breaks down.
    const fatal = this.shape >= 0.5
    amount = Math.min(amount, this.armor)
    this.armor -= amount
    // Running total for the number that pops up beside the bar.
    this.lost = (this.hurt > 0 ? this.lost : 0) + amount
    this.hurt = Math.min(1, this.hurt + 0.25 + amount / 30)
    if (!this.armor) race.wreck(fatal)
  }
  repair(amount) {
    this.armor = Math.min(this.full, this.armor + amount)
  }
  // Another car with its own bodywork. left is what remains of it.
  fit(full, left = 1) {
    this.full = full
    this.armor = Math.max(1, Math.round(full * left))
    this.recovery = this.hurt = this.lost = this.depth = 0
  }
  // dv is the sudden change of speed the driver feels, in metres/second.
  // Trading paint with other cars costs speed, never armor: pass scale 0.
  smash(race, dv, hit, scale = 1) {
    const strength = clamp(dv / 36, 0.12, 1)
    scar(race.player, hit.lateral, hit.forward, dv, hit.patch)
    if (dv > 26) race.slowmo = Math.max(race.slowmo || 0, dv > 40 ? 0.42 : 0.24)
    // Metal meets metal: time stands still for a few hundredths of a second.
    if (dv > 6) race.freeze = Math.min(0.085, 0.02 + dv * 0.0022)
    race.impactCar = !scale
    this.impact(race, hit.side, strength, hit)
    this.wear(race, damage(dv) * scale)
  }

  // Debounce continuous scraping, but never let it mask a harder second impact.
  impact(race, side, severity, contact = null) {
    const strength = clamp(severity, 0.12, 1)
    if (race.hit > 0 && strength < race.impactStrength + 0.22) return false
    race.impactPoint = contact
    race.impactSide = side
    race.impactStrength = strength
    race.shake = 0.32 * strength + 0.3 * strength ** 3
    race.hit = 0.59
    this.interrupt()
    this.recoil = 0
    this.springSpeed = -1.13 * strength
    if (strength >= 0.4) {
      this.duration = this.recovery = Math.max(this.recovery, 0.48 + 2.05 * strength ** 2)
      this.throttle *= 0.16
      this.prevBoost = false
      this.power = 0
      race.player.boost = false
    }
    race.emit('hit', strength)
    return true
  }

  gearbox(dt, p, gas) {
    this.shift = Math.max(0, this.shift - dt)
    const i = this.gear - 1
    if (!this.shift) {
      if (i < ratios.length - 1 && p.v > ratios[i]) this.gear++
      else if (i > 0 && p.v < ratios[i - 1] * 0.85) this.gear--
      if (i !== this.gear - 1) this.shift = 0.12
    }
    const rpm = Math.max(960 + gas * 1350, (p.v / ratios[this.gear - 1]) * 7830)
    this.rpm = damp(this.rpm, Math.min(8350, rpm + Math.abs(this.slide) * 870), this.shift ? 23 : 13, dt)
  }
  interrupt() {
    this.window = this.turbo = this.clean = 0
    this.slide *= 0.36
  }
  // Reverse gear, steering and heading. Shared by the circuits and the city.
  pilot(race, dt, input, ground) {
    const p = race.player
    const reverse = p.v < -0.01 || (!!input.brake && p.v < 0.12)
    const old = p.v
    const flying = race.airtime > 0
    p.v = Math.abs(old)
    this.drive(
      race,
      dt,
      {
        ...input,
        brake: reverse ? 0 : input.brake,
        gas: reverse ? 0 : input.gas,
        boost: !reverse && input.boost,
        drift: !reverse && input.drift,
      },
      ground,
    )
    if (reverse) {
      p.v = input.brake ? Math.max(-14, old - 14 * dt) : Math.min(0, old + (input.gas ? 30 : 9) * dt)
      p.brake = true
    }
    const speed = Math.abs(p.v)
    const lock = Math.min(1, speed / 7 + (input.gas || input.brake ? 0.35 : 0))
    // Once the drift key is up the tail follows its own momentum.
    const loose = this.drifting ? 1 : 0.6
    let desired
    if (race.chase) {
      const grip = Math.min(1.95, 2.15 / (1 + (speed / 44) ** 2))
      const driftLock = 1.49 / (1 + Math.max(0, speed - 41) * 0.034)
      desired = this.steering * grip + this.slide * loose * driftLock
    } else {
      // The tyres hold a fixed sideways force, so the tightest possible arc
      // grows with the square of speed. Brake early or run wide.
      const load = 1 + 0.12 * (1 - this.throttle) - 0.12 * Number(input.brake || 0) - 0.08 * this.power
      const budget = 67 * ground.grip * load
      desired =
        this.steering * Math.min(1.75, budget / Math.max(speed, 1)) * (1 - 0.15 * Math.abs(this.slide)) +
        (this.slide * loose * 36 * Math.sqrt(ground.grip)) / Math.max(speed, 16)
    }
    desired *= lock * (1 - this.shock * 0.22) * (p.v < 0 ? -1 : 1) * (1 - 0.7 * p.adrift)
    if (flying) desired *= 0.22
    this.turnRate = damp(this.turnRate, desired, flying ? 2 : Math.abs(this.steering) > 0.12 ? 9 : 15, dt)
    p.a += this.turnRate * dt
    if (!race.chase && !flying) {
      // Momentum lags behind the nose. Loose ground lets it go further.
      p.kick -= this.turnRate * p.v * dt * (0.1 + 0.2 * Math.abs(this.slide)) * (1.5 - 0.5 * ground.grip)
    }
    p.roll = damp(p.roll, clamp((this.turnRate * p.v) / (race.chase ? 40 : 68), -1, 1), 7, dt)
    p.yaw = -this.slide * 0.46 - p.deflection + p.swing
    return speed
  }
  drive(race, dt, input, ground = { grip: 1, drag: 0 }) {
    const { player: p } = race
    this.recovery = Math.max(0, this.recovery - dt)
    this.recoil = damp(this.recoil, 0, 4.7, dt)
    this.hurt = Math.max(0, this.hurt - dt * 1.6)
    const flying = race.airtime > 0
    const turn = clamp(input.turn || 0, -1, 1)
    const gas = Number(input.gas || 0),
      brake = Number(input.brake || 0)
    p.brake = brake > 0.05 && !flying
    this.throttle = damp(this.throttle, p.brake ? 0 : gas, gas ? 10 : 16, dt)
    // Keys are all or nothing. A tap at speed is a small correction, holding
    // the key winds on full lock. An analogue stick is used as it is.
    this.hold = turn && turn * this.steering >= 0 ? this.hold + dt : 0
    const digital = Math.abs(turn) === 1 && !race.chase
    const ease = digital ? 1 - 0.5 * clamp((p.v - 18) / 30, 0, 1) * (1 - Math.min(1, this.hold / 0.36)) : 1
    this.steering = damp(this.steering, turn * ease, turn * this.steering < 0 ? 18 : turn ? 10 : 14, dt)
    const steer = this.steering
    const dtSpeed = dt * p.v
    this.window = Math.max(0, this.window - dt)
    this.turbo = Math.max(0, this.turbo - dt)
    // A sustained slide can be held with the wheel centred. Opposite lock
    // progressively shortens the slide, making the exit a deliberate choice.
    const sliding =
      input.drift &&
      !input.boost &&
      this.shock < 0.5 &&
      !flying &&
      p.v > 18 &&
      !p.brake &&
      (Math.abs(steer) > 0.12 || Math.abs(this.slide) > 0.16)
    const sign = Math.sign(Math.abs(this.slide) > 0.16 ? this.slide : steer)
    const targetSlide = sliding ? sign * clamp(0.7 + 0.3 * sign * steer, 0.27, 1) : 0
    // A tap straightens at once. A long, fast drift keeps going after the key is
    // released: opposite lock, nitro or the brake bring the tail back sooner.
    this.drifting = sliding
    if (sliding) this.depth = Math.min(1, this.depth + dt * 1.8)
    else if (Math.abs(this.slide) < 0.1) this.depth = 0
    const momentum = flying ? 0 : this.depth * clamp((p.v - 16) / 32, 0, 1)
    const counter = clamp(-Math.sign(this.slide) * steer, 0, 1)
    const settle =
      mix(9 * ground.grip, 0.75 + 1.1 * ground.grip, momentum) +
      counter * 5 +
      (input.boost ? 3.5 : 0) +
      brake * 1.5
    this.slide = damp(this.slide, targetSlide, sliding ? 7 : settle, dt)
    const angle = Math.abs(this.slide)
    if (sliding) {
      race.drift += dtSpeed
      race.totalDrift += dtSpeed
      if (!race.hit) this.clean += dtSpeed
      race.nitro = Math.min(100, race.nitro + dt * angle * 23)
    } else if (race.drift) {
      if (this.clean >= 32 && !race.hit && !p.brake && !flying) {
        this.window = 1.1
        race.emit('exit')
      } else if (race.drift > 14) race.emit('drift', race.drift)
      this.clean = race.drift = 0
    }
    if (!input.boost) race.boostLock = false
    p.boost = !!input.boost && !this.recovery && race.nitro > 0.01 && !p.brake && !race.boostLock
    if (p.boost && !this.prevBoost) {
      if (this.window > 0) {
        this.turbo = 1.24
        this.window = 0
        race.perfects++
        race.emit('perfect')
      } else race.emit('boost')
    }
    this.prevBoost = p.boost
    if (p.boost) {
      race.nitro = Math.max(0, race.nitro - dt * (this.turbo ? 13 : 26))
      if (!race.nitro) race.boostLock = true
    } else {
      this.turbo = 0
      if (race.slip) race.nitro = Math.min(100, race.nitro + dt * 7)
    }
    this.power = damp(this.power, p.boost ? (this.turbo ? 1.38 : 1) : 0, 12, dt)
    this.gearbox(dt, p, this.throttle)
    const speed = p.v / 77
    const lateral = Math.abs(this.turnRate) * p.v
    const edge = race.chase ? 0 : clamp((lateral / ground.grip - 48) / 42, 0, 1)
    this.scrub = damp(
      this.scrub,
      flying
        ? 0
        : Math.min(
            1,
            Math.max(
              angle,
              edge * 0.8,
              race.chase ? Math.abs(steer) * speed * 0.35 : 0,
              Math.abs(p.deflection) * 2.2,
              Math.abs(p.kick) * 0.08,
            ),
          ),
      10,
      dt,
    )
    const cut = this.shift > 0 ? 0.32 : 1
    const health = this.health * (p.tune || 1)
    const engine = (17.9 - 12.4 * Math.min(speed / health, 1) ** 1.5) * cut * health
    let accel = mix(-6.4, engine, this.throttle)
    if (race.slip) accel += 3.8
    if (p.boost) accel = (31 * this.power + 4) * health
    else if (p.v > 77 * health) accel = -Math.min(18, 3 + (p.v - 77 * health) * 2.2)
    const scrub = (3.5 * Math.abs(steer) ** 2 + edge * 8) * (1 - 0.65 * angle)
    if (flying) accel = p.boost ? accel * 0.56 : -1.3
    else {
      if (input.drift && !sliding && !p.boost) accel -= 10
      accel -= (race.grade || 0) * 12 + angle * 9.7 + scrub + ground.drag * Math.min(1, p.v / 22)
      if (p.brake) accel = -brake * (12 + 23 * ground.grip) - 3
    }
    // Sustained guardrail contact kills traction even under boost.
    if (race.wallDrag > 0 && !flying) {
      accel -= Math.min(1, race.wallDrag / 0.21) * (Math.max(0, accel) * 0.94 + p.v * 0.31)
    }
    // Keep steering and brakes live. Drive torque returns gradually after a hit.
    if (this.recovery && !flying) {
      accel = Math.min(accel, Math.max(0, accel) * (1 - this.shock) ** 1.55) - this.shock * 3
    }
    const v0 = p.v
    p.v = clamp(p.v + accel * dt, 0, this.turbo ? 108 : Math.max(99, p.v - 18 * dt))
    if (race.chase) {
      const cap = (this.turbo ? 82 : p.boost ? 73 : 55) * (0.45 + 0.55 * health)
      p.v = Math.min(p.v, Math.max(cap, v0 - 15 * dt))
    }
    this.acceleration = damp(this.acceleration, (p.v - v0) / dt, 9, dt)
    this.springSpeed += (-this.spring * 192 - this.springSpeed * 16) * dt
    this.spring += this.springSpeed * dt
    if (ground.rough && !flying)
      this.springSpeed += (Math.random() - 0.5) * ground.rough * Math.min(1, speed * 2)
  }
}
