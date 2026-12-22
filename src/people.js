import * as T from 'three'
import { V, group, lit, basic, box, mesh, texture, glow, clamp, mix } from './util.js'
import { shadow } from './car.js'
import { FALL } from './street.js'

const oval = new T.SphereGeometry(1, 16, 12)
function ellipsoid(g, m, x, y, z, w, h, d) {
  const o = mesh(g, oval, m, x, y, z)
  o.scale.set(w, h, d)
  return o
}
const tube = new T.CylinderGeometry(0.88, 1, 1, 10)
function limb(g, m, a, b, r) {
  const mid = a.clone().lerp(b, 0.5)
  const o = mesh(g, tube, m, ...mid.toArray())
  o.scale.set(r, a.distanceTo(b), r)
  o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())
  return o
}
const black = lit(0x121326, { roughness: 0.67 }),
  graphite = lit(0x30334a),
  trim = basic(0xf8f4dd)
const joint = lit(0x262540),
  visor = lit(0x101838, { metalness: 0.57, roughness: 0.16 })
const red = lit(0xe33325),
  blue = lit(0x204793),
  rubber = lit(0x11101b)
const skin = lit(0xd9a07a, { roughness: 0.8 }),
  jeans = lit(0x34507e),
  slacks = lit(0x3a3340),
  shirt = lit(0x3f8f63),
  blouse = lit(0xe2608f),
  brown = lit(0x3b2417),
  auburn = lit(0x7a3a1c)
