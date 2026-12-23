import { clamp } from './util.js'

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
// Half the width and length of a car, and the radius of its corners.
const WIDE = 1.07,
  LONG = 2.46,
  ROUND = 0.32
// How easily a car is turned by a push beside its centre of mass.
const TURN = 0.56
// Bodywork against bodywork.
const RUB = 0.38
// The fastest a blow from behind may turn the player's car, in radians/second.
const TAIL = 2.5
// Longest physics step, see clock.js.
const STEP = 1 / 120

// Positive angles turn right. In road coordinates -z is the direction of
// travel and a is measured from the road. In the city a is the compass heading.
// yaw is the mesh's extra Y rotation. mass is relative to the player's car.
// adrift is 1 after a blow that broke the tyres loose and falls to 0 when they
// grip again. steady counts down while the player's car catches itself after a
// blow from behind. nod and tilt rock the body on its springs.
export function motion(mass = 1) {
  return {
    spin: 0,
    deflection: 0,
    kick: 0,
    swing: 0,
    grace: 0,
    struck: null,
    yaw: 0,
    mass,
    wear: 0,
    dents: [],
    adrift: 0,
    snap: 0,
    steady: 0,
    nod: 0,
    nodding: 0,
    tilt: 0,
    tilting: 0,
  }
}

// Points lost for a sudden change of speed in m/s.
// Parking knocks are free. Beyond about 220 km/h the cabin gives way, and a dead
// stop from 300 km/h destroys even a new car.
export const damage = (dv) => (dv <= 7 ? 0 : 0.053 * (dv - 7) ** 1.9 + (dv > 62 ? 0.6 * (dv - 62) ** 2 : 0))

// Every car keeps its scars. The view presses each dent into the bodywork.
// patch is half the width of the area that was hit: a full bumper folds along
// its whole length, not in one spot.
export function scar(c, lateral, forward, dv, patch = 0) {
  if (dv < 4) return
  c.wear = Math.min(1, c.wear + damage(dv) / 75 + 0.015)
  if (c.dents.length > 39) return
  const power = clamp((dv - 2) / 30, 0.1, 1)
  if (patch < 0.35) c.dents.push({ x: lateral, z: -forward, power })
  else {
    const end = Math.abs(forward) > Math.abs(lateral) * 1.6
    for (const s of [-0.75, 0.75])
      c.dents.push({
        x: end ? clamp(lateral + s * patch, -0.9, 0.9) : lateral,
        z: end ? -forward : clamp(-forward + s * patch, -2.1, 2.1),
        power: power * 0.85,
      })
  }
}
// Folded bumpers make a car shorter, so the next one meets the crumpled metal.
const folds = new WeakMap()
const intact = { n: 0, nose: 0, tail: 0 }
function folded(dents) {
  if (!dents?.length) return intact
  let k = folds.get(dents)
  if (k?.n !== dents.length) {
    k = { n: dents.length, nose: 0, tail: 0 }
    for (const d of dents) if (Math.abs(d.z) > 1.8) k[d.z < 0 ? 'nose' : 'tail'] += d.power * 0.13
    k.nose = Math.min(0.36, k.nose)
    k.tail = Math.min(0.36, k.tail)
    folds.set(dents, k)
  }
  return k
}

