import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, texture, mesh, group, box, lit, basic, geom, panel, glow, clamp } from './util.js'

// Bake the stationary trim and body panels into one draw per material.
function bake(p) {
  p.updateMatrixWorld()
  const buckets = new Map()
  for (const o of [...p.children]) {
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    g.deleteAttribute('uv')
    g.applyMatrix4(o.matrix)
    if (!buckets.has(o.material)) buckets.set(o.material, [])
    buckets.get(o.material).push(g)
    p.remove(o)
  }
  for (const [m, gs] of buckets) {
    m.side = T.DoubleSide
    mesh(p, mergeGeometries(gs), m)
  }
}
// Press dents into a set of meshes. Shared corners move together, so panels
// crumple without tearing. The original shape is kept for repairs.
const noise = (x, y, z) => {
  const s =
    Math.sin(Math.round(x * 90) * 12.99 + Math.round(y * 90) * 78.23 + Math.round(z * 90) * 37.72) * 43758.5
  return s - Math.floor(s)
}
export function press(geometry, base, { x, z, power }) {
  const pos = geometry.attributes.position,
    normal = geometry.attributes.normal
  const spread = (0.5 + 0.62 * power) ** 2
  // Dominant face: bumpers fold lengthways, doors fold inwards.
  const px = -((x / 1.05) ** 3),
    pz = -((z / 2.36) ** 3)
  const size = Math.hypot(px, pz) || 1
  for (let i = 0; i < pos.count; i++) {
    const bx = base[i * 3],
      by = base[i * 3 + 1],
      bz = base[i * 3 + 2]
    const w = Math.exp(-((bx - x) ** 2 + (bz - z) ** 2) / spread)
    if (w < 0.03) continue
    const n = noise(bx, by, bz)
    const depth = power * 0.5 * w * (0.5 + n * 0.9)
    const most = (v, from, reach) => clamp(v, from - reach, from + reach)
    pos.setXYZ(
      i,
      most(pos.getX(i) + (px / size) * depth, bx, 0.42),
      Math.max(0.12, most(pos.getY(i) + (n - 0.62) * depth * 0.55, by, 0.2)),
      most(pos.getZ(i) + (pz / size) * depth, bz, 0.62),
    )
    if (normal) {
      const k = Math.min(1, power * w * 1.5)
      normal.setXYZ(
        i,
        normal.getX(i) + (n - 0.5) * k,
        normal.getY(i) + (noise(bz, bx, by) - 0.5) * k,
        normal.getZ(i) + (noise(by, bz, bx) - 0.5) * k,
      )
    }
  }
  pos.needsUpdate = true
  if (normal) normal.needsUpdate = true
}
// Follows the scars of one simulated car. A new list means a new or mended car.
export function bodywork(meshes, onChange = () => {}) {
  const parts = meshes.map((o) => ({
    g: o.geometry,
    base: o.geometry.attributes.position.array.slice(),
    normal: o.geometry.attributes.normal.array.slice(),
  }))
  let source = null,
    applied = 0
  return (c) => {
    if (c.dents !== source) {
      if (applied)
        for (const { g, base, normal } of parts) {
          g.attributes.position.array.set(base)
          g.attributes.normal.array.set(normal)
          g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true
        }
      source = c.dents
      applied = 0
      onChange(null)
    }
    while (applied < source.length) {
      const dent = source[applied++]
      for (const { g, base } of parts) press(g, base, dent)
      onChange(dent)
    }
  }
}
const rubber = lit(0x10111a, { roughness: 0.84 }),
  carbon = lit(0x101222, { metalness: 0.38, roughness: 0.44 }),
  chrome = lit(0x9394a2, { metalness: 0.86, roughness: 0.21 }),
  black = basic(0x060610),
  led = basic(0xff1025),
  strip = basic(0xffd6bb),
  glass = lit(0x10152c, { metalness: 0.58, roughness: 0.15, envMapIntensity: 1.25 }),
  rim = lit(0x262834, { metalness: 0.76, roughness: 0.26 }),
  brake = basic(0xff9f20)
