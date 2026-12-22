import { contact, damage, motion, pole, recover, scar, strike, trunk, wall } from './contact.js'
import { LIMIT, STEP, angle, axis, bearing, cardinal, city, clear, distance, route } from './layout.js'
import { clamp } from './util.js'

const cross = (ax, az, bx, bz) => ax * bz - az * bx
export const unit = (x, z, a, role) => ({
  ...motion(1.35),
  x,
  z,
  a,
  role,
  v: 0,
  hp: 220,
  brain: 0,
  stuck: 0,
  back: 0,
  brake: false,
  goal: null,
  pace: 0,
  seen: false,
  wreck: 0,
  aim: 2,
  burst: 0,
  flash: 0,
})

// Buildings, the quay wall, trees and lamp posts. Returns the hardest blow.
export function solid(car, driver, onHit = () => {}) {
  const body = car.a - car.yaw
  const sn = Math.abs(Math.sin(body)),
    cs = Math.abs(Math.cos(body))
  const rx = driver ? 1.06 * cs + 2.4 * sn : 1.75
  const rz = driver ? 1.06 * sn + 2.4 * cs : 1.75
  const face = (nx, nz, amount) => {
    car.x += nx * amount
    car.z += nz * amount
    const speed = wall(car, nx, nz)
    if (speed < 1.7) return
    const across = -(nx * Math.cos(body) + nz * Math.sin(body)),
      along = -(nx * Math.sin(body) - nz * Math.cos(body))
    const nose = Math.abs(along) > 0.5
    onHit(speed, {
      lateral: nose ? across * 0.7 : Math.sign(across) * 1.05,
      forward: nose ? 2.3 * Math.sign(along) : along * 1.8,
      side: Math.abs(across) < 0.08 ? 0 : Math.sign(across),
    })
  }
  for (const o of city.blocks) {
    const dx = car.x - o.x,
      dz = car.z - o.z
    const x = o.w / 2 + rx - Math.abs(dx),
      z = o.d / 2 + rz - Math.abs(dz)
    if (x <= 0 || z <= 0) continue
    if (x < z) face(Math.sign(dx) || 1, 0, x)
    else face(0, Math.sign(dz) || 1, z)
  }
  for (const s of [-1, 1]) {
    if (s * car.x > LIMIT - rx) face(-s, 0, s * car.x - LIMIT + rx)
    if (s * car.z > LIMIT - rz) face(0, -s, s * car.z - LIMIT + rz)
  }
  for (const o of city.posts) {
    const hit = pole(car, o.x - car.x, o.z - car.z, o.r)
    if (!hit) continue
    car.x += hit.nx * hit.depth
    car.z += hit.nz * hit.depth
    const speed = trunk(car, hit)
    if (speed > 1.7) onHit(speed, hit, o)
  }
}

export class Police {
  constructor(race) {
    this.r = race
    this.plan = 0
    this.wait = 0
  }
  get active() {
    return this.r.bots.filter((c) => !c.wreck && !(c.readyAt > this.r.time))
  }
  hurt(c, dv, byPlayer) {
    if (c.wreck) return
    c.hp -= damage(dv) * 1.15
    if (c.hp > 0) return
    c.wreck = 0.001
    c.seen = false
    c.post = null
    this.r.emit('copDown', byPlayer)
    if (byPlayer) {
      this.r.downed++
      this.r.heat += 3
    }
  }

  // The player's pistol against a patrol car.
  pierce(c, at) {
    const x = at.x - c.x,
      z = at.z - c.z,
      a = c.a - c.yaw
    scar(c, x * Math.cos(a) + z * Math.sin(a), x * Math.sin(a) - z * Math.cos(a), 5)
    if (c.wreck) return
    c.hp -= 14
    if (c.hp <= 0) {
      c.hp = 1
      this.hurt(c, 60, true)
    }
  }

  // The nearest pursuers go round both sides instead of queueing behind.
  // One stays on the rear bumper, the rest race ahead through side streets.
  assign(p) {
    const f = Math.sin(p.a),
      g = -Math.cos(p.a)
    const near = []
    for (const c of this.active) {
      if (c.role === 'block') continue
      c.ahead = (c.x - p.x) * f + (c.z - p.z) * g
      c.across = -(c.x - p.x) * g + (c.z - p.z) * f
      if (c.seen && distance(c, p) < 95) near.push(c)
      else c.slot = c.role === 'tail' ? 'tail' : 'cut'
    }
    near.sort((a, b) => b.ahead - a.ahead)
    const taken = { left: 0, right: 0, tail: 0 }
    for (const c of near) {
      if (c.ahead > 24) {
        c.slot = 'cut'
        continue
      }
      let slot = c.across < 0 ? 'left' : 'right'
      const other = slot === 'left' ? 'right' : 'left'
      if (taken[slot] > taken[other]) slot = other
      if (taken.left && taken.right && !taken.tail) slot = 'tail'
      taken[slot]++
      c.slot = slot
    }
  }