// Turn the body without changing where the car is going.
function swivel(c, turn) {
  const s = Math.sin(turn),
    k = Math.cos(turn),
    v = c.v
  c.a += turn
  c.v = v * k + c.kick * s
  c.kick = c.kick * k - v * s
}
// The tyres let go: from here on the car slides like a loose object.
export function loosen(c) {
  if (!c.adrift && c.deflection) {
    swivel(c, c.deflection)
    c.yaw += c.deflection
    c.deflection = 0
  }
  c.adrift = 1
}
// A push on the rear quarter takes the tail away much sooner than the same
// push on a door. At speed the car then swaps ends.
function yielding(c, forward, lateral) {
  if (c.rail) return
  // The player should feel a blow from behind, not lose the car to it. The tail
  // steps out, then the tyres bite again. Blows to the nose and doors are as before.
  if (c.driver && forward < -0.9) {
    c.spin = clamp(c.spin, -TAIL, TAIL)
    c.steady = 1.1
    if (Math.abs(c.spin) > 0.9 || Math.abs(c.kick) > 6.5) loosen(c)
    return
  }
  const turning = Math.abs(c.spin)
  const quarter = forward < -1.1 && Math.abs(lateral) > 0.7 && c.v > 13
  if (quarter && turning > 0.5) {
    if (!c.adrift) c.spin = Math.sign(c.spin) * Math.max(turning, 2.3)
    loosen(c)
    c.snap = 0.35
  } else if (turning > 1.2 || Math.abs(c.kick) > 6.5) loosen(c)
}
function slither(c, dt, counter, grip) {
  swivel(c, c.spin * dt)
  const speed = Math.hypot(c.v, c.kick)
  const slip = Math.atan2(c.kick, Math.abs(c.v))
  // Rolling forwards at a small angle the rear tyres pull the car straight.
  // Past that angle they have lost it and only friction stops the spin.
  c.snap = Math.max(0, c.snap - dt * (1 + counter * 3))
  const steady = c.steady > 0
  if (c.v > 3 && Math.abs(slip) < (steady ? 1 : 0.5) && !c.snap)
    c.spin += slip * (c.driver ? 22 : 13) * grip * Math.min(1, speed / 14) * dt
  const drag =
    (((c.snap ? 0.6 : 2.6) + (c.driver ? 2.4 : 0) + counter * 7) * grip +
      Math.abs(c.spin) * (0.7 + counter * 2.4)) *
    dt
  c.spin -= clamp(c.spin, -drag, drag)
  const scrub = Math.min(Math.abs(c.kick) * 5, 15 * grip) * dt
  c.kick -= clamp(c.kick, -scrub, scrub)
  const calm = Math.abs(c.spin) < 0.7 && Math.abs(c.kick) < 2.6
  c.adrift = Math.max(0, c.adrift - dt * (calm ? 5 : steady ? 0.8 : 0.22))
}
function rock(c, dt) {
  c.nodding -= (c.nod * 150 + c.nodding * 8) * dt
  c.tilting -= (c.tilt * 120 + c.tilting * 7) * dt
  c.nod = clamp(c.nod + c.nodding * dt, -0.2, 0.2)
  c.tilt = clamp(c.tilt + c.tilting * dt, -0.26, 0.26)
}
// A push throws the body about on its springs. right and forward give the
// change of speed in the car's own frame.
function sway(c, right, forward) {
  const body = c.yaw,
    ahead = forward * Math.cos(body) - right * Math.sin(body),
    across = right * Math.cos(body) + forward * Math.sin(body)
  c.nodding = clamp(c.nodding + ahead * 0.13, -3, 3)
  c.tilting = clamp(c.tilting + across * 0.17, -3.4, 3.4)
}
// Where the wheels stay when the body rocks: how far to lift the mesh.
export const lift = (c) => Math.abs(Math.sin(c.nod || 0)) * 1.5 + Math.abs(Math.sin(c.tilt || 0)) * 0.95

// Split the turn between a change of course and a short tail slide.
// Rivals on the circuit follow the road, so their deflection feeds the tyre force.
export function recover(c, dt, steer = 0, free = false, grip = 1) {
  c.grace = Math.max(0, c.grace - dt)
  if (!c.grace) c.struck = null
  c.steady = Math.max(0, c.steady - dt)
  rock(c, dt)
  c.swing *= Math.exp(-5.4 * dt)
  if (free && c.adrift) {
    slither(c, dt, clamp(-Math.sign(c.spin) * steer, 0, 1), grip)
    return
  }
  const counter = clamp(-Math.sign(c.deflection || c.spin) * steer, 0, 1)
  const turn = c.spin * dt
  c.spin *= Math.exp(-(4.1 + counter * 4) * dt)
  const fraction = free ? 0.48 : 0
  if (free) c.a += fraction * turn
  c.deflection = clamp(
    (c.deflection + turn * (1 - fraction)) * Math.exp(-(1.98 + counter * 3.8) * dt),
    -0.68,
    0.68,
  )
  c.kick *= Math.exp(-3.6 * grip * dt)
}

