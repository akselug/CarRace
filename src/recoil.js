import { clamp } from './util.js'

// What the driver's head does in a crash. The camera is thrown towards the
// point of impact, hangs on a spring and settles again.
export class Recoil {
  constructor() {
    this.reset()
  }
  reset() {
    this.last = 0
    this.age = 9
    this.along = this.across = this.roll = this.punch = this.power = 0
    this.va = this.vc = this.vr = 0
  }
  step(race, dt) {
    if (race.hit > this.last) {
      const at = race.impactPoint,
        s = race.impactStrength
      const ahead = clamp((at?.forward ?? 0) / 2.3, -1, 1),
        side = clamp((at?.lateral ?? race.impactSide) / 1.07, -1, 1)
      const nose = Math.abs(ahead) > 0.85
      const force = 0.35 * Math.sqrt(s) + 0.65 * s
      this.va += (nose ? Math.sign(ahead) : ahead * 0.3) * force * 27
      this.vc += side * (nose ? 0.35 : 1) * force * 19
      this.vr += (side || 0.3) * force * 1.5
      this.punch = Math.max(this.punch, force)
      this.power = Math.max(this.power, s)
      this.age = 0
    }
    this.last = race.hit
    this.age += dt
    const n = Math.max(1, Math.ceil(dt * 120)),
      h = dt / n
    for (let i = 0; i < n; i++) {
      this.va -= (this.along * 180 + this.va * 13) * h
      this.vc -= (this.across * 180 + this.vc * 12) * h
      this.vr -= (this.roll * 210 + this.vr * 11) * h
      this.along += this.va * h
      this.across += this.vc * h
      this.roll += this.vr * h
    }
    this.punch *= Math.exp(-6 * dt)
    this.power *= Math.exp(-5 * dt)
  }
  // Fine rattle on top of the big movement.
  get rattle() {
    const t = this.age
    return this.power * (Math.sin(t * 97) + 0.6 * Math.sin(t * 151 + 1)) * 0.16
  }
}
// While a car slides, look where it is going and not where its nose points.
export function course(p) {
  const speed = Math.hypot(p.v, p.kick)
  if (!p.adrift || speed < 5) return p.a
  const w = clamp(p.adrift * 1.6, 0, 1) * clamp((speed - 5) / 5, 0, 1)
  return p.a + Math.atan2(p.kick, p.v) * w
}