export const shadow = basic(0x070412, {
  map: texture(128, 256, (ctx) => {
    // Smooth contact shadow, independent of browser support for Canvas filters.
    const pixels = ctx.createImageData(128, 256)
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 128; x++) {
        const dx = Math.max(0, Math.abs(x - 63.5) - 32)
        const dy = Math.max(0, Math.abs(y - 127.5) - 81)
        const a = clamp(1 - Math.hypot(dx / 32, dy / 47), 0, 1)
        pixels.data.set([255, 255, 255, 255 * a * a * (3 - 2 * a)], (128 * y + x) * 4)
      }
    ctx.putImageData(pixels, 0, 0)
  }),
  transparent: true,
  opacity: 0.93,
  depthWrite: false,
})
function tire(detail) {
  const t = new T.Group()
  function disc(m, r, w, x) {
    mesh(t, new T.CylinderGeometry(r, r, w, detail ? 40 : 16), m, x, 0, 0).rotation.z = Math.PI / 2
  }
  disc(rubber, 0.389, 0.33, 0)
  disc(rim, 0.304, 0.34, 0)
  disc(black, 0.277, 0.345, 0)
  if (detail) {
    disc(rim, 0.217, 0.349, 0)
    disc(chrome, 0.06, 0.385, 0)
    box(t, brake, 0.176, 0.01, 0.166, 0.01, 0.22, 0.066)
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5
      for (let k of [-1, 1]) {
        const b = a + k * 0.075
        box(t, chrome, 0.186, Math.cos(b) * 0.175, Math.sin(b) * 0.175, 0.021, 0.25, 0.016, a + k * 0.185)
        box(t, rim, 0.181, Math.cos(b) * 0.17, Math.sin(b) * 0.17, 0.028, 0.26, 0.031, a + k * 0.18)
      }
      for (let j = 0; j < 3; j++) {
        const b = a + j * 0.207
        discBolt(b)
      }
    }
    function discBolt(b) {
      box(t, black, 0.177, Math.cos(b) * 0.198, Math.sin(b) * 0.198, 0.004, 0.012, 0.012, b)
    }
    for (let j = 0; j < 3; j++)
      mesh(t, new T.TorusGeometry(0.388, 0.003, 5, 48), black, (j - 1) * 0.077, 0, 0).rotation.y = 1.571
  }
  bake(t)
  return t
}
export const tires = [tire(false), tire(true)]
// Longitudinal body profiles [distance, half width, shoulder, hood height].
const profile = [
  [-2.46, 0.81, 0.405, 0.445],
  [-2.28, 1.002, 0.56, 0.54],
  [-1.91, 1.071, 0.735, 0.648],
  [-1.52, 1.085, 0.852, 0.72],
  [-1.14, 1.05, 0.826, 0.757],
  [-0.68, 1.006, 0.77, 0.772],
  [0.26, 1.017, 0.773, 0.768],
  [0.86, 1.084, 0.849, 0.801],
  [1.45, 1.132, 0.947, 0.847],
  [1.87, 1.119, 0.954, 0.887],
  [2.27, 1.057, 0.933, 0.936],
  [2.38, 1.014, 0.846, 0.852],
]
function shape(z) {
  const i = profile.findIndex((a) => a[0] >= z),
    a = profile[Math.max(i - 1, 0)],
    b = profile[i]
  return a.map((v, k) => T.MathUtils.lerp(v, b[k], (z - a[0]) / (b[0] - a[0] || 1)))
}
function loft(p, m, rows, smooth = true) {
  const coords = rows.flat(2),
    cols = rows[0].length,
    indices = []
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j,
        b = a + cols
      indices.push(a, b, a + 1, a + 1, b, b + 1)
    }
  const geo = geom(coords, null, indices)
  m.flatShading = !smooth
  mesh(p, geo, m)
}
export function makeCar(color, hero = false) {
  const car = new T.Group(),
    body = group(car),
    paint = lit(color, { metalness: 0.39, roughness: 0.23, envMapIntensity: 1.05 })
  const wheels = [],
    jets = [],
    lights = []
  const sections = profile.map((p) => p[0])
  for (const z of [-1.52, 1.51])
    for (let i = 0; i <= 16; i++) sections.push(z + 0.431 * Math.cos((i * Math.PI) / 16))
  sections.sort((a, b) => a - b)
  const rows = [...new Set(sections)].map(shape)
  loft(
    body,
    paint,
    rows.map(([z, w, h, c]) => [
      [-w, h - 0.072, z],
      [-w * 0.963, h - 0.014, z],
      [-w * 0.885, h, z],
      [-w * 0.695, c + 0.018, z],
      [-w * 0.5, c, z],
      [0, c + 0.012, z],
      [w * 0.5, c, z],
      [w * 0.695, c + 0.018, z],
      [w * 0.885, h, z],
      [w * 0.963, h - 0.014, z],
      [w, h - 0.072, z],
    ]),
  )
  box(body, carbon, 0, 0.246, 0, 1.81, 0.21, 4.58)
  for (const s of [-1, 1]) {
    const side = (m, pts) =>
      panel(
        body,
        m,
        pts.map(([x, y, z]) => [s * x, y, z]),
      )
    const sideRow = rows.map(([z, w, h]) => {
      const d = Math.min(Math.abs(z + 1.52), Math.abs(z - 1.51))
      const b = d < 0.4311 ? 0.39 + Math.sqrt(Math.max(0, 0.431 ** 2 - d * d)) : 0.199
      const top = h - 0.072
      return [
        [s * w, top, z],
        [s * (w + 0.008), Math.max(top - 0.057, b), z],
        [s * (w - 0.036), Math.max(top - 0.19, b), z],
        [s * (w - 0.017), b, z],
      ]
    })
    loft(body, paint, sideRow)
    for (const z of [-1.52, 1.51]) {
      const w = tires[+hero].clone()
      w.position.set(s * (z < 0 ? 0.915 : 0.953), 0.395, z)
      w.rotation.order = 'YXZ'
      if (s < 0) w.rotation.y = Math.PI
      car.add(w)
      wheels.push(w)
      mesh(body, new T.CylinderGeometry(0.436, 0.436, 0.317, 24), black, s * 0.86, 0.395, z).rotation.z =
        1.571
    }
    side(carbon, [
      [1.042, 0.235, -1.12],
      [1.107, 0.302, 1.1],
      [1.111, 0.154, 1.13],
      [1.035, 0.132, -1.17],
    ])
    side(paint, [
      [1.015, 0.237, -1.11],
      [1.11, 0.354, 1.067],
      [1.11, 0.262, 1.02],
      [1.054, 0.184, -0.95],
    ])
    side(black, [
      [1.023, 0.48, 0.02],
      [1.1, 0.688, 0.94],
      [1.065, 0.357, 0.772],
    ])
    side(carbon, [
      [1.031, 0.465, 0.13],
      [1.093, 0.625, 0.873],
      [1.066, 0.392, 0.762],
    ])
    box(body, carbon, s * 1.04, 0.694, 0.478, 0.017, 0.03, 0.175, 0, s * 0.089)
    // Rear fenders and diffuser
    side(paint, [
      [0.94, 0.795, 2.38],
      [1.02, 0.771, 2.38],
      [1.059, 0.447, 2.259],
      [0.851, 0.277, 2.31],
      [0.773, 0.579, 2.398],
    ])
    side(paint, [
      [0.98, 0.68, 2.384],
      [1.026, 0.543, 2.37],
      [0.78, 0.306, 2.368],
      [0.707, 0.431, 2.396],
    ])
    side(black, [
      [0.72, 0.609, 2.403],
      [0.997, 0.616, 2.39],
      [0.823, 0.399, 2.394],
      [0.741, 0.413, 2.397],
    ])
    for (let k = 0; k < 4; k++)
      box(body, carbon, s * (0.852 - k * 0.012), 0.572 - k * 0.04, 2.402, 0.19 - k * 0.025, 0.012, 0.018)
    side(carbon, [
      [0.398, 0.35, 2.407],
      [0.981, 0.34, 2.355],
      [1.065, 0.159, 2.352],
      [0.428, 0.128, 2.425],
    ])
    for (const dx of [0.525, 0.695]) {
      mesh(body, new T.CylinderGeometry(0.084, 0.091, 0.18, 16), chrome, s * dx, 0.308, 2.389).rotation.x =
        1.571
      mesh(body, new T.CylinderGeometry(0.065, 0.071, 0.19, 16), black, s * dx, 0.308, 2.389).rotation.x =
        1.571
    }
    side(led, [
      [0.214, 0.758, 2.416],
      [0.988, 0.806, 2.414],
      [0.93, 0.714, 2.419],
      [0.394, 0.691, 2.419],
    ])
    side(strip, [
      [0.278, 0.749, 2.424],
      [0.958, 0.79, 2.424],
      [0.937, 0.768, 2.425],
      [0.328, 0.731, 2.425],
    ])
    for (let i = 0; i < 4; i++)
      box(body, led, s * (0.88 - 0.093 * i), 0.691, 2.427, 0.051, 0.079, 0.013, 0, 0, -s * 0.48)
    // Front fascia, mirror stalks and headlights
    side(black, [
      [0.32, 0.392, -2.477],
      [0.854, 0.41, -2.462],
      [1, 0.183, -2.283],
      [0.529, 0.172, -2.46],
    ])
    side(strip, [
      [0.453, 0.481, -2.414],
      [0.96, 0.599, -2.186],
      [0.894, 0.501, -2.345],
      [0.611, 0.456, -2.451],
    ])
    box(body, carbon, s * 0.942, 0.847, -0.649, 0.309, 0.047, 0.068, 0, -s * 0.6, s * 0.29)
    box(body, paint, s * 1.106, 0.919, -0.56, 0.224, 0.103, 0.147, 0, s * 0.28, s * 0.085)
    box(body, glass, s * 1.113, 0.918, -0.486, 0.196, 0.075, 0.012, 0, s * 0.28, s * 0.085)
  }
  // Canopy, side pillars, glass and engine cover
  const roof = [
    [-1.061, 0.87, 0.78, 0.77],
    [-0.325, 0.732, 1.213, 0.862],
    [-0.16, 0.719, 1.283, 0.86],
    [0.12, 0.712, 1.308, 0.863],
    [0.619, 0.703, 1.286, 0.882],
    [0.828, 0.732, 1.245, 0.901],
    [1.739, 0.91, 0.878, 0.874],
  ]
  const canopy = roof.map(([z, w, y, b]) => [
    [-0.923, b - 0.082, z],
    [-w, y - 0.073, z],
    [-w * 0.87, y - 0.01, z],
    [0, y + 0.024, z],
    [w * 0.87, y - 0.01, z],
    [w, y - 0.073, z],
    [0.923, b - 0.082, z],
  ])
  loft(body, glass, canopy)
  loft(
    body,
    paint,
    canopy.slice(2, -1).map((r) => r.slice(1, -1).map(([x, y, z]) => [x * 1.009, y + 0.013, z])),
  )
  for (const s of [-1, 1]) {
    const rail = roof.map(([z, w, y]) => [
      [s * (w + 0.02), y - 0.086, z],
      [s * (w + 0.014), y - 0.046, z],
      [s * w * 0.916, y + 0.001, z],
    ])
    loft(body, paint, rail)
    panel(body, paint, [
      [s * 0.732, 1.243, 0.724],
      [s * 0.699, 1.244, 0.869],
      [s * 0.931, 0.878, 1.853],
      [s * 0.97, 0.827, 0.535],
    ])
    panel(body, carbon, [
      [s * 0.727, 1.227, 0.676],
      [s * 0.947, 0.823, 0.583],
      [s * 0.94, 0.815, 0.483],
    ])
    box(body, carbon, s * 0.626, 1.013, 2.009, 0.053, 0.271, 0.146, -0.33)
    box(body, carbon, s * 1.097, 1.162, 2.036, 0.032, 0.163, 0.431, -0.074)
    box(body, paint, s * 1.112, 1.2, 2.036, 0.01, 0.045, 0.42, -0.074)
  }
  for (let i = 0; i < 6; i++)
    box(body, carbon, 0, 1.227 - i * 0.055, 0.993 + 0.134 * i, 1.277 + 0.05 * i, 0.032, 0.114, 0.242)
  box(body, carbon, 0, 1.152, 2.047, 2.2, 0.056, 0.295, -0.098)
  box(body, rim, 0, 1.178, 2.192, 2.192, 0.024, 0.023)
  box(body, black, 0, 0.585, 2.334, 1.923, 0.474, 0.134)
  box(body, paint, 0, 0.859, 2.361, 2.034, 0.058, 0.091)
  box(body, paint, 0, 0.598, 2.387, 1.559, 0.048, 0.047)
  box(body, carbon, 0, 0.438, 2.373, 0.916, 0.28, 0.072)
  box(body, carbon, 0, 0.17, 2.273, 1.762, 0.097, 0.31)
  for (let i = -3; i <= 3; i++) box(body, black, i * 0.129, 0.211, 2.359, 0.034, 0.18, 0.23, -0.32)
  box(body, paint, 0, 0.411, -2.409, 1.758, 0.088, 0.133)
  box(body, black, 0, 0.297, -2.391, 1.513, 0.219, 0.149)
  box(body, carbon, 0, 0.154, -2.331, 1.954, 0.065, 0.273)
  box(body, strip, 0, 0.733, 2.427, 0.094, 0.028, 0.012, 0, 0, -0.21)
  bake(body)
  const dents = bodywork([...body.children])
  // Scorch the paint as wear builds up, without touching the chosen colour.
  const soot = { value: 0 }
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.soot = soot
    shader.vertexShader =
      'varying vec3 shell;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nshell=position;')
    shader.fragmentShader =
      'varying vec3 shell;uniform float soot;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float grime=sin(shell.x*9.+sin(shell.z*7.))*sin(shell.z*11.+shell.y*13.)*.5+.5;
        float scratch=step(.955,fract(sin(dot(floor(vec2(shell.z*34.,shell.y*19.+shell.x*7.)),vec2(12.9,78.2)))*43758.5));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.032,.04),clamp(soot*(.3+grime*.85),0.,.93));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62),scratch*min(1.,soot*2.2)*.6);`,
      )
  }
  car.worn = (c, level) => {
    dents(c)
    soot.value = level
  }
  if (hero) {
    const plate = basic(0xffffff, {
      map: texture(256, 80, (c) => {
        c.fillStyle = '#080b16'
        c.fillRect(0, 0, 256, 80)
        c.strokeStyle = '#858390'
        c.lineWidth = 5
        c.strokeRect(2, 2, 252, 76)
        c.fillStyle = '#fcfcfc'
        c.font = 'italic 900 49px Arial'
        c.textAlign = 'center'
        c.fillText('APEX', 125, 58)
        c.fillStyle = '#ffe429'
        c.fillRect(208, 20, 8, 37)
        c.fillRect(221, 20, 8, 37)
      }),
    })
    mesh(body, new T.PlaneGeometry(0.401, 0.127), plate, 0, 0.483, 2.418)
  }
  for (const s of [-1, 1]) {
    lights.push(glow(body, 0xff0917, s * 0.663, 0.751, 2.452, 1.23, 0.36, 0.68))
    const jet = group(body)
    jet.position.set(s * 0.612, 0.31, 2.48)
    for (let i of [-1, 1]) {
      mesh(jet, new T.ConeGeometry(0.087, 0.95, 8), basic(0x79ffff), i * 0.08, 0, 0.473).rotation.x = 1.571
    }
    glow(jet, 0x00caff, 0, 0, 0.52, 1.3, 1.65)
    glow(jet, 0x2780ff, 0, 0, 0.95, 1.1, 1.3)
    jet.visible = false
    jets.push(jet)
  }
  const shade = mesh(car, new T.PlaneGeometry(3.17, 6.16), shadow, 0, 0.029, 0)
  shade.rotation.x = -Math.PI / 2
  car.paint = paint
  car.update = (dist, boost, braking, air, lean, handling = null) => {
    for (const w of wheels) {
      const sign = Math.sign(w.position.x)
      w.rotation.x -= (sign * dist) / 0.39
      w.rotation.y =
        (sign < 0 ? Math.PI : 0) +
        (w.position.z < 0 && handling ? handling.slide * 0.3 - handling.steering * 0.16 : 0)
    }
    body.position.y = handling?.spring || 0
    body.rotation.x = handling ? clamp(handling.acceleration * 0.00092, -0.029, 0.022) : 0
    for (const j of jets) {
      j.visible = boost
      j.scale.z = (0.88 + Math.random() * 0.55) * (handling?.turbo ? 1.5 : 1)
    }
    for (const l of lights) {
      l.material.opacity = braking ? 2.2 : 0.69
      l.scale.set(braking ? 1.87 : 1.23, braking ? 0.82 : 0.36, 1)
    }
    shade.visible = air < 0.15
    body.rotation.z = clamp(lean, -1, 1) * 0.031
  }
  return car
}