  // Decide where to go. Runs a few times a second for each unit, so every
  // crew reacts with a short human delay.
  think(c, i, p) {
    const r = this.r
    const dist = distance(p, c)
    const f = Math.sin(p.a),
      g = -Math.cos(p.a)
    c.seen = dist < 92 + r.stars * 12 && clear(p, c)
    c.cover = null
    c.press = false
    const known = c.seen || r.seen ? p : r.last
    const kf = Math.sin(known.a),
      kg = -Math.cos(known.a)
    const top = 46 + r.stars * 3.4 + (dist > 80 ? 5 : 0)
    const speed = Math.max(0, known.v)
    const ahead = (c.x - known.x) * kf + (c.z - known.z) * kg,
      across = -(c.x - known.x) * kg + (c.z - known.z) * kf
    c.ahead = ahead
    c.across = across

    if (c.post) {
      if (c.until < r.time || (ahead < -6 && dist < 60)) {
        c.post = null
        c.role = 'cut'
      } else if (distance(c, c.post) > 5.2 && !c.parked) {
        this.go(c, c.post, Math.min(40, Math.sqrt(2 * 24 * Math.max(0, distance(c, c.post) - 3.4))))
        return
      } else {
        // Parked across the street. Roll back and forth to stay in the way.
        c.parked = true
        c.cover = this.slide(c, p, c.share || 0, c.post, 13)
        if (c.cover === null) c.cover = 0
        return
      }
    }
    if (!c.seen && !r.seen) {
      // Fan out over the streets the car could have taken from the last sighting.
      const spread = ((i % 3) - 1) * STEP * Math.min(1, r.lost / 3.2)
      const run = Math.min(STEP * 2.2, 24 + r.lost * Math.max(26, speed * 0.8))
      const aim = { x: known.x + kf * run - kg * spread, z: known.z + kg * run + kf * spread }
      const node = { x: axis(aim.x), z: axis(aim.z) }
      this.go(c, route(c, r.lost < 1 ? known : node), top, node)
      return
    }
    const slow = Math.abs(p.v) < 10
    if (c.seen && slow && dist < 19) {
      // Boxed in. Close the way out in front, lean on the doors elsewhere.
      const heading = Math.abs(cross(Math.sin(c.a), -Math.cos(c.a), f, g))
      const front = p.v < -1 ? ahead < -3 : ahead > 2.6
      if (front && heading > 0.56) {
        c.cover = this.slide(c, p, 0, null, 40)
        if (c.cover !== null) return
      }
      if (front && dist > 5.4) {
        // Swing broadside across the bonnet.
        const side = Math.sign(across) || (i % 2 ? 1 : -1)
        this.go(c, { x: p.x + f * 6.2 + g * side * 3.4, z: p.z + g * 6.2 - f * side * 3.4 }, 13)
        return
      }
      c.press = true
      this.go(
        c,
        { x: p.x + f * (ahead > 0 ? 2 : -1), z: p.z + g * (ahead > 0 ? 2 : -1) },
        dist > 7 ? 11 : 3.4,
      )
      return
    }
    if (c.seen && dist < 95) {
      const side = c.slot === 'left' ? -1 : 1
      if (ahead > 5.5 && ahead < 48 && speed > 9) {
        // In front: move over into the player's path, then stand on the brakes.
        const drift = clamp((r.turnRate || 0) * speed * 0.55, -7, 7)
        const run = 9 + speed * 0.3
        const lane = clamp(drift, -9, 9)
        const covered = Math.abs(across - lane) < 2.6
        let aim = {
          x: known.x + kf * (ahead + run) - kg * lane,
          z: known.z + kg * (ahead + run) + kf * lane,
        }
        if (!clear(c, aim, 1.5)) aim = { x: c.x + kf * run, z: c.z + kg * run }
        this.go(
          c,
          aim,
          covered ? Math.max(6, speed * (ahead < 22 ? 0.84 - r.stars * 0.065 : 0.88)) : speed * 0.97,
        )
        c.cutting = true
        return
      }
      if (c.slot === 'left' || c.slot === 'right') {
        // Draw level, then get half a length in front before turning in.
        let gap = 4.3
        const point = (w) => ({
          x: known.x + kf * (18 + speed * 0.3) - kg * side * w,
          z: known.z + kg * (18 + speed * 0.3) + kf * side * w,
        })
        while (gap > 2 && !clear(known, point(gap), 1.6)) gap -= 1.1
        const aim = point(gap)
        if (clear(c, aim, 1.5)) {
          this.go(c, aim, Math.min(top + 6, speed + clamp(14 - ahead * 0.8, 6, 20)))
          return
        }
      }
      if (c.slot === 'tail' && ahead > -34) {
        // Aim at a rear corner to turn the car round.
        const corner = (i % 2 ? 1 : -1) * 1.25
        const lead = clamp(-ahead / 60, 0, 0.4)
        const aim = {
          x: known.x + kf * (speed * lead - 1.2) - kg * corner,
          z: known.z + kg * (speed * lead - 1.2) + kf * corner,
        }
        if (clear(c, aim, 1.4)) {
          this.go(c, aim, Math.min(top + 4, speed + 7 + r.stars))
          return
        }
      }
    }
    // Head for the next crossing the player is likely to reach.
    let lead = c.slot === 'tail' ? 0.3 : clamp(dist / 48, 0.4, 2.6)
    if (ahead > 40) lead = clamp(ahead / Math.max(20, speed + 25), 0.3, 2.2)
    let aim = { x: known.x + kf * speed * lead, z: known.z + kg * speed * lead }
    if (!clear(known, aim, 1.5)) aim = known
    const next = route(c, aim)
    this.go(c, next, top, next === aim ? null : aim)
  }
  // then is the point after a junction. Only slow down when there is a corner.
  go(c, goal, pace, then = null) {
    c.goal = goal
    c.pace = pace
    c.cutting = false
    c.corner = 0
    if (then && distance(goal, then) > 4) {
      c.corner = clamp(Math.abs(angle(bearing(goal, then) - bearing(c, goal))) / 1.4, 0, 1)
    }
  }
  // Where along its own axis a parked car has to stand to meet the player.
  slide(c, p, share, post, reach) {
    const lead = p.a + clamp(this.r.turnRate || 0, -1.6, 1.6) * 0.32
    const f = Math.sin(lead) * (p.v < -1 ? -1 : 1),
      g = -Math.cos(lead) * (p.v < -1 ? -1 : 1)
    const ux = Math.sin(c.a),
      uz = -Math.cos(c.a)
    const slope = cross(ux, uz, f, g)
    if (Math.abs(slope) < 0.42) return null
    const to = cross(c.x - p.x, c.z - p.z, ux, uz) / cross(f, g, ux, uz)
    if (to < 0 || to > 95) return null
    let t = cross(p.x - c.x, p.z - c.z, f, g) / slope + share
    if (post) {
      const from = (post.x - c.x) * ux + (post.z - c.z) * uz
      t = clamp(t, from - reach, from + reach)
    }
    return Math.abs(t) < 0.35 ? 0 : t
  }

