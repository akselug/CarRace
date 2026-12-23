import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { V, group, lit, basic, box, mesh, texture, glow, clamp, mix, geom } from './util.js'
import { shadow, lacquer } from './car.js'
import { bumps, clouds } from './matter.js'
import { FALL } from './street.js'

const oval = new T.SphereGeometry(1, 20, 14)
function ellipsoid(g, m, x, y, z, w, h, d) {
  const o = mesh(g, oval, m, x, y, z)
  o.scale.set(w, h, d)
  return o
}
// Creases in cloth: long soft folds, the same picture for every garment.
let creases
const folds = () => {
  if (creases) return creases
  const n = 256,
    a = clouds(n, 5, 4, 91, 0.55)
  creases = bumps(a, n, 11)
  creases.repeat.set(1, 1)
  return creases
}
const cloth = (color, roughness = 0.9) =>
  lit(color, { roughness, normalMap: folds(), normalScale: new T.Vector2(0.4, 0.4) })
let wardrobe
const materials = () =>
  (wardrobe ??= {
    black: cloth(0x24262b, 0.8),
    webbing: lit(0x303238, { roughness: 0.75 }),
    leather: lit(0x1d1c1c, { roughness: 0.42 }),
    sole: lit(0x111111, { roughness: 0.95 }),
    red: cloth(0xc41d12, 0.62),
    cream: cloth(0xcfc8ba, 0.7),
    navy: cloth(0x2c4170, 0.88),
    vest: cloth(0x23262e, 0.92),
    shell: lacquer(0xb01009, 0.2),
    stripe: lit(0xe6e2d8, { roughness: 0.25 }),
    visor: lit(0x06070a, { metalness: 0.75, roughness: 0.08 }),
    skin: lit(0xcb9474, { roughness: 0.62 }),
    pale: lit(0xdcaa8a, { roughness: 0.6 }),
    eye: lit(0x0b0908, { roughness: 0.2 }),
    jeans: cloth(0x44618c),
    slacks: cloth(0x47424f),
    shirt: cloth(0x6d9a80),
    blouse: cloth(0xc96c86),
    brown: lit(0x33211a, { roughness: 0.6 }),
    auburn: lit(0x4a2213, { roughness: 0.52 }),
    band: lit(0xc9ced6, { roughness: 0.35, metalness: 0.3 }),
  })
