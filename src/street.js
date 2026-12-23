import { clamp, damp, random } from './util.js'
import { scar } from './contact.js'
import { Theft } from './steal.js'
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
const offset = (p, right, ahead) => ({
  x: p.x + Math.cos(p.a) * right + Math.sin(p.a) * ahead,
  z: p.z + Math.sin(p.a) * right - Math.cos(p.a) * ahead,
})
const human = (pos, a) => ({ ...pos, a, v: 0, stride: 0, flash: 0, crouch: 0, load: 0, heal: 0 })
export const RELOAD = 1.5
export const HEAL = 3
// A shot officer drops to the ground, lies there for two seconds and is gone.
export const FALL = 0.6
const LIE = 2
const MAGAZINE = 12
const LOW = 0.55

// Transform the segment into the car's local frame. Returns how far along the
// segment the body starts, or null when the line misses it.
function cut(a, b, c, pad = 0) {
  if (
    c.x < Math.min(a.x, b.x) - 3.2 ||
    c.x > Math.max(a.x, b.x) + 3.2 ||
    c.z < Math.min(a.z, b.z) - 3.2 ||
    c.z > Math.max(a.z, b.z) + 3.2
  )
    return null
  const sn = Math.sin(c.a - c.yaw),
    cs = Math.cos(c.a - c.yaw)
  let near = 0,
    far = 1
  for (const [x, z, h] of [
    [cs, sn, 1.03 + pad],
    [sn, -cs, 2.38 + pad],
  ]) {
    const o = (a.x - c.x) * x + (a.z - c.z) * z,
      d = (b.x - a.x) * x + (b.z - a.z) * z
    if (Math.abs(d) < 1e-7) {
      if (Math.abs(o) > h) return null
      continue
    }
    const t = (-h - o) / d,
      u = (h - o) / d
    near = Math.max(near, Math.min(t, u))
    far = Math.min(far, Math.max(t, u))
    if (near > far) return null
  }
  return near
}
const blocked = (a, b, c, pad) => cut(a, b, c, pad) !== null