  steer(c, i, dt) {
    const r = this.r,
      p = r.foot || r.player
    if (c.cover !== null && c.cover !== undefined) {
      const want = clamp(c.cover * 3.4, -11, 13)
      c.brake = Math.abs(want) < 0.5
      const before = c.v
      c.v += clamp(want - c.v, -30 * dt, 30 * dt)
      c.cover -= ((before + c.v) / 2) * dt
      return
    }
    if (!c.goal) return
    const heading = bearing(c, c.goal)
    let delta = angle(heading - c.a)
    const gap = distance(c, c.goal)
    let goal = c.pace
    if (c.corner > 0.12) goal = Math.min(goal, Math.sqrt((50 - 31 * c.corner) ** 2 + 2 * 27 * gap))
    goal /= 1 + Math.max(0, Math.abs(delta) - 0.12) * 0.95
    // Weave round traffic, trees and wrecks on the way.
    const sn = Math.sin(c.a),
      cs = -Math.cos(c.a),
      reach = 9 + Math.abs(c.v) * 0.62
    let dodge = 0
    const avoid = (o, width) => {
      const x = o.x - c.x,
        z = o.z - c.z
      if (Math.abs(x) > reach || Math.abs(z) > reach) return
      const forward = x * sn + z * cs
      const lateral = -x * cs + z * sn
      if (forward < 1.5 || forward > reach || Math.abs(lateral) > width) return
      if (forward > gap + 3) return
      const k = (1 - Math.abs(lateral) / width) * (1 - forward / reach)
      dodge -= (Math.sign(lateral) || 1) * (0.35 + 0.75 * k)
      if (k > 0.55 && c.v > 25) goal = Math.min(goal, 25)
    }
    for (const o of city.posts) avoid(o, 1.9)
    for (const o of r.traffic.cars) if (!o.gone) avoid(o, 2.9)
    for (const [j, o] of r.bots.entries()) if (j !== i && (o.wreck || o.cover === 0 || j < i)) avoid(o, 2.5)
    delta += clamp(dodge, -0.9, 0.9)
    if (c.stuck > 0.5) {
      c.back = 0.75
      c.turn = Math.sign(delta) || 1
      c.stuck = 0
    }
    c.back -= dt
    if (c.back > 0) goal = -11
    c.brake = c.v > goal + 3
    const hold = 1 - 0.75 * c.adrift
    c.v += clamp(goal - c.v, -34 * dt * hold, (15 + r.stars * 1.7) * dt * hold)
    const speed = Math.abs(c.v)
    const most = Math.min(2.7, 88 / Math.max(speed, 1))
    const turn = clamp(delta * 4, -most, most) * (1 - (0.8 * c.grace) / 0.24) * (1 - 0.85 * c.adrift)
    c.a = angle(c.a + (c.back > 0 ? -c.turn * 1.5 : turn) * dt * Math.min(1, speed / 3.4))
    c.stuck = goal > 7 && speed < 3 && !c.press && distance(c, p) > 7 ? c.stuck + dt : 0
  }