// A body part drawn as rings [height, half width, half depth, x, z], joined
// smoothly and closed at both ends.
function loft(rings, sides = 16, fine = 3) {
  const spline = (i, t, k) => {
    const at = (j) => rings[clamp(j, 0, rings.length - 1)][k] ?? 0
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  }
  const rows = []
  for (let i = 0; i < rings.length - 1; i++)
    for (let f = 0; f < fine; f++) rows.push([0, 1, 2, 3, 4].map((k) => spline(i, f / fine, k)))
  rows.push([0, 1, 2, 3, 4].map((k) => rings.at(-1)[k] ?? 0))
  // Rounded ends.
  const cap = (r, up) =>
    [0.75, 0.35, 0.001].map((q, i) => [
      r[0] + up * Math.min(r[1], r[2]) * [0.22, 0.36, 0.4][i],
      r[1] * q,
      r[2] * q,
      r[3],
      r[4],
    ])
  const down = Math.sign(rows.at(-1)[0] - rows[0][0])
  rows.unshift(...cap(rows[0], -down).reverse())
  rows.push(...cap(rows.at(-1), down))
  const pos = [],
    uv = [],
    idx = []
  rows.forEach(([y, w, d, x, z], j) => {
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2
      pos.push(x + Math.sin(a) * w, y, z + Math.cos(a) * d)
      uv.push((i / sides) * 1.5, y * 2.2)
      if (!j || !i) continue
      const q = j * (sides + 1) + i,
        p = q - sides - 1
      if (down > 0) idx.push(p - 1, p, q, p - 1, q, q - 1)
      else idx.push(p - 1, q, p, p - 1, q - 1, q)
    }
  })
  const g = geom(pos, uv, idx),
    n = g.attributes.normal
  // The seam at the back shares its normals.
  for (let j = 0; j < rows.length; j++) {
    const a = j * (sides + 1),
      b = a + sides
    const v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
    n.setXYZ(a, v.x, v.y, v.z)
    n.setXYZ(b, v.x, v.y, v.z)
  }
  return g
}
const up = V(0, 1, 0)
// The same between two joints; radii are spread evenly along the bone.
function bone(a, b, radii, flat = 1) {
  const l = a.distanceTo(b)
  return loft(
    radii.map((r, i) => [(l * i) / (radii.length - 1), r, r * flat]),
    12,
    2,
  )
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()))
    .translate(a.x, a.y, a.z)
}
const ball = (x, y, z, w, h, d) => new T.SphereGeometry(1, 18, 12).scale(w, h, d).translate(x, y, z)
const block = (x, y, z, w, h, d, r = 0.02, rx = 0) =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)).rotateX(rx).translate(x, y, z)
const HAND = { 1: V(-0.058, -0.039, -0.545), '-1': V(0.325, -0.045, -0.56) }
const ELBOW = { 1: V(0.05, -0.2, -0.235), '-1': V(-0.05, -0.2, -0.24) }
// Geometry by joint and material, made once for each kind of person.
const figures = new Map()
function figure(kind) {
  if (figures.has(kind)) return figures.get(kind)
  const parts = {}
  const put = (joint, m, ...gs) => ((parts[joint] ??= {})[m] ??= []).push(...gs)
  const cop = kind === 'cop',
    hero = kind === 'hero',
    woman = kind === 'woman'
  const coat = { hero: 'red', cop: 'navy', man: 'shirt', woman: 'blouse' }[kind],
    legs = { hero: 'red', cop: 'navy', man: 'jeans', woman: 'slacks' }[kind],
    skin = woman ? 'pale' : 'skin',
    k = woman ? 0.88 : 1
  put(
    'upper',
    coat,
    loft([
      [0.0, 0.158, 0.112],
      [0.1, 0.15 * k, 0.108],
      [0.2, 0.153 * k, 0.11, 0, -0.004],
      [0.32, 0.178 * k, 0.124, 0, -0.008],
      [0.42, 0.19 * k, 0.12, 0, 0],
      [0.5, 0.165 * k, 0.095, 0, 0.008],
      [0.55, 0.09, 0.075, 0, 0.006],
      [0.575, 0.066, 0.066, 0, 0],
    ]),
  )
  put(
    'upper',
    legs,
    loft([
      [-0.1, 0.12, 0.1],
      [-0.03, 0.168, 0.122],
      [0.05, 0.164, 0.117],
    ]),
  )
  put(
    'upper',
    'leather',
    loft(
      [
        [0.035, 0.168, 0.122],
        [0.075, 0.165, 0.12],
      ],
      18,
      1,
    ),
  )
  put('upper', 'band', block(0, 0.055, -0.122, 0.045, 0.034, 0.012, 0.004))
  if (hero) {
    // Racing overalls with a protector on the back, open-road harness, helmet.
    put(
      'upper',
      'cream',
      loft(
        [
          [0.555, 0.082, 0.078],
          [0.6, 0.07, 0.07, 0, -0.004],
        ],
        16,
        2,
      ),
    )
    put(
      'upper',
      'vest',
      block(0, 0.33, 0.118, 0.27, 0.34, 0.055, 0.026),
      block(0, 0.33, -0.125, 0.25, 0.28, 0.03, 0.014),
    )
    for (const s of [-1, 1]) {
      put(
        'upper',
        'webbing',
        block(s * 0.1, 0.5, -0.01, 0.046, 0.03, 0.2, 0.012),
        block(s * 0.168, 0.29, 0, 0.03, 0.05, 0.19, 0.012),
      )
      put('upper', 'cream', block(s * 0.187, 0.34, 0.0, 0.008, 0.22, 0.05, 0.003))
      put('upper', 'webbing', block(s * 0.17, 0.02, 0.02, 0.05, 0.13, 0.1, 0.018))
    }
    put(
      'head',
      'shell',
      loft(
        [
          [-0.135, 0.1, 0.118, 0, 0.012],
          [-0.09, 0.124, 0.15, 0, 0.002],
          [0, 0.136, 0.164],
          [0.07, 0.13, 0.156, 0, 0.004],
          [0.125, 0.095, 0.118, 0, 0.008],
          [0.142, 0.05, 0.062, 0, 0.01],
        ],
        24,
      ),
      block(0, -0.088, -0.138, 0.15, 0.06, 0.06, 0.028),
      block(0, 0.075, 0.165, 0.1, 0.02, 0.05, 0.009, 0.2),
    )
    const pane = new T.SphereGeometry(1, 24, 8, Math.PI * 1.5 - 1.12, 2.24, 1.2, 0.58).scale(
      0.141,
      0.158,
      0.171,
    )
    put('head', 'visor', pane.translate(0, 0.012, 0))
    put(
      'head',
      'webbing',
      block(0, -0.082, -0.169, 0.07, 0.018, 0.006, 0.003),
      loft(
        [
          [-0.15, 0.09, 0.1, 0, 0.012],
          [-0.13, 0.1, 0.115, 0, 0.012],
        ],
        16,
        1,
      ),
    )
    for (const s of [-1, 1]) {
      put(
        'head',
        'stripe',
        bone(V(s * 0.03, 0.143, -0.04), V(s * 0.03, 0.143, 0.07), [0.008, 0.008, 0.008], 0.4),
      )
      put('head', 'webbing', ball(s * 0.134, 0.015, 0.0, 0.012, 0.022, 0.022))
    }
  } else {
    put(
      'upper',
      skin,
      loft(
        [
          [0.53, 0.062, 0.062, 0, 0.004],
          [0.6, 0.054, 0.058, 0, -0.004],
          [0.68, 0.054, 0.062, 0, -0.01],
        ],
        14,
        2,
      ),
    )
    put(
      'head',
      skin,
      loft(
        [
          [-0.128, 0.034, 0.03, 0, -0.058],
          [-0.1, 0.055, 0.066, 0, -0.03],
          [-0.045, 0.071, 0.092, 0, -0.008],
          [0.02, 0.077, 0.098, 0, 0],
          [0.075, 0.074, 0.095, 0, 0.004],
          [0.115, 0.05, 0.066, 0, 0.008],
        ],
        20,
      ),
      bone(V(0, 0.025, -0.094), V(0, -0.028, -0.112), [0.009, 0.012, 0.016]),
    )
    for (const s of [-1, 1]) {
      put('head', skin, ball(s * 0.079, -0.008, 0.012, 0.011, 0.03, 0.02))
      put(
        'head',
        'eye',
        ball(s * 0.031, 0.014, -0.091, 0.012, 0.007, 0.007),
        block(s * 0.031, 0.036, -0.094, 0.034, 0.006, 0.008, 0.002),
      )
    }
    put('head', woman ? 'blouse' : 'brown', block(0, -0.066, -0.093, 0.036, 0.007, 0.006, 0.002))
  }
  if (cop) {
    put(
      'upper',
      'vest',
      loft(
        [
          [0.1, 0.17, 0.132],
          [0.22, 0.172, 0.136],
          [0.36, 0.188, 0.144, 0, -0.004],
          [0.46, 0.16, 0.13],
          [0.5, 0.13, 0.108],
        ],
        18,
      ),
    )
    for (const x of [-0.09, 0, 0.09])
      put('upper', 'webbing', block(x, 0.18, -0.148, 0.066, 0.11, 0.045, 0.012))
    put(
      'upper',
      'webbing',
      block(-0.11, 0.4, -0.135, 0.05, 0.1, 0.035, 0.01),
      block(0.185, -0.02, 0.0, 0.05, 0.17, 0.1, 0.02),
      block(-0.18, 0.02, 0.03, 0.045, 0.1, 0.08, 0.015),
    )
    put('upper', 'band', block(0.09, 0.4, -0.142, 0.03, 0.036, 0.01, 0.004))
    // Service cap.
    put(
      'head',
      'navy',
      loft(
        [
          [0.038, 0.083, 0.103, 0, 0.003],
          [0.085, 0.086, 0.107, 0, 0.004],
          [0.125, 0.074, 0.092, 0, 0.004],
          [0.142, 0.04, 0.05, 0, 0.004],
        ],
        20,
      ),
      block(0, 0.05, -0.135, 0.13, 0.012, 0.1, 0.006, 0.16),
    )
    put(
      'head',
      'brown',
      loft(
        [
          [-0.03, 0.074, 0.05, 0, 0.056],
          [0.05, 0.081, 0.06, 0, 0.046],
        ],
        16,
        2,
      ),
    )
    put('head', 'band', block(0, 0.09, -0.103, 0.026, 0.028, 0.012, 0.005))
  } else if (!hero) {
    const hair = woman ? 'auburn' : 'brown'
    put(
      'head',
      hair,
      loft(
        [
          [-0.05, 0.066, 0.045, 0, 0.055],
          [0.02, 0.083, 0.074, 0, 0.032],
          [0.075, 0.085, 0.1, 0, 0.012],
          [0.118, 0.064, 0.083, 0, 0.008],
          [0.138, 0.03, 0.04, 0, 0.01],
        ],
        20,
      ),
    )
    if (woman) {
      put(
        'head',
        hair,
        loft(
          [
            [-0.24, 0.07, 0.03, 0, 0.085],
            [-0.14, 0.092, 0.045, 0, 0.07],
            [0, 0.09, 0.065, 0, 0.05],
            [0.07, 0.07, 0.06, 0, 0.03],
          ],
          18,
        ),
      )
      for (const s of [-1, 1])
        put(
          'head',
          hair,
          bone(V(s * 0.07, 0.085, -0.03), V(s * 0.085, -0.17, 0.02), [0.02, 0.026, 0.026, 0.014]),
        )
    }
    put(
      'upper',
      coat,
      loft(
        [
          [0.545, 0.074, 0.076],
          [0.585, 0.066, 0.07, 0, -0.004],
        ],
        16,
        2,
      ),
    )
  }
  const w = hero || cop ? 1.06 : 1
  for (const s of [-1, 1]) {
    put(
      'leg' + s,
      legs,
      loft([
        [0.05, 0.075 * w, 0.088 * w, -s * 0.012],
        [-0.06, 0.088 * w, 0.098 * w],
        [-0.2, 0.08 * w, 0.088 * w],
        [-0.34, 0.066 * w, 0.072 * w],
        [-0.44, 0.06 * w, 0.064 * w],
      ]),
    )
    put(
      'shin' + s,
      legs,
      loft([
        [0.03, 0.058 * w, 0.062 * w],
        [-0.04, 0.06 * w, 0.064 * w, 0, -0.002],
        [-0.16, 0.06 * w, 0.067 * w, 0, 0.01],
        [-0.3, 0.052 * w, 0.056 * w, 0, 0.006],
        [-0.42, 0.054 * w, 0.06 * w, 0, 0.002],
      ]),
    )
    if (hero || cop) put('shin' + s, 'webbing', ball(0, -0.02, -0.05, 0.056, 0.075, 0.03))
    if (cop) put('leg' + s, 'webbing', block(s * 0.085, -0.17, 0.0, 0.03, 0.16, 0.09, 0.012))
    if (hero) put('leg' + s, 'cream', block(s * 0.089, -0.17, 0.0, 0.008, 0.28, 0.04, 0.003))
    // Boots: shaft, foot, sole.
    const shoe = 'leather'
    put(
      'shin' + s,
      shoe,
      loft(
        [
          [-0.36, 0.048, 0.055, 0, 0.004],
          [-0.44, 0.045, 0.056, 0, 0.0],
          [-0.485, 0.046, 0.064, 0, -0.006],
        ],
        14,
        2,
      ),
    )
    put('shin' + s, shoe, block(0, -0.478, -0.058, 0.088, 0.068, 0.235, 0.032))
    put('shin' + s, 'sole', block(0, -0.512, -0.052, 0.096, 0.024, 0.262, 0.011))
    const e = ELBOW[s],
      h = HAND[s],
      wrist = e.clone().lerp(h, 0.9)
    put(
      'arm' + s,
      coat,
      ball(-s * 0.012, -0.012, 0, 0.06 * w * k, 0.058 * w, 0.062 * w),
      bone(V(0, 0, 0), e, [0.054 * w * k, 0.056 * w * k, 0.051 * w, 0.046 * w]),
    )
    const short = kind === 'woman' || kind === 'man'
    put(
      'arm' + s,
      coat,
      bone(e, e.clone().lerp(h, short ? 0.35 : 0.88), [
        0.048 * w,
        0.049 * w,
        0.044 * w,
        short ? 0.045 : 0.037,
      ]),
    )
    if (short) put('arm' + s, skin, bone(e.clone().lerp(h, 0.25), wrist, [0.039, 0.036, 0.029, 0.026]))
    if (hero)
      put(
        'arm' + s,
        'cream',
        bone(e.clone().multiplyScalar(0.42), e.clone().multiplyScalar(0.55), [0.0655, 0.0645]),
      )
    // A closed hand: palm, curled fingers and a thumb.
    const glove = short ? skin : 'leather'
    put('arm' + s, glove, block(h.x, h.y, h.z + 0.012, 0.05, 0.082, 0.075, 0.022, 0.25))
    for (let f = 0; f < 4; f++)
      put('arm' + s, glove, ball(h.x - s * 0.02, h.y + 0.028 - f * 0.021, h.z - 0.032, 0.022, 0.0125, 0.019))
    put(
      'arm' + s,
      glove,
      bone(
        V(h.x - s * 0.02, h.y + 0.03, h.z + 0.02),
        V(h.x - s * 0.026, h.y + 0.044, h.z - 0.035),
        [0.014, 0.012, 0.01],
      ),
    )
  }
  const plain = (g) => {
    const o = g.index ? g.toNonIndexed() : g
    for (const name of Object.keys(o.attributes))
      if (!['position', 'normal', 'uv'].includes(name)) o.deleteAttribute(name)
    return o
  }
  const out = Object.entries(parts).flatMap(([joint, by]) =>
    Object.entries(by).map(([m, gs]) => [joint, m, mergeGeometries(gs.map(plain))]),
  )
  figures.set(kind, out)
  return out
}
const patches = {}
const patch = (word, ground) =>
  (patches[word] ??= lit(0xffffff, {
    roughness: 0.6,
    transparent: true,
    map: texture(512, 200, (c, w, h) => {
      c.clearRect(0, 0, w, h)
      c.fillStyle = ground
      c.beginPath()
      c.roundRect(0, 0, w, h, 24)
      c.fill()
      c.font = 'italic 900 148px Arial'
      c.textAlign = 'center'
      c.fillStyle = '#f2f2ee'
      c.fillText(word, w / 2, 152, w - 40)
    }),
  }))
