import * as T from 'three'
import { V, group, texture, basic, lit, glow, clamp } from './util.js'

const FIRE = [0xfff0a8, 0xffb43c, 0xff6a1c]
// Many small copies of one shape in a single draw call.
function swarm(root, geometry, material, n) {
  const o = new T.InstancedMesh(geometry, material, n)
  o.frustumCulled = false
  o.count = 0
  root.add(o)
  const items = Array.from({ length: n }, () => {
    const i = new T.Object3D()
    i.velocity = V()
    i.spin = V()
    i.life = 0
    i.tint = new T.Color(0xffffff)
    i.visible = false
    return i
  })
  items.show = () => {
    let count = 0
    for (const i of items)
      if (i.visible) {
        i.updateMatrix()
        o.setMatrixAt(count, i.matrix)
        o.setColorAt(count++, i.tint)
      }
    if (!count && !o.count) return
    o.count = count
    o.instanceMatrix.needsUpdate = true
    if (o.instanceColor) o.instanceColor.needsUpdate = true
  }
  return items
}
const SCRAP = [0x23263c, 0x9b9dab, 0xd5efff, 0x3a3d52]
// Ground marks follow the two rear contact patches, including the yaw of the body.
export class Effects {
  constructor(scene) {
    this.root = group(scene)
    this.sparks = swarm(this.root, new T.BoxGeometry(0.022, 0.026, 0.67), basic(0xffffff), 130)
    this.debris = swarm(
      this.root,
      new T.BoxGeometry(1, 1, 1),
      lit(0xffffff, { metalness: 0.35, roughness: 0.4 }),
      110,
    )
    for (const [i, o] of this.debris.entries()) {
      o.tint.setHex(SCRAP[i % 4])
      o.scale.set(0.05 + (i % 5) * 0.055, 0.03, 0.07 + (i % 7) * 0.05)
    }
    this.flares = Array.from({ length: 6 }, () => {
      const o = glow(this.root, 0xffd08a, 0, 0, 0, 1, 1)
      o.velocity = V()
      return o
    })
    const mist = texture(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      g.addColorStop(0, '#ffffffcc')
      g.addColorStop(0.46, '#ffffff69')
      g.addColorStop(1, '#ffffff00')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    })
    this.puffs = []
    for (let i = 0; i < 130; i++) {
      const o = new T.Sprite(new T.SpriteMaterial({ map: mist, depthWrite: false, transparent: true }))
      o.velocity = V()
      this.root.add(o)
      this.puffs.push(o)
    }
    this.flames = Array.from({ length: 34 }, () => {
      const o = glow(this.root, FIRE[1], 0, 0, 0, 1, 1)
      o.velocity = V()
      return o
    })
    this.traces = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1),
      basic(0x0a0913, { transparent: true, opacity: 0.57, depthWrite: false, side: T.DoubleSide }),
      420,
    )
    this.traces.frustumCulled = false
    this.root.add(this.traces)
    this.tmp = new T.Object3D()
    this.reset()
  }
  reset() {
    this.traces.count = this.marker = 0
    this.last = null
    this.lastHit = 0
    this.blown = false
    this.beat = 0
    for (const o of [...this.sparks, ...this.puffs, ...this.debris, ...this.flames, ...this.flares]) {
      o.life = 0
      o.visible = false
    }
  }
  puff(at, { color = 0xdee7ff, life = 0.48, size = 0.83, grow = 5.7, rise = 1.74, alpha = 0.64 } = {}) {
    const o = this.puffs.find((f) => f.life <= 0)
    if (!o) return
    o.visible = true
    o.life = o.span = life
    Object.assign(o, { size, grow, rise, alpha })
    o.position.copy(at)
    o.material.color.setHex(color)
    o.material.rotation = Math.random() * 6
  }
  flame(at, size = 1, life = 0.3) {
    const o = this.flames.find((f) => f.life <= 0)
    if (!o) return
    o.visible = true
    o.life = o.span = life * (0.7 + Math.random() * 0.6)
    o.size = size * (0.7 + Math.random() * 0.6)
    o.position.copy(at)
    o.velocity.set(Math.random() - 0.5, 1.6 + Math.random() * 2.2, Math.random() - 0.5)
    o.material.color.setHex(FIRE[Math.floor(Math.random() * 3)])
  }
  scatter(at, count, power) {
    for (const o of this.debris) {
      if (o.life > 0) continue
      if (count-- <= 0) break
      o.life = 1.6 + Math.random() * 1.9
      o.visible = true
      o.floor = at.y - 0.5
      o.position.copy(at)
      const a = Math.random() * 7
      o.velocity.set(
        Math.cos(a) * power * Math.random(),
        1.5 + Math.random() * power * 0.7,
        Math.sin(a) * power * Math.random(),
      )
      o.spin.set(Math.random() * 16 - 8, Math.random() * 16 - 8, Math.random() * 16 - 8)
    }
  }
  spark(at, count, frame = null, side = 0) {
    for (const o of this.sparks) {
      if (o.life > 0) continue
      if (count-- <= 0) break
      o.life = 0.06 + Math.random() * 0.25
      o.position.copy(at)
      if (frame) o.quaternion.copy(frame)
      else o.rotation.set(Math.random() * 3, Math.random() * 6, 0)
      o.velocity
        .set(-side * Math.random() * 5 + Math.random() * 4 - 2, Math.random() * 6, 3 + Math.random() * 6)
        .applyQuaternion(o.quaternion)
      o.rotateX(-Math.random() * 0.27)
      o.visible = true
    }
  }
  // Two cars meet: a flash, hot metal, torn trim and a cloud of dust.
  crash(at, power) {
    const k = clamp(power / 24, 0.1, 1)
    this.spark(at, 6 + k * 46)
    if (power > 5) this.scatter(at, 2 + k * 26, 3 + k * 9)
    if (power > 4) {
      const o = this.flares.find((f) => f.life <= 0)
      if (o) {
        o.visible = true
        o.life = o.span = 0.07 + k * 0.09
        o.size = 1.4 + k * 4.4
        o.position.copy(at)
      }
    }
    if (power > 7)
      for (let i = 0; i < 2 + k * 6; i++)
        this.puff(at.clone().add(V(Math.random() - 0.5, Math.random() * 0.4, Math.random() - 0.5)), {
          color: 0x9a96a6,
          life: 0.5 + k * 0.6,
          size: 0.6,
          grow: 4 + k * 3,
          alpha: 0.28 + k * 0.25,
        })
  }
  // Rubber smoke behind every car that is sliding, not only the player's.
  sliding(race, dt) {
    this.smoke = (this.smoke || 0) + dt
    if (this.smoke < 0.06) return
    this.smoke = 0
    const p = race.foot || race.player
    for (const c of [...race.bots, ...(race.traffic?.cars || [])]) {
      if (!c.adrift || Math.abs(c.kick) < 3.5 || c.air > 0.1) continue
      const body = c.a - c.yaw,
        s = Math.sin(body),
        k = Math.cos(body)
      const far = race.chase ? Math.hypot(c.x - p.x, c.z - p.z) : Math.abs(race.tr.gap(c.d, p.d))
      if (far > 90) continue
      for (const x of [-0.9, 0.9]) {
        const right = x * k - 1.5 * s,
          ahead = x * s + 1.5 * k
        this.puff(
          race.chase ? V(c.x + right, 0.2, c.z + ahead) : race.tr.point(c.d - ahead, c.x + right, 0.2),
          { life: 0.6, size: 0.7, grow: 5, alpha: 0.42 },
        )
      }
    }
  }
  // Worn engines smoke, dying ones burn. Applies to every car on screen.
  engine(race, dt) {
    this.beat += dt
    if (this.beat < 0.055) return
    this.beat = 0
    const { player: p, tr } = race
    const at = (c, ahead, h) => {
      if (!race.chase) {
        const a = c.a || 0
        return tr.point(c.d + Math.cos(a) * ahead, c.x + Math.sin(a) * ahead, h + c.air)
      }
      return V(c.x + Math.sin(c.a - c.yaw) * ahead, h, c.z - Math.cos(c.a - c.yaw) * ahead)
    }
    const smoke = (c, level, burning, engulfed = false) => {
      if (level > 0.3 && Math.random() < level * 1.1) {
        const dark = clamp((level - 0.45) * 2, 0, 1)
        this.puff(at(c, 1.55, 0.95), {
          color: dark > 0.55 ? 0x17151f : dark > 0.1 ? 0x575664 : 0xc9cbd8,
          life: 0.8 + level * 0.6,
          size: 0.42,
          grow: 2.4 + level,
          rise: 2.2,
          alpha: 0.28 + level * 0.32,
        })
      }
      if (engulfed) for (let i = 0; i < 2; i++) this.flame(at(c, Math.random() * 3.6 - 1.8, 1.05), 1.9)
      if (burning) {
        this.flame(at(c, 1.2 + Math.random() * 0.8, 0.85), 1.5)
        this.flame(at(c, 1 + Math.random(), 1), 1.1)
      }
    }
    const { shape } = race.handling
    smoke(
      p,
      race.wrecked ? 1 : clamp((0.66 - shape) / 0.6, 0, 1),
      race.wrecked || shape < 0.17,
      race.wrecked || p.dead,
    )
    for (const c of [...race.bots, ...(race.traffic?.cars || [])]) {
      if (c.wear < 0.3 && !c.wreck) continue
      const near = race.chase
        ? Math.hypot(c.x - (race.foot || p).x, c.z - (race.foot || p).z)
        : Math.abs(tr.gap(c.d, p.d))
      if (near < 95) smoke(c, c.wreck ? 1 : Math.min(0.75, c.wear), c.wreck > 0 && c.wreck < 9)
    }
  }
  step(race, dt) {
    const { player: p, tr, handling: h } = race
    // On a circuit the body also carries its heading relative to the road.
    const turn = race.chase ? p.yaw : p.yaw - p.a
    const sn = Math.sin(turn),
      cs = Math.cos(turn)
    const local = (ahead, x, y) => tr.point(p.d + ahead * cs + x * sn, p.x + x * cs - sn * ahead, y)
    const surface = race.chase ? null : tr.under(p.x)
    const sliding = Math.abs(p.deflection) > 0.13 || Math.abs(p.kick) > 4.4
    const skid = (sliding || Math.abs(h.slide) > 0.2 || (p.brake && p.v > 26)) && p.air < 0.05
    const dusty = surface?.dust && Math.abs(p.v) > 9 && p.air < 0.05
    if (skid || dusty) {
      const patches = [-0.9, 0.9].map((x) => local(-1.51, x, 0.048))
      const dist = this.last?.[0].distanceTo(patches[0]) ?? 0
      if (dist > (skid ? 0.31 : 1.5) || !this.last) {
        for (let i = 0; i < 2; i++) {
          const end = patches[i]
          if (skid && this.last && dist < 12) {
            const from = this.last[i],
              dir = end.clone().sub(from)
            const o = this.tmp
            o.position.lerpVectors(from, end, 0.5)
            const up = V(0, 1, 0).applyQuaternion(tr.sample(p.d).q)
            const right = dir.clone().cross(up).normalize()
            o.scale.set(0.26, dir.length() + 0.056, 1)
            o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right, dir.normalize(), up))
            o.updateMatrix()
            this.traces.setMatrixAt(this.marker, o.matrix)
            this.marker = (this.marker + 1) % 420
            this.traces.count = Math.min(420, this.traces.count + 1)
            this.traces.instanceMatrix.needsUpdate = true
          }
          end.y += 0.19
          this.puff(
            end,
            dusty
              ? {
                  color: surface.dust,
                  life: 0.75,
                  size: 0.7,
                  grow: race.offroad ? 5.4 : 4,
                  rise: 1.3,
                  alpha: race.offroad ? 0.6 : 0.38,
                }
              : {},
          )
        }
        this.last = patches.map((v) => v.clone().setY(v.y - 0.19))
      }
    } else this.last = null
    this.engine(race, dt)
    this.sliding(race, dt)
    const spot = (c, h) => (race.chase ? V(c.x, h, c.z) : tr.point(c.d, c.x, h))
    for (const c of race.clashes) this.crash(spot(c, 0.55), c.power)
    race.clashes.length = 0
    const rub = race.grinding
    if (rub) {
      rub.life -= dt
      if (Math.random() < dt * 70) this.spark(spot(rub, 0.5), 1 + Math.min(4, rub.speed * 0.2))
      if (rub.life <= 0) race.grinding = null
    }
    for (const o of this.flares)
      if (o.visible) {
        o.life -= dt
        const k = clamp(o.life / o.span, 0, 1)
        o.scale.setScalar(o.size * (1.3 - k * 0.3))
        o.material.opacity = k
        o.visible = o.life > 0
      }
    for (const o of this.puffs)
      if (o.visible) {
        o.life -= dt
        o.position.y += dt * o.rise
        o.scale.setScalar(o.size + (o.span - o.life) * o.grow)
        o.material.opacity = clamp(o.life / o.span, 0, 1) * o.alpha
        o.visible = o.life > 0
      }
    for (const o of this.flames)
      if (o.visible) {
        o.life -= dt
        o.position.addScaledVector(o.velocity, dt)
        const k = clamp(o.life / o.span, 0, 1)
        o.scale.setScalar(o.size * (1.6 - k * 0.6))
        o.material.opacity = k
        o.visible = o.life > 0
      }
    for (const o of this.debris)
      if (o.visible) {
        o.life -= dt
        o.velocity.y -= dt * 17
        o.position.addScaledVector(o.velocity, dt)
        if (o.position.y < o.floor) {
          o.position.y = o.floor
          o.velocity.multiplyScalar(0.55)
          o.velocity.y = Math.abs(o.velocity.y) * 0.5
          o.spin.multiplyScalar(0.6)
        }
        o.rotation.x += o.spin.x * dt
        o.rotation.y += o.spin.y * dt
        o.rotation.z += o.spin.z * dt
        o.visible = o.life > 0
      }
    for (const o of this.sparks)
      if (o.visible) {
        o.life -= dt
        o.velocity.y -= dt * 14
        o.position.addScaledVector(o.velocity, dt)
        o.scale.z = Math.max(0.01, o.life * 5)
        o.tint.setRGB(1, 0.45 + o.life * 1.9, 0.12 + o.life * 1.6)
        o.visible = o.life > 0
      }
    if (race.hit > this.lastHit && !race.impactCar) {
      const side = race.impactSide,
        power = race.impactStrength
      const at = local(
        race.impactPoint?.forward ?? 0.7,
        race.impactPoint?.lateral ?? side * 1.07,
        0.5 + p.air,
      )
      this.spark(at, power * 40, tr.sample(p.d).q, side)
      if (power > 0.3) this.scatter(at, power * 20, 3 + power * 7)
      if (power > 0.55)
        for (let i = 0; i < 7; i++)
          this.puff(at, { color: 0x8d8a96, life: 0.7, size: 0.7, grow: 5, alpha: 0.5 })
    }
    this.lastHit = race.hit
    const ping = race.street?.ping
    if (ping) {
      this.spark(V(ping.x, ping.y, ping.z), 7)
      race.street.ping = null
    }
    const blast = race.blast
    race.blast = null
    if ((race.wrecked && !this.blown) || blast) {
      const at = blast ? V(blast.x, 0.9, blast.z) : local(0.4, 0, 0.9 + p.air)
      for (let i = 0; i < 16; i++)
        this.flame(
          at.clone().add(V(Math.random() * 3 - 1.5, Math.random(), Math.random() * 3 - 1.5)),
          5.4,
          0.55,
        )
      for (let i = 0; i < 20; i++)
        this.puff(at.clone().add(V(Math.random() * 3 - 1.5, Math.random() * 1.5, Math.random() * 3 - 1.5)), {
          color: 0x1a1720,
          life: 1.6,
          size: 1.4,
          grow: 3.6,
          rise: 3,
          alpha: 0.72,
        })
      this.scatter(at, 36, 13)
    }
    this.blown = !!race.wrecked
    this.sparks.show()
    this.debris.show()
  }
}