  // Crews lean out of the window and fire short bursts at the car.
  shoot(c, dt, p, budget) {
    const r = this.r
    c.flash = Math.max(0, c.flash - dt)
    c.aim -= dt
    if (c.aim > 0 || r.time < 5 || r.wrecked || r.foot) return 0
    const dist = distance(c, p)
    if (!c.seen || dist > 62 || budget <= 0) {
      c.burst = 0
      c.aim = Math.max(c.aim, 0.35)
      return 0
    }
    if (!c.burst) c.burst = 3
    c.burst--
    c.aim = c.burst ? 0.14 : 2.7 - r.stars * 0.24 + r.rng() * 0.9
    // Crossing the line of fire quickly is harder to hit than driving away.
    const bear = bearing(c, p)
    const sweep = Math.abs(Math.sin(p.a - bear) * p.v - Math.sin(c.a - bear) * c.v) / Math.max(6, dist)
    const chance = clamp(0.5 - dist * 0.0062 - sweep * 0.22 - Math.abs(r.handling.slide) * 0.16, 0.06, 0.6)
    r.street.volley(c, p, r.rng() < chance, 1.6 + r.stars * 0.4)
    return 1
  }

  patrol(dt) {
    const r = this.r,
      p = r.foot || r.player
    this.plan -= dt
    if (this.plan <= 0) {
      this.plan = 0.35
      this.assign(p)
    }
    let spotted = false,
      guns = Math.ceil(r.stars / 2)
    for (const c of r.bots) if (c.burst && c.seen) guns--
    for (const [i, c] of r.bots.entries()) {
      recover(c, dt, 0, true)
      c.yaw = -c.deflection + c.swing
      const off = c.wreck || c.readyAt > r.time
      if (off) {
        // A disabled crew cannot see, shoot or arrest. The car stays solid.
        if (c.wreck) c.wreck += dt
        c.seen = false
        c.burst = 0
        c.cover = null
        c.brake = !c.wreck
        c.v -= clamp(c.v, -13 * dt, 13 * dt)
      } else if (r.foot && (distance(p, c) < 32 || r.street.officers.some((o) => o.car === c))) {
        c.v -= clamp(c.v, -30 * dt, 30 * dt)
        c.brake = true
        c.seen = false
        continue
      } else {
        c.brain -= dt
        if (c.brain <= 0) {
          c.brain = 0.1 + r.rng() * 0.07
          this.think(c, i, p)
        }
        if (c.seen) spotted = true
        this.steer(c, i, dt)
        guns -= this.shoot(c, dt, p, c.burst ? 1 : guns)
      }
      c.x += (Math.sin(c.a) * c.v + Math.cos(c.a) * c.kick) * dt
      c.z += (-Math.cos(c.a) * c.v + Math.sin(c.a) * c.kick) * dt
      solid(c, false, (speed, hit) => {
        scar(c, hit.lateral, hit.forward, speed)
        this.hurt(c, speed, c.rammed > r.time)
      })
      for (let j = r.foot ? 0 : -1; j < i; j++) this.touch(j < 0 ? r.player : r.bots[j], c)
    }
    r.seen = spotted
    if (spotted) r.last = { ...p }
  }
  touch(a, c) {
    const r = this.r
    const hit = contact(a, c)
    if (!hit) return
    const { nx, nz, depth } = hit
    const share = c.mass / (a.mass + c.mass)
    a.x += nx * depth * share
    a.z += nz * depth * share
    c.x -= nx * depth * (1 - share)
    c.z -= nz * depth * (1 - share)
    const at = { x: c.x + hit.x, z: c.z + hit.z }
    const blow = strike(a, c, hit)
    if (a.driver) r.grind(hit, at)
    if (blow) {
      r.clash(at, Math.max(blow.p, blow.c), a.driver)
      if (a.driver) {
        r.handling.smash(r, blow.p, hit, 0)
        c.rammed = r.time + 1.5
      } else {
        scar(a, hit.lateral, hit.forward, blow.p, hit.patch)
        this.hurt(a, blow.p, a.rammed > r.time)
      }
      scar(c, hit.lateral2, hit.forward2, blow.c, hit.patch)
      this.hurt(c, blow.c, !!a.driver || c.rammed > r.time)
    }
    if (a.driver) r.solid()
    else solid(a, false)
    solid(c, false)
  }