const black = lit(0x0d0e10, { roughness: 0.5, metalness: 0.4 }),
  graphite = lit(0x24262a, { roughness: 0.32, metalness: 0.75 }),
  red = lit(0xb3170f)
// Everyone shares one skeleton: the player, the police, and the men and women
// who are pulled out of their cars.
function character(scene, kind) {
  const root = group(scene),
    body = group(root)
  const cop = kind === 'cop',
    civil = kind === 'woman' || kind === 'man'
  const light = basic(cop ? 0x53dfff : 0xffc248)
  mesh(root, new T.PlaneGeometry(1.15, 1.05).rotateX(-Math.PI / 2), shadow, 0, 0.05, 0)
  const upper = group(body)
  upper.position.y = 0.97
  const head = group(upper)
  head.position.set(0, civil || cop ? 0.722 : 0.735, -0.02)
  const joints = { upper, head },
    legs = [],
    arms = {}
  for (const s of [-1, 1]) {
    const leg = (joints['leg' + s] = group(body))
    leg.position.set(s * 0.093, 0.952, 0)
    const shin = (joints['shin' + s] = group(leg))
    shin.position.y = -0.415
    legs.push({ leg, shin, s })
    // Arms turn about the shoulder. The right hand carries the pistol, the left
    // hand handles magazines and syringes.
    const arm = (joints['arm' + s] = arms[s] = group(upper))
    arm.position.set(s * (kind === 'woman' ? 0.185 : 0.208), 0.45, 0)
  }
  const stuff = materials()
  for (const [joint, m, g] of figure(kind)) mesh(joints[joint], g, stuff[m]).castShadow = true
  if (!civil) {
    const label = patch(cop ? 'POLİS' : 'APEX', cop ? '#0b0d1200' : '#9d1c1a')
    mesh(upper, new T.PlaneGeometry(0.23, 0.09), label, 0, 0.385, cop ? 0.146 : 0.1465)
  }
  const right = arms[1],
    left = arms[-1]
  const weapon = group(right)
  weapon.position.set(-0.058, 0.004, -0.57)
  weapon.scale.set(0.42, 0.62, 0.62)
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
    if (parent !== weapon) o.scale.set(0.42, 0.62, 0.62)
    return o
  }
  const loaded = magazine(weapon, 0, -0.13, 0.008),
    dropped = magazine(upper, 0.17, 0, -0.6),
    fresh = magazine(left, 0.315, 0.04, -0.58)
  // Auto-injector: glass barrel, green dose, plunger and needle.
  const syringe = group(left)
  syringe.position.set(0.305, -0.05, -0.62)
  syringe.rotation.x = 0.25
  syringe.scale.setScalar(1.15)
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