export class Street {
  constructor(race, clear, limit) {
    this.r = race
    this.clear = clear
    this.limit = limit - 0.5
    this.hp = 100
    this.rounds = MAGAZINE
    this.reload = this.cool = this.hurt = this.marker = this.quiet = this.lost = 0
    this.kits = 3
    this.heal = 0
    this.officers = []
    this.fallen = []
    this.shots = []
    this.rng = random(885)
    this.target = null
    this.lockOn = null
    this.near = false
    this.narrow = false
    this.beaten = false
    this.theft = new Theft(this)
  }
  get vehicles() {
    return [this.r.player, ...this.r.bots, ...this.r.traffic.cars].filter((c) => !c.gone)
  }
  // Between two cars the line of fire passes at bonnet height.
  visible(a, b, ...skip) {
    return this.clear(a, b) && !this.vehicles.some((c) => !skip.includes(c) && blocked(a, b, c))
  }
  // A standing person sees and shoots over cars. Someone crouched behind one
  // is hidden by the bodywork. Buildings always block.
  sheltered(from, who) {
    if (who.crouch < LOW) return null
    return this.vehicles.find((c) => blocked(from, who, c) && distance(c, who) < 4.2) || null
  }
  get covered() {
    const p = this.r.foot
    if (!p || p.crouch < LOW) return false
    const cars = this.vehicles.filter((c) => Math.abs(c.v) < 3 && blocked(p, p, c, 0.95))
    // A car at our back does nothing against an officer in front.
    return (
      cars.length > 0 &&
      this.officers.every(
        (o) => distance(o, p) > 45 || !this.clear(o, p) || cars.some((c) => blocked(o, p, c)),
      )
    )
  }
  open(p) {
    return (
      Math.max(Math.abs(p.x), Math.abs(p.z)) < this.limit &&
      this.clear(p, p, 0.38) &&
      !this.vehicles.some((c) => blocked(p, p, c, 0.34))
    )
  }
  move(p, x, z, dt) {
    // A car can move over a walker's old position between physics steps.
    // Let the walker slide out along the nearest free edge instead of freezing.
    for (const c of this.vehicles) {
      if (!blocked(p, p, c, 0.34)) continue
      const sn = Math.sin(c.a - c.yaw),
        cs = Math.cos(c.a - c.yaw)
      const right = cs * (p.x - c.x) + sn * (p.z - c.z)
      const along = sn * (p.x - c.x) - cs * (p.z - c.z)
      const sides = [
        [(Math.sign(right) || 1) * 1.39, along],
        [right, (Math.sign(along) || 1) * 2.74],
      ]
      if (2.74 - Math.abs(along) < 1.39 - Math.abs(right)) sides.reverse()
      for (const [u, v] of sides) {
        const next = { x: c.x + cs * u + sn * v, z: c.z + sn * u - cs * v }
        if (this.open(next)) {
          Object.assign(p, next)
          break
        }
      }
    }
    const before = { x: p.x, z: p.z }
    if (this.open({ x: p.x + x * dt, z: p.z })) p.x += x * dt
    if (this.open({ x: p.x, z: p.z + z * dt })) p.z += z * dt
    p.v = distance(p, before) / dt
    p.stride += p.v * dt * 2.75
  }
  get range() {
    return this.r.foot ? distance(this.r.foot, this.r.player) : 0
  }
  get canEnter() {
    const own = this.r.player
    return (
      !!this.r.foot &&
      !own.dead &&
      !own.gone &&
      this.range < 4.6 &&
      this.clear(this.r.foot, this.r.player, 0.12)
    )
  }
  toggle() {
    const r = this.r,
      c = r.player
    if (r.wrecked) return
    if (r.foot) {
      if (this.theft.jack) {
        this.theft.tug()
        return
      }
      const pick = this.theft.choice
      if (!pick) r.emit('far')
      else if (pick === c) this.enter()
      else this.theft.begin(pick)
      return
    }
    if (Math.abs(c.v) > 6) {
      r.emit('slow')
      return
    }
    this.leave()
  }
  // Sit down behind the wheel of whatever r.player is now.
  enter() {
    const r = this.r,
      c = r.player
    for (const o of this.officers) o.car.readyAt = Math.max(o.car.readyAt || 0, r.time + 1.2)
    r.foot = null
    this.officers = []
    this.target = this.lockOn = null
    this.shots = []
    r.last = { ...c }
    r.bots.forEach((b) => {
      b.brain = 0
      b.seen = false
    })
    r.emit('enter')
  }
  leave() {
    const r = this.r,
      c = r.player
    for (const side of [-1, 1, -1.5, 1.5, 0]) {
      const pos = offset(c, side * 1.95, side ? 0 : -3.4)
      if (!this.open(pos) || !this.clear(c, pos, 0.32)) continue
      c.v = c.side = c.kick = c.spin = c.yaw = c.deflection = c.swing = r.drift = 0
      c.boost = false
      c.brake = true
      const h = r.handling
      h.interrupt()
      h.power = h.throttle = h.steering = h.scrub = h.slide = h.recoil = h.turnRate = 0
      r.foot = {
        ...human(pos, c.a),
        pitch: -0.05,
        zoom: 0,
        crouching: false,
        peek: 0,
        goal: null,
        lift: 0,
        rise: 0,
      }
      r.bust = 0
      if (c.dead) r.scrap = 2.2
      r.emit('exitCar')
      return
    }
    r.emit('blocked')
  }
  // Raw mouse or finger movement in radians.
  turn(x, y) {
    const p = this.r.foot
    if (!p) return
    p.a = angle(p.a + x)
    p.pitch = clamp(p.pitch + y, -0.62, 0.5)
  }
  // The camera and the bullets share this ray, so the crosshair in the middle
  // of the screen is exactly where a shot lands.
  eye() {
    const p = this.r.foot
    const dx = Math.sin(p.a),
      dz = -Math.cos(p.a)
    const behind = (this.near ? 2.45 : 3.74) * (1 - 0.34 * p.zoom)
    // A tall screen shows less to the sides, so step less far aside.
    const side = this.narrow ? 0.14 : 0.27
    const at = (d) => ({ x: p.x - d * dx - side * d * dz, z: p.z - d * dz + side * d * dx })
    let d = behind
    while (d > 0.48 && !this.clear(p, at(d), 0.13)) d -= 0.15
    const spot = at(d)
    // Look over a car rather than through it.
    const over = this.vehicles.some(
      (c) => blocked(p, spot, c, 0.25) || (p.crouching && blocked(p, p, c, 0.95)),
    )
    p.rise = over ? 1 : 0
    return {
      ...spot,
      y: 1.94 - 0.58 * p.crouch * (1 - p.lift) + Math.max(0, behind - d) * 0.1 + 0.16 * p.lift,
      d,
    }
  }
  // Try both ways around the bumpers. A straight line to the far door
  // would leave the player running into the exposed side of the car.
  cover() {
    const p = this.r.foot
    if (!p || this.theft.jack) return
    p.crouching = !p.crouching
    p.goal = null
    p.peek = 0
    if (!p.crouching) return
    const threats = this.officers.filter((o) => distance(o, p) < 50 && this.clear(o, p))
    if (!threats.length)
      threats.push(...this.r.police.active.filter((c) => distance(c, p) < 48 && this.clear(c, p)))
    if (!threats.length) threats.push(offset(p, 0, 30))
    const cars = this.vehicles.filter((c) => distance(c, p) < 11)
    const passable = (a, b) => this.clear(a, b, 0.38) && !cars.some((c) => blocked(a, b, c, 0.34))
    let best = -Infinity
    for (const c of cars) {
      if (Math.abs(c.v) > 2 || distance(c, p) > 7.5) continue
      const frame = { x: c.x, z: c.z, a: c.a - c.yaw }
      const corners = [
        [1, 1],
        [1, -1],
        [-1, -1],
        [-1, 1],
      ].map(([x, z]) => offset(frame, 1.56 * x, 2.92 * z))
      const routes = [{ end: p, path: [], length: 0 }]
      for (const [i, a] of corners.entries()) {
        if (!this.open(a) || !passable(p, a)) continue
        const d = distance(p, a)
        routes.push({ end: a, path: [a], length: d })
        for (const b of [corners[(i + 1) % 4], corners[(i + 3) % 4]]) {
          if (this.open(b) && passable(a, b))
            routes.push({ end: b, path: [a, b], length: d + distance(a, b) })
        }
      }
      for (const side of [-1, 1]) {
        const spots = [-1.35, 0, 1.35].map((z) => offset(frame, side * 1.5, z))
        spots.push(offset(frame, 0, side * 2.86))
        for (const spot of spots) {
          if (distance(p, spot) > 5.4 || !this.open(spot)) continue
          // Prefer stopping more lines of fire, then a solid hit on the
          // bodywork over a grazing one, then a shorter approach.
          let protection = 0
          for (const o of threats) {
            if (!this.clear(o, spot) || blocked(o, spot, c, -0.28)) protection += 14
            else if (blocked(o, spot, c)) protection += 12
          }
          if (!protection) continue
          for (const { end, path, length } of routes) {
            const d = length + distance(end, spot)
            const score = protection - d
            if (d > 9.5 || score <= best || !passable(end, spot)) continue
            best = score
            p.goal = { path: [...path, spot], time: 2 }
          }
        }
      }
    }
  }
  walk(dt, input) {
    const r = this.r,
      p = r.foot
    r.handling.recovery = Math.max(0, r.handling.recovery - dt)
    r.handling.hurt = Math.max(0, r.handling.hurt - dt)
    if (this.theft.jack) {
      this.theft.step(dt, input)
      return
    }
    p.pull = 0
    p.face = null
    this.turn((input.look || 0) * dt * 2.5, (input.tilt || 0) * dt * 1.5)
    const x = input.strafe || 0,
      z = input.walk || 0
    // Rise to shoot, then drop back behind the bodywork.
    p.peek = Math.max(0, p.peek - dt)
    if (input.sprint && z > 0 && !p.goal) p.crouching = false
    p.crouch = damp(p.crouch, p.crouching ? (p.peek ? 0.18 : 1) : 0, 21, dt)
    p.lift = damp(p.lift, p.rise, 9, dt)
    p.zoom = damp(p.zoom, input.aim || input.lock ? 1 : 0, 11, dt)
    const dx = Math.sin(p.a),
      dz = -Math.cos(p.a)
    let vx, vz
    if (x || z) p.goal = null
    if (p.goal) {
      const next = p.goal.path[0]
      const d = distance(p, next)
      const speed = Math.min(6.4, d / dt)
      vx = ((next.x - p.x) / Math.max(d, 0.01)) * speed
      vz = ((next.z - p.z) / Math.max(d, 0.01)) * speed
      p.goal.time -= dt
      if (d < 0.07) p.goal.path.shift()
      if (!p.goal.path.length || p.goal.time < 0) p.goal = null
    } else {
      const pace = p.crouching ? 2.7 : this.heal ? 3 : input.sprint && !input.fire && !input.aim ? 8.7 : 5.1
      const speed = pace / Math.max(1, Math.hypot(x, z))
      vx = (dx * z - dz * x) * speed
      vz = (dz * z + dx * x) * speed
    }
    this.move(p, vx, vz, dt)
    p.strafe = x
    p.sprint = !!input.sprint && p.v > 5.2 && !p.crouching && !this.heal
    // Only a real shot brings the police.
    if (input.fire && r.free && !this.heal && !this.reload) r.alert()
    r.collect(p)
  }
  deploy(c) {
    const r = this.r,
      p = r.foot
    if (c.wreck || c.readyAt > r.time || this.officers.some((o) => o.car === c)) return
    if (this.officers.length >= Math.min(5, 2 + r.stars)) return
    const options = [offset(c, -1.98, 0), offset(c, 1.98, 0), offset(c, 0, 3.4), offset(c, 0, -3.4)]
    options.sort((a, b) => distance(a, p) - distance(b, p))
    const spot = options.find((q) => this.open(q) && distance(q, p) > 3)
    if (!spot) return
    this.officers.push({
      ...human(spot, bearing(spot, p)),
      car: c,
      hp: 3,
      delay: 1.65 + this.rng() * 1.1 - r.stars * 0.115,
      flank: this.rng() > 0.5 ? 1 : -1,
      hit: 0,
    })
  }
  shot(a, to, enemy) {
    a.flash = 0.095
    this.shots.push({
      from: offset(a, 0.19, 0.82),
      y: a.peek ? 1.49 : 1.49 - 0.5 * (a.crouch || 0),
      to,
      enemy,
      life: 0.1,
    })
    this.r.emit(enemy ? 'returnFire' : 'shot')
  }
  wound(amount, fist = false) {
    this.hp = Math.max(0, this.hp - amount)
    // The last blow decides what the result screen says.
    this.beaten = fist
    this.lost = (this.hurt > 0 ? this.lost : 0) + amount
    this.hurt = 0.5
    this.quiet = 0
  }
  // A round fired from a moving police car at the player's car.
  volley(c, p, hit, power) {
    const r = this.r
    c.flash = 0.095
    const side = this.rng() > 0.5 ? 1 : -1
    const body = { x: p.x, z: p.z, a: p.a - p.yaw }
    const spot = hit
      ? { right: (this.rng() - 0.5) * 1.5, ahead: (this.rng() - 0.6) * 3.6 }
      : { right: side * (1.7 + this.rng() * 2), ahead: this.rng() * 6 - 2 }
    const end = offset(body, spot.right, spot.ahead)
    const screened = !this.visible(c, end, c, p)
    this.shots.push({
      from: offset(c, 0.92, 0.6),
      y: 1.2,
      to: { ...end, y: hit ? 0.75 : 0.05 },
      enemy: true,
      life: 0.09,
    })
    r.emit('returnFire')
    if (!hit || screened) return
    this.ping = { ...end, y: 0.8 }
    r.handling.wear(r, power)
    scar(p, spot.right, spot.ahead, 4.5)
    r.emit('bullet')
    // Some rounds come through the glass.
    if (this.rng() < 0.2) this.wound(3 + r.stars * 0.6)
  }
  tick(dt) {
    this.cool = Math.max(0, this.cool - dt)
    this.marker = Math.max(0, this.marker - dt)
    this.hurt = Math.max(0, this.hurt - dt)
    this.quiet += dt
    if (this.quiet > 5) this.hp = Math.min(100, this.hp + dt * 6)
    if (this.reload > 0) {
      this.reload = Math.max(0, this.reload - dt)
      if (!this.reload) this.rounds = MAGAZINE
    }
    if (this.heal > 0) {
      this.heal = Math.max(0, this.heal - dt)
      // The dose goes in while the plunger moves, in the second half.
      if (this.heal < HEAL * 0.5) this.hp = Math.min(100, this.hp + (dt * 100) / (HEAL * 0.5))
      if (!this.heal) this.r.emit('healed')
    }
    // Progress of the current action, from 0 to 1, for the character.
    const p = this.r.foot
    if (p) {
      p.load = this.reload ? 1 - this.reload / RELOAD : 0
      p.heal = this.heal ? 1 - this.heal / HEAL : 0
    }
    this.shots = this.shots.filter((s) => (s.life -= dt) > 0)
    this.fallen = this.fallen.filter((o) => (o.fall += dt) < FALL + LIE)
    this.theft.update(dt)
  }
  // One syringe, three seconds, a full bar. No shooting or running meanwhile.
  inject() {
    if (this.heal || this.reload || this.r.wrecked || this.r.done) return false
    if (!this.kits || this.hp > 99) {
      this.r.emit(this.kits ? 'healthy' : 'noKit')
      return false
    }
    this.kits--
    this.heal = HEAL
    this.r.emit('inject')
    return true
  }
  startReload() {
    if (this.reload || this.heal || this.rounds >= MAGAZINE) return
    this.reload = RELOAD
    this.r.emit('reload')
  }
  // Follow the crosshair ray to the first officer, car, wall or the road.
  // assist widens the test for keyboards, sticks and touch screens.
  // From a car the ray comes from the camera through the mouse pointer.
  trace(assist, ray = null) {
    const p = this.r.foot || this.r.player,
      e = ray || this.eye(),
      view = ray || p
    const dx = Math.sin(view.a),
      dz = -Math.cos(view.a),
      rise = Math.tan(view.pitch)
    let best = Infinity,
      officer = null,
      head = false
    for (const o of this.targets) {
      const x = o.x - e.x,
        z = o.z - e.z
      const t = x * dx + z * dz
      if (t < e.d + 0.3 || t > 85) continue
      const side = Math.abs(z * dx - x * dz)
      const height = e.y + rise * t
      const width = assist ? 0.5 + t * 0.075 : 0.4 + t * 0.005
      if (side > width || (!assist && (height < -0.05 || height > 1.95))) continue
      if (!this.clear(p, o)) continue
      const rank = assist ? side * 6 + t * 0.2 : t
      if (rank < best) {
        best = rank
        officer = o
        head = !assist && height > 1.5
      }
    }
    if (officer) return { officer, head, to: { x: officer.x, z: officer.z, y: head ? 1.68 : 1.25 } }
    let reach = 80
    if (rise < -0.001) reach = Math.min(reach, e.y / -rise)
    const along = (t) => ({ x: e.x + dx * t, z: e.z + dz * t })
    let car = null
    for (const c of [...this.r.bots, ...this.r.traffic.cars]) {
      if (c === this.theft.jack?.car) continue
      const u = cut(along(e.d + 0.2), along(reach), c)
      if (u === null) continue
      const t = e.d + 0.2 + u * (reach - e.d - 0.2)
      if (e.y + rise * t < 1.55 && t < reach) {
        reach = t
        car = c
      }
    }
    if (!this.clear(p, along(reach))) {
      let a = e.d,
        b = reach
      car = null
      for (let i = 0; i < 11; i++) {
        const m = (a + b) / 2
        if (this.clear(p, along(m))) a = m
        else b = m
      }
      reach = a
    }
    return { officer: null, car, to: { ...along(reach), y: Math.max(0.03, e.y + rise * reach) } }
  }
  get targets() {
    return [...this.officers, ...this.theft.citizens]
  }
  // What a round of the player's does where it lands.
  strike(line) {
    const r = this.r,
      target = line.officer
    if (target) {
      target.hit = 0.16
      this.marker = 0.135
      target.hp -= line.head ? 2 : 1
      if (target.hp > 0) return
      const crew = this.officers.includes(target)
      this.officers = this.officers.filter((o) => o !== target)
      this.theft.citizens = this.theft.citizens.filter((o) => o !== target)
      this.fallen.push({ ...target, fall: 0, v: 0, hit: 0, flash: 0, down: 0, punch: 0 })
      this.target = null
      r.heat += 4
      if (!crew) return
      target.car.readyAt = r.time + 13
      r.emit('clearUnit')
    } else if (line.car) {
      this.ping = line.to
      if (r.bots.includes(line.car)) r.police.pierce(line.car, line.to)
      this.marker = 0.09
    }
  }
  // Shooting out of the window. Without a mouse the nearest crew ahead is
  // picked automatically.
  driveBy(input) {
    const r = this.r,
      p = r.player
    if (!input.fire || this.cool || this.reload || this.heal || r.wrecked || this.rounds <= 0) return
    if (r.free) r.alert()
    let ray = input.ray
    if (!ray) {
      const seen = [...r.bots.filter((c) => !c.wreck), ...this.theft.citizens]
        .map((c) => ({ c, d: distance(c, p), off: Math.abs(angle(bearing(p, c) - p.a)) }))
        .filter(({ c, d, off }) => d < 62 && off < 1.9 && this.clear(p, c))
        .sort((a, b) => a.d + a.off * 18 - b.d - b.off * 18)[0]
      ray = {
        x: p.x,
        y: 1.2,
        z: p.z,
        d: 2.7,
        a: seen ? bearing(p, seen.c) : p.a,
        pitch: seen ? -Math.atan2(0.35, Math.max(3, seen.d)) : -0.012,
      }
    }
    const line = this.trace(false, ray)
    this.cool = 0.2
    this.rounds--
    p.flash = 0.095
    const window = offset({ ...p, a: p.a - p.yaw }, -1.08, 0.35)
    this.shots.push({ from: window, y: 1.16, to: line.to, enemy: false, life: 0.1 })
    r.emit('shot')
    this.strike(line)
    r.heat += 1.2
    r.seen = true
    if (!this.rounds) this.startReload()
  }
  fight(dt, input) {
    const r = this.r,
      p = r.foot
    p.flash = Math.max(0, p.flash - dt)
    if (this.theft.jack) input = {}
    this.officers = this.officers.filter((o) => o.hp > 0 && distance(o, p) < 90 && r.bots.includes(o.car))
    for (const c of r.bots) {
      if (distance(c, p) < 48 && Math.abs(c.v) < 5) this.deploy(c)
    }
    for (const o of this.officers) {
      o.flash = Math.max(0, o.flash - dt)
      o.hit = Math.max(0, o.hit - dt)
      const dist = distance(o, p)
      o.a = bearing(o, p)
      const sight = dist < 64 && this.clear(o, p)
      const shelter = sight && this.sheltered(o, p)
      if (sight) r.seen = true
      // Work round the side when the player is tucked in behind a car.
      const advance = !sight ? 3.2 : dist > 17 ? 2.6 : dist < 7 ? -1.55 : 0
      const lateral = o.flank * (!sight ? 2.8 : shelter ? 1.7 : 0.95)
      const step = offset(o, lateral, advance)
      this.move(o, step.x - o.x, step.z - o.z, dt)
      if (o.v < 0.18) o.flank *= -1
      o.delay -= dt
      if (!sight || o.delay > 0 || dist > 45 || o.hit) continue
      o.delay = 1.36 + this.rng() * 0.95 - r.stars * 0.092
      if (shelter) {
        // The bodywork takes the round.
        const at = { x: (p.x + shelter.x) / 2, z: (p.z + shelter.z) / 2, y: 0.8 }
        this.shot(o, at, true)
        this.ping = at
        r.emit('ricochet')
        continue
      }
      const low = p.crouch >= LOW ? 0.6 : 1
      const hit = this.rng() < clamp(0.93 - dist * 0.011 - p.v * 0.055, 0.18, 0.9) * low
      const miss = offset(p, o.flank * 1.8, 0.6)
      this.shot(o, hit ? { x: p.x, z: p.z, y: 1.2 - 0.5 * p.crouch } : { ...miss, y: 1.3 }, true)
      if (hit) this.wound(10 + r.stars)
    }
    // Holding the lock swings the view round at a steady pace and stays on one
    // officer, the one closest to the crosshair when it began.
    if (!input.lock) this.lockOn = null
    else {
      if (!this.targets.includes(this.lockOn) || !this.clear(p, this.lockOn)) {
        const off = (o) => Math.abs(angle(bearing(p, o) - p.a)) * 24 + distance(o, p) * 0.3
        this.lockOn =
          this.targets
            .filter((o) => distance(o, p) < 64 && this.clear(p, o))
            .sort((a, b) => off(a) - off(b))[0] || null
      }
      if (this.lockOn) {
        const e = this.eye(),
          o = this.lockOn
        const dist = Math.max(1, Math.hypot(o.x - e.x, o.z - e.z))
        const ease = 1 - Math.exp(-8 * dt),
          most = 3.4 * dt
        this.turn(
          clamp(angle(bearing(e, o) - p.a) * ease, -most, most),
          clamp((Math.atan2(1.22 - e.y, dist) - p.pitch) * ease, -most, most),
        )
      }
    }
    const line = this.trace(!!input.assist)
    this.target = line.officer
    if (input.reload) this.startReload()
    if (input.fire && !this.cool && !this.reload && !this.heal && this.hp > 0 && this.rounds > 0) {
      // Only a round leaving the barrel exposes us. Even with the trigger
      // held, leave enough time to duck between shots.
      if (p.crouching) p.peek = 0.105
      this.cool = p.crouching ? 0.32 : 0.18
      this.rounds--
      this.shot(p, line.to, false)
      this.strike(line)
      // Muzzle climb the player can feel and pull down again.
      p.pitch = Math.min(0.5, p.pitch + 0.0045)
      r.heat += 1.5
      r.seen = true
      if (!this.rounds) this.startReload()
    }
    if (r.seen) r.last = { ...p }
  }
}