  // Dispatch out of side streets so a unit can arrive across the predicted route.
  dispatch(role) {
    const r = this.r,
      p = r.foot || r.player,
      a = cardinal(p.a),
      fx = Math.round(Math.sin(a)),
      fz = -Math.round(Math.cos(a))
    const sign = r.rng() > 0.5 ? 1 : -1
    const lead = role === 'tail' ? -90 : Math.max(122, p.v * (role === 'block' ? 3.3 : 2.65))
    const x = axis(p.x + fx * lead),
      z = axis(p.z + fz * lead)
    const side = role === 'tail' ? 8 : role === 'block' ? 40 : 64
    const at = (s) => ({ x: x - fz * side * s, z: z + fx * side * s })
    const s = Math.max(Math.abs(at(sign).x), Math.abs(at(sign).z)) < LIMIT ? sign : -sign
    const spot = at(s)
    const c = unit(spot.x, spot.z, role === 'tail' ? a : a - (s * Math.PI) / 2, role)
    if (distance(c, p) < 48 || r.bots.some((o) => distance(o, c) < 6)) return false
    c.v = role === 'tail' ? 30 : 17
    c.slot = role === 'tail' ? 'tail' : 'cut'
    if (role === 'block') {
      const lane = clamp((p.x - x) * -fz + (p.z - z) * fx, -11, 11)
      const twin = at(-s)
      const pair = r.stars >= 2 && r.bots.length < 8 && Math.max(Math.abs(twin.x), Math.abs(twin.z)) < LIMIT
      const target = (v) => ({ x: x - fz * v, z: z + fx * v })
      const width = 2.9
      c.post = target(lane + (pair ? s * width : 0))
      c.until = r.time + 9
      // Along its own axis this car covers the half nearer to its own side.
      c.share = pair ? -width : 0
      if (pair) {
        const m = unit(twin.x, twin.z, a + (s * Math.PI) / 2, role)
        m.post = target(lane - s * width)
        m.until = c.until
        m.share = -width
        m.v = 17
        m.slot = 'cut'
        r.bots.push(m)
      }
    }
    r.bots.push(c)
    return true
  }
  // Wrecks fade from the dispatcher's books once they are out of the way.
  sweep(p) {
    const r = this.r
    r.bots = r.bots.filter((c) => {
      const d = distance(c, p)
      return d < 430 && !(c.wreck > 7 && d > 70) && !(c.wreck > 16 && !clear(c, p))
    })
  }
  reinforce(dt) {
    const r = this.r,
      p = r.foot || r.player
    r.blockAt -= dt
    this.wait -= dt
    this.sweep(p)
    const strength = this.active.length
    if (this.wait <= 0 && r.bots.length < 9 && strength < Math.min(8, r.stars + 2)) {
      this.wait = 6 - r.stars * 0.8
      const behind = this.active.filter((c) => c.role === 'tail').length
      this.dispatch(behind < 2 ? 'tail' : 'cut')
    }
    if (!r.foot && r.blockAt < 0 && Math.abs(p.v) > 12) {
      r.bots = r.bots.filter((c) => c.wreck || c.role !== 'block' || distance(c, p) < 90)
      // Make room by standing down the furthest straggler.
      if (r.bots.length > 7) {
        const far = [...r.bots].sort((a, b) => distance(b, p) - distance(a, p))[0]
        if (distance(far, p) > 120) r.bots.splice(r.bots.indexOf(far), 1)
      }
      if (r.bots.length < 9 && this.dispatch('block')) r.emit('block')
      r.blockAt = 14 - r.stars * 1.7
    }
  }
}