// The four corners of a body, drawn in by the corner radius. x and z are its
// centre. s and k are the sine and cosine of its heading.
function outline(c, x, z, s, k, out) {
  const { nose, tail } = folded(c.dents)
  const w = WIDE - ROUND,
    front = LONG - ROUND - nose,
    back = LONG - ROUND - tail
  for (let i = 0; i < 4; i++) {
    const u = i === 0 || i === 3 ? w : -w,
      v = i < 2 ? front : -back
    out[i * 2] = x + u * k + v * s
    out[i * 2 + 1] = z + u * s - v * k
  }
}
const mine = new Float64Array(8),
  theirs = new Float64Array(8)
const lowest = (q, x, z) =>
  Math.min(q[0] * x + q[1] * z, q[2] * x + q[3] * z, q[4] * x + q[5] * z, q[6] * x + q[7] * z)
const highest = (q, x, z) => -lowest(q, -x, -z)
// Closest approach between the corners of one outline and the edges of the other.
const near = { d: 0, x: 0, z: 0 }
function approach(points, edges, sign) {
  for (let i = 0; i < 8; i += 2) {
    const px = points[i],
      pz = points[i + 1]
    for (let j = 0; j < 8; j += 2) {
      const ax = edges[j],
        az = edges[j + 1],
        n = (j + 2) % 8
      const ex = edges[n] - ax,
        ez = edges[n + 1] - az
      const t = clamp(((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez), 0, 1)
      const dx = px - ax - ex * t,
        dz = pz - az - ez * t,
        d = dx * dx + dz * dz
      if (d < near.d) {
        near.d = d
        near.x = dx * sign
        near.z = dz * sign
      }
    }
  }
}
// The stretch of a body that touches, measured along the surface t. Corners a
// little further back count in part, because metal folds before it stops.
const stretch = [0, 0]
function patch(q, nx, nz, tx, tz) {
  const least = lowest(q, nx, nz)
  let from = 0
  for (let i = 0; i < 8; i += 2)
    if (q[i] * nx + q[i + 1] * nz <= least + 1e-9) from = q[i] * tx + q[i + 1] * tz
  stretch[0] = stretch[1] = from
  for (let i = 0; i < 8; i += 2) {
    const w = 1 - (q[i] * nx + q[i + 1] * nz - least) / 0.3
    if (w <= 0) continue
    const at = from + (q[i] * tx + q[i + 1] * tz - from) * w
    stretch[0] = Math.min(stretch[0], at)
    stretch[1] = Math.max(stretch[1], at)
  }
  return least
}

// Two bodies with flat bumpers, flat doors and rounded corners. Returns the
// normal n from c to p, how deep they overlap and the lever arms of a push.
export function contact(p, c, gap) {
  const x = p.x - c.x,
    z = gap ?? p.z - c.z
  if (x * x + z * z > 27.5) return null
  const a = p.a || 0,
    b = c.a || 0
  const ps = Math.sin(a - p.yaw),
    pk = Math.cos(a - p.yaw),
    cs = Math.sin(b - c.yaw),
    ck = Math.cos(b - c.yaw)
  outline(p, x, z, ps, pk, mine)
  outline(c, 0, 0, cs, ck, theirs)
  // Speed of p seen from c, in the plane.
  const pr = p.rail ? p.side : p.kick,
    cr = c.rail ? c.side : c.kick
  const pa = Math.sin(a),
    pc = Math.cos(a),
    ca = Math.sin(b),
    cc = Math.cos(b)
  const wx = pa * p.v + pc * pr - ca * c.v - cc * cr,
    wz = -pc * p.v + pa * pr + cc * c.v - ca * cr
  // Look along each face. Of all the faces the bodies overlap on, the one they
  // came in through is the one that was still open a moment ago.
  let nx = 0,
    nz = 0,
    apart = -Infinity,
    best = -Infinity
  for (let i = 0; i < 8; i++) {
    const s = i < 4 ? ps : cs,
      k = i < 4 ? pk : ck,
      sign = i & 1 ? -1 : 1
    const ux = sign * (i & 2 ? s : k),
      uz = sign * (i & 2 ? -k : s)
    const open = lowest(mine, ux, uz) - highest(theirs, ux, uz)
    if (open >= 2 * ROUND) return null
    apart = Math.max(apart, open)
    const before = open + Math.max(0, -(wx * ux + wz * uz)) * STEP
    if (before > best) {
      best = before
      nx = ux
      nz = uz
    }
  }
  let depth
  if (apart > 0) {
    near.d = Infinity
    approach(mine, theirs, 1)
    approach(theirs, mine, -1)
    const d = Math.sqrt(near.d)
    if (d >= 2 * ROUND) return null
    if (d > 1e-6) {
      nx = near.x / d
      nz = near.z / d
    }
    depth = 2 * ROUND - d
  } else depth = 2 * ROUND - (lowest(mine, nx, nz) - highest(theirs, nx, nz))
  // Push at the middle of the stretch both bodies share.
  const tx = -nz,
    tz = nx
  const low = patch(mine, nx, nz, tx, tz),
    l0 = stretch[0],
    l1 = stretch[1]
  const high = -patch(theirs, -nx, -nz, tx, tz)
  const lo = Math.max(l0, stretch[0]),
    hi = Math.min(l1, stretch[1])
  const across = (lo + hi) / 2,
    level = (low + high) / 2
  const cx = nx * level + tx * across,
    cz = nz * level + tz * across
  const qx = cx - x,
    qz = cz - z
  const ra = pc * nx + pa * nz,
    rb = cc * nx + ca * nz
  const fa = pa * nx - pc * nz,
    fb = ca * nx - cc * nz
  const ma = qx * nz - qz * nx,
    mb = -(cx * nz - cz * nx)
  const lateral = qx * pk + qz * ps
  return {
    nx,
    nz,
    depth,
    closing: fb * c.v - fa * p.v + rb * cr - ra * pr - ma * p.spin - mb * c.spin,
    ra,
    rb,
    fa,
    fb,
    ma,
    mb,
    // The same for a push along the surface.
    rta: pc * tx + pa * tz,
    rtb: cc * tx + ca * tz,
    fta: pa * tx - pc * tz,
    ftb: ca * tx - cc * tz,
    mta: qx * tz - qz * tx,
    mtb: -(cx * tz - cz * tx),
    // Contact point seen from c in the plane, and in the frame of each body,
    // for sparks, dents and the HUD.
    x: cx,
    z: cz,
    patch: Math.max(0, hi - lo) / 2,
    lateral: clamp(lateral, -WIDE, WIDE),
    forward: qx * ps - qz * pk,
    side: Math.abs(lateral) < 1e-6 ? 0 : Math.sign(lateral),
    lateral2: clamp(cx * ck + cz * cs, -WIDE, WIDE),
    forward2: cx * cs - cz * ck,
  }
}

function push(c, lever, right, forward, dv) {
  c.spin = clamp(c.spin + lever * dv * TURN, -7, 7)
  if (c.rail) c.side = clamp(c.side + right * dv, -30, 30)
  else c.kick = clamp(c.kick + right * dv, -108, 108)
  c.v += forward * dv
  sway(c, right * dv, forward * dv)
}

// Conserve momentum along the contact normal, then let the bodies drag on each
// other sideways. A resting contact keeps sharing momentum every step, so
// shoving a car costs the pusher speed. The result describes a new blow, with
// the change of speed felt by each car.
export function strike(p, c, hit) {
  const { closing, ma, mb, ra, rb, fa, fb } = hit
  if (closing <= 0) return null
  const fresh = closing > 1.4 && p.struck !== c && c.struck !== p
  const bounce = fresh ? 0.05 + 0.2 * Math.exp(-closing / 14) : 0
  const p1 = p.mass || 1,
    c1 = c.mass || 1
  const impulse = ((1 + bounce) * closing) / (1 / p1 + 1 / c1 + TURN * ((ma * ma) / p1 + (mb * mb) / c1))
  // How fast the surfaces slide past each other before the blow turns the cars.
  const { rta, rtb, fta, ftb, mta, mtb } = hit
  const rubbing =
    fta * p.v +
    rta * (p.rail ? p.side : p.kick) +
    mta * p.spin -
    ftb * c.v -
    rtb * (c.rail ? c.side : c.kick) +
    mtb * c.spin
  const most = (fresh ? RUB : RUB * 0.5) * impulse
  const drag = clamp(-rubbing / (1 / p1 + 1 / c1 + TURN * ((mta * mta) / p1 + (mtb * mtb) / c1)), -most, most)
  push(p, ma, ra, fa, impulse / p1)
  push(c, mb, -rb, -fb, impulse / c1)
  push(p, mta, rta, fta, drag / p1)
  push(c, mtb, -rtb, -ftb, drag / c1)
  hit.rubbing = Math.abs(rubbing)
  // Enough of a shove and the tyres give up.
  yielding(p, hit.forward, hit.lateral)
  yielding(c, hit.forward2, hit.lateral2)
  if (!fresh) return null
  p.struck = c
  c.struck = p
  p.grace = c.grace = 0.24
  const total = Math.hypot(impulse, drag)
  return { p: total / p1, c: total / c1 }
}

// A solid surface with outward normal n. Nose first the car stops dead. At a
// shallower angle it loses the normal part plus friction and is turned along
// the face. Returns the speed at which the body met the surface.
export function wall(c, nx, nz) {
  const f = nx * Math.sin(c.a) - nz * Math.cos(c.a),
    r = nx * Math.cos(c.a) + nz * Math.sin(c.a)
  const speed = f * c.v + r * c.kick
  if (speed >= 0) return 0
  if (r * c.kick < 0) c.kick *= -0.12
  const into = Math.abs(f * c.v)
  if (speed < -3) sway(c, -r * speed, -f * speed)
  if (f * c.v < 0) {
    if (Math.abs(f) > 0.8 || c.v < 0) {
      c.v = -Math.sign(c.v) * Math.min(1.6, into * 0.05)
      c.spin += clamp(r * into * 0.05, -1.6, 1.6)
    } else {
      const along = Math.max(0, c.v * Math.sqrt(1 - f * f) - into * 0.38)
      const out = Math.min(2.4, into * 0.09)
      const vx = Math.sin(c.a) - nx * f,
        vz = -Math.cos(c.a) - nz * f
      const size = Math.hypot(vx, vz) || 1
      const x = (vx / size) * Math.max(along, 0.5) + nx * out,
        z = (vz / size) * Math.max(along, 0.5) + nz * out
      const next = Math.atan2(x, -z)
      const turn = wrap(next - c.a)
      // Steer the travel direction at once, let the body follow it round.
      c.a = next
      c.swing = clamp(c.swing + turn, -1.3, 1.3)
      c.v = along
    }
  }
  return -speed
}

// Trees and poles. x and z are measured from the centre of the car.
export function pole(c, x, z, radius) {
  if (Math.abs(x) > 3.4 || Math.abs(z) > 3.4) return null
  const sn = Math.sin(c.a - c.yaw),
    cs = Math.cos(c.a - c.yaw)
  const right = x * cs + z * sn,
    ahead = x * sn - z * cs
  const w = 1.04,
    l = 2.38
  let u = right - clamp(right, -w, w),
    v = ahead - clamp(ahead, -l, l),
    gap = Math.hypot(u, v)
  if (gap >= radius) return null
  let depth = radius - gap
  if (!gap) {
    // Already inside the body. The nearest bumper wins over the doors.
    if (l - Math.abs(ahead) < w - Math.abs(right) + 0.7) {
      v = Math.sign(ahead) || 1
      depth = radius + l - Math.abs(ahead)
    } else {
      u = Math.sign(right) || 1
      depth = radius + w - Math.abs(right)
    }
    gap = 1
  }
  u /= gap
  v /= gap
  return {
    nx: -(u * cs + v * sn),
    nz: -(u * sn - v * cs),
    depth,
    lateral: clamp(right, -w, w),
    forward: clamp(ahead, -l, l),
    side: Math.sign(right),
  }
}
// Hitting with one headlight tears the car round the trunk instead of stopping it.
export function trunk(c, hit) {
  const v = c.v
  const speed = wall(c, hit.nx, hit.nz)
  if (speed > 6 && Math.abs(hit.lateral) > 0.74 && Math.abs(hit.forward) > 2) {
    c.v = v * 0.3
    c.kick = -hit.side * Math.min(7, speed * 0.16)
    c.spin = clamp(hit.side * Math.sign(v) * speed * 0.13, -5.4, 5.4)
    loosen(c)
    return speed * 0.72
  }
  return speed
}