// Everyone shares one skeleton: the player, the police, and the men and women
// who are pulled out of their cars.
function character(scene, kind) {
  const root = group(scene),
    body = group(root)
  const cop = kind === 'cop',
    woman = kind === 'woman',
    civil = woman || kind === 'man'
  const cloth = civil ? (woman ? slacks : jeans) : black
  const coat = civil ? (woman ? blouse : shirt) : cop ? blue : red,
    light = basic(cop ? 0x53dfff : 0xffc248)
  mesh(root, new T.PlaneGeometry(1.55, 1.42).rotateX(-Math.PI / 2), shadow, 0, 0.05, 0)
  const upper = group(body)
  upper.position.y = 0.97
  ellipsoid(upper, coat, 0, 0.29, 0, 0.294, 0.39, 0.17)
  const helmet = group(upper)
  helmet.position.set(0, 0.745, -0.08)
  if (civil) {
    const hair = woman ? auburn : brown
    ellipsoid(upper, coat, 0, 0.36, 0, woman ? 0.25 : 0.29, 0.22, 0.17)
    box(upper, cloth, 0, 0.05, 0, 0.42, 0.17, 0.25)
    limb(upper, skin, V(0, 0.5, -0.02), V(0, 0.64, -0.05), 0.075)
    ellipsoid(helmet, skin, 0, -0.01, 0, 0.15, 0.187, 0.17)
    ellipsoid(helmet, hair, 0, 0.055, 0.035, 0.168, 0.158, 0.175)
    for (const s of [-1, 1]) ellipsoid(helmet, rubber, s * 0.056, 0.004, -0.156, 0.018, 0.021, 0.016)
    if (woman) {
      ellipsoid(helmet, hair, 0, -0.13, 0.115, 0.155, 0.25, 0.085)
      for (const s of [-1, 1]) ellipsoid(helmet, hair, s * 0.135, -0.08, 0.02, 0.045, 0.19, 0.08)
    }
  } else {
    box(upper, black, 0, 0.07, 0, 0.46, 0.22, 0.27)
    box(upper, graphite, 0, 0.094, 0, 0.506, 0.068, 0.3)
    box(upper, cop ? black : coat, 0, 0.375, 0, 0.52, 0.35, 0.326)
    ellipsoid(upper, black, 0, 0.563, 0.05, 0.252, 0.105, 0.158)
    const label = texture(256, 100, (c, w, h) => {
      c.fillStyle = cop ? '#101a35' : '#9d1c1a'
      c.fillRect(0, 0, w, h)
      c.font = 'italic 900 74px Arial'
      c.textAlign = 'center'
      c.fillStyle = '#fff'
      c.fillText(cop ? 'POLİS' : 'APEX', 128, 77)
    })
    mesh(upper, new T.PlaneGeometry(0.37, 0.145), basic(0xffffff, { map: label }), 0, 0.418, 0.174)
    box(upper, light, 0, 0.31, 0.175, 0.36, 0.018, 0.012)
    box(upper, graphite, 0, 0.354, -0.172, 0.43, 0.274, 0.05)
    box(upper, light, -0.134, 0.407, -0.204, 0.082, 0.054, 0.012)
    ellipsoid(helmet, cop ? black : graphite, 0, 0, 0, 0.194, 0.217, 0.216)
    ellipsoid(helmet, visor, 0, 0.006, -0.081, 0.198, 0.129, 0.185)
    box(helmet, light, 0, 0.045, -0.263, 0.23, 0.017, 0.012)
    ellipsoid(helmet, cop ? blue : red, 0, 0.094, 0.015, 0.199, 0.143, 0.22)
    box(helmet, black, 0, -0.119, -0.124, 0.28, 0.086, 0.175)
    box(helmet, trim, 0, 0.07, 0.231, 0.193, 0.022, 0.012)
  }
  const legs = [],
    arms = {}
  for (const s of [-1, 1]) {
    if (!civil) {
      box(helmet, black, s * 0.186, -0.018, 0.024, 0.046, 0.122, 0.12)
      box(helmet, light, s * 0.211, -0.018, 0.024, 0.009, 0.054, 0.065)
      box(upper, black, s * 0.23, 0.37, 0.156, 0.049, 0.365, 0.049)
      box(upper, graphite, s * 0.225, 0.072, 0.113, 0.105, 0.167, 0.126)
    }
    const leg = group(body)
    leg.position.set(s * 0.136, 0.952, 0)
    limb(leg, cloth, V(0, 0, 0), V(0, -0.426, 0), 0.132)
    if (!civil) box(leg, graphite, s * 0.087, -0.238, 0.007, 0.092, 0.186, 0.18)
    const shin = group(leg)
    shin.position.y = -0.415
    ellipsoid(shin, civil ? cloth : joint, 0, -0.027, civil ? 0 : -0.073, 0.115, 0.132, civil ? 0.115 : 0.069)
    limb(shin, cloth, V(0, -0.019, 0), V(0, -0.392, 0), 0.107)
    box(shin, rubber, 0, -0.424, -0.047, 0.209, 0.167, 0.32)
    box(shin, graphite, 0, -0.492, -0.05, 0.214, 0.042, 0.336)
    if (!civil) box(shin, coat, 0, -0.324, 0.078, 0.118, 0.036, 0.031)
    legs.push({ leg, shin, s })
    // Arms turn about the shoulder. The right hand carries the pistol, the left
    // hand handles magazines and syringes.
    const arm = group(upper)
    arm.position.set(s * 0.257, 0.453, -0.014)
    const elbow = V(s * 0.045, -0.176, -0.253)
    const hand = V(s > 0 ? -0.078 : 0.355, -0.039, s > 0 ? -0.569 : -0.598)
    ellipsoid(arm, coat, 0, 0, 0, 0.14, 0.137, 0.137)
    limb(arm, coat, V(0, 0, 0), elbow, 0.11)
    if (!civil) limb(arm, trim, elbow.clone().multiplyScalar(0.34), elbow.clone().multiplyScalar(0.5), 0.115)
    ellipsoid(arm, civil ? coat : joint, ...elbow.toArray(), 0.104, 0.105, 0.106)
    limb(arm, civil ? skin : black, elbow, hand, civil ? 0.07 : 0.089)
    ellipsoid(arm, civil ? skin : black, ...hand.toArray(), 0.085, 0.085, 0.104)
    arms[s] = arm
  }
  const right = arms[1],
    left = arms[-1]
  const weapon = group(right)
  weapon.position.set(-0.087, 0.022, -0.603)
  box(weapon, black, 0, 0, -0.067, 0.093, 0.115, 0.315)
  const slide = box(weapon, graphite, 0, 0.038, -0.095, 0.101, 0.071, 0.34)
  box(weapon, black, 0, -0.082, 0, 0.084, 0.17, 0.092, 0.16)
  box(weapon, light, 0, 0.08, -0.227, 0.026, 0.02, 0.035)
  const steel = lit(0xb9bfd2, { metalness: 0.8, roughness: 0.25 })
  const magazine = (parent, x, y, z) => {
    const o = group(parent)
    o.position.set(x, y, z)
    box(o, steel, 0, 0, 0, 0.062, 0.2, 0.076)
    box(o, basic(0xffc248), 0, 0.107, -0.005, 0.04, 0.022, 0.055)
    return o
  }
  const loaded = magazine(weapon, 0, -0.13, 0.008),
    dropped = magazine(upper, 0.17, 0, -0.6),
    fresh = magazine(left, 0.335, 0.05, -0.61)
  // Auto-injector: glass barrel, green dose, plunger and needle.
  const syringe = group(left)
  syringe.position.set(0.33, -0.05, -0.67)
  syringe.rotation.x = 0.25
  syringe.scale.setScalar(1.55)
  const serum = basic(0x4dffa0)
  const barrel = lit(0xdff6ff, { transparent: true, opacity: 0.42, roughness: 0.1 })
  const rod = (m, r, l, y) => mesh(syringe, new T.CylinderGeometry(r, r, l, 12), m, 0, y, 0)
  rod(barrel, 0.043, 0.25, 0)
  const dose = rod(serum, 0.033, 0.2, -0.012)
  const plunger = group(syringe)
  mesh(plunger, new T.CylinderGeometry(0.012, 0.012, 0.2, 8), steel, 0, 0.1, 0)
  mesh(plunger, new T.CylinderGeometry(0.05, 0.05, 0.02, 12), black, 0, 0.2, 0)
  rod(steel, 0.007, 0.15, -0.195)
  rod(red, 0.047, 0.03, -0.12)
  const heal = glow(upper, 0x4dffa0, 0, 0.1, 0, 2.6, 2.9, 0)
  const flash = glow(weapon, 0xffb83c, 0, 0, -0.312, 1.21, 1.21)
  const spark = ellipsoid(weapon, basic(0xfff1ad), 0, 0, -0.314, 0.074, 0.063, 0.123)
  const step = (k, from, to) => {
    const u = clamp((k - from) / (to - from), 0, 1)
    return u * u * (3 - 2 * u)
  }
  const pulse = (k, a, b, c, d) => step(k, a, b) * (1 - step(k, c, d))
  return (p, t) => {
    root.visible = !!p
    if (!p) return
    root.position.set(p.x, 0.028, p.z)
    root.rotation.y = -(p.face ?? p.a)
    const stride = Math.min(1, p.v / 4),
      low = p.crouch || 0
    for (const { leg, shin, s } of legs) {
      const wave = Math.sin(p.stride) * s
      leg.rotation.x = 0.09 + wave * stride * (0.61 - low * 0.25) + low * (s > 0 ? 1.2 : 1.34)
      shin.rotation.x =
        -0.14 - stride * 0.69 * Math.max(0, -Math.cos(p.stride) * s) - low * (s > 0 ? 1.85 : 2.15)
    }
    body.position.y = Math.abs(Math.sin(p.stride)) * 0.055 * stride - low * 0.45
    // Magazine change: cant the pistol, drop the empty, fetch, seat, rack.
    const k = p.load || 0,
      h = p.heal || 0
    const cant = pulse(k, 0.02, 0.12, 0.8, 0.95),
      reach = pulse(k, 0.14, 0.34, 0.46, 0.66),
      rack = pulse(k, 0.77, 0.84, 0.87, 0.93)
    loaded.visible = k < 0.12 || k > 0.68
    fresh.visible = k > 0.36 && k <= 0.68
    dropped.visible = k > 0.12 && k < 0.45
    const fall = Math.max(0, k - 0.12) * 1.5
    dropped.position.y = 0.33 - 9 * fall * fall
    dropped.rotation.x = fall * 7
    slide.position.z = -0.095 + rack * 0.11
    weapon.rotation.z = cant * 0.62
    // Injection: holster arm down, bring the syringe up beside the shoulder,
    // then drive it into the thigh and press the plunger home.
    const draw = pulse(h, 0.02, 0.2, 0.88, 0.99),
      show = pulse(h, 0.12, 0.3, 0.4, 0.5),
      jab = pulse(h, 0.4, 0.52, 0.86, 0.96),
      press = step(h, 0.52, 0.84)
    syringe.visible = h > 0.1 && h < 0.93
    dose.scale.y = Math.max(0.03, 1 - press)
    dose.position.y = -0.012 - press * 0.095
    plunger.position.y = 0.1 - press * 0.17
    heal.material.opacity = pulse(h, 0.5, 0.65, 0.88, 1) * (0.38 + 0.14 * Math.sin(t * 17))
    left.rotation.set(
      -reach * 1.2 + show * 0.34 - jab * 1.02 + rack * 0.16,
      reach * 0.35 + show * 1.05 + jab * 0.62,
      0,
    )
    right.rotation.set(cant * 0.22 - draw * 1.12, -draw * 0.2, 0)
    upper.rotation.order = 'YXZ'
    upper.rotation.x =
      (p.sprint ? -0.25 : -0.065) +
      Math.sin(3 * t) * 0.01 +
      (p.hit || 0) * 1.38 +
      p.flash * 0.7 +
      clamp(p.pitch || 0, -0.4, 0.4) * 0.7 * (1 - h) -
      low * 0.12 -
      jab * 0.2
    // Turn side-on to the camera so the hands can be seen at work.
    const aside = Math.max(cant, draw)
    upper.rotation.y = -aside * 1.12
    body.rotation.y = -aside * 0.28
    upper.rotation.z = Math.sin(p.stride) * 0.031 * stride
    weapon.rotation.x = p.flash * 2.95
    flash.visible = spark.visible = p.flash > 0.036
    // Hauling somebody out: both hands forward, weight on the heels.
    const pull = p.pull || 0
    weapon.visible = !civil && !pull && !p.struggle
    if (pull) {
      left.rotation.set(-0.1 + pull * 0.1, 0.42, 0)
      right.rotation.set(-0.1 + pull * 0.1, -0.12, 0)
      upper.rotation.x = 0.42 * (pull - 0.6) + 0.05 * Math.sin(t * 23)
      upper.rotation.y = body.rotation.y = 0
    }
    if (p.struggle) {
      // Kicking, waving and holding on to the wheel.
      left.rotation.set(0.5 * Math.sin(t * 19), 0.5, 0)
      right.rotation.set(0.5 * Math.cos(t * 17), -0.3, 0)
      upper.rotation.z = 0.2 * Math.sin(t * 13)
      upper.rotation.x = 0.16 * Math.sin(t * 9)
    } else if (civil) {
      const swing = Math.sin(p.stride) * 0.5 * stride,
        jab = Math.sin(clamp((p.punch || 0) / 0.32, 0, 1) * Math.PI)
      left.rotation.set(-0.95 + 0.4 * stride - swing, 0.55, 0)
      right.rotation.set(mix(-0.95 + 0.4 * stride + swing, 0.22, jab), -0.05, 0)
      upper.rotation.y = jab * 0.5
      upper.rotation.x -= jab * 0.16
    }
    // Thrown to the ground, then back up.
    const floor = step(p.down || 0, 0.1, 0.65)
    if (floor) {
      body.rotation.x = floor * 1.35
      body.position.y = 0.17 * floor
      left.rotation.x = right.rotation.x = 0.7 * floor
      if (p.fall === undefined) return
    }
    // Knocked over backwards: the knees give way, then the body lands flat.
    const down = p.fall === undefined ? 0 : Math.min(1, p.fall / FALL)
    const tip = down * down * (1 + 0.5 * Math.sin(down * Math.PI) * (1 - down))
    body.rotation.x = tip * 1.53
    if (down) {
      body.position.y = 0.19 * tip - 0.12 * Math.sin(down * Math.PI)
      const give = Math.sin(down * Math.PI)
      for (const { leg, shin, s } of legs) {
        leg.rotation.x = 0.7 * give + tip * (s > 0 ? 0.34 : 0.05)
        shin.rotation.x = -1.2 * give - tip * (s > 0 ? 0.62 : 0.08)
      }
      left.rotation.set(1.1 * tip, 0.9 * tip, 0)
      right.rotation.set(1.35 * tip, -0.8 * tip, 0)
      upper.rotation.x = -0.35 * give
    }
  }
}

export class People {
  constructor(scene) {
    this.hero = character(scene, 'hero')
    const team = (kind, n) => Array.from({ length: n }, () => character(scene, kind))
    this.cast = { cop: team('cop', 9), man: team('man', 3), woman: team('woman', 3) }
    const player = basic(0xffde75),
      enemy = basic(0xff5242)
    this.lines = Array.from({ length: 12 }, () => {
      const o = box(scene, player, 0, 0, 0, 1, 1, 1)
      return (s) => {
        o.visible = !!s
        if (!s) return
        const a = V(s.from.x, s.y ?? 1.49, s.from.z),
          b = V(s.to.x, s.to.y ?? 1.29, s.to.z)
        o.material = s.enemy ? enemy : player
        o.position.lerpVectors(a, b, 0.5)
        o.scale.set(0.024, 0.024, a.distanceTo(b))
        o.lookAt(b)
      }
    })
  }
  draw(r, t) {
    const p = r.foot,
      s = r.street
    this.hero(p, t)
    const { jack, citizens } = s.theft
    const all = [...(p ? s.officers : []), ...citizens, ...s.fallen, ...(jack?.npc ? [jack.npc] : [])]
    for (const [kind, units] of Object.entries(this.cast)) {
      const here = all.filter((o) => (o.kind || 'cop') === kind)
      units.forEach((show, i) => show(here[i], t))
    }
    this.lines.forEach((show, i) => show(s.shots[i]))
  }
  // The view axis is the line of fire. No smoothing between mouse and camera.
  follow(cam, r, near) {
    const p = r.foot
    r.street.near = near
    r.street.narrow = cam.aspect < 0.95
    const e = r.street.eye()
    cam.position.set(e.x, e.y, e.z)
    cam.rotation.set(p.pitch, -p.a, 0, 'YXZ')
    cam.fov = (near ? 50 : 58) - p.zoom * 15 + (p.sprint ? 4 : 0) + Math.max(0, 1 - cam.aspect) * 19
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
}
