import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Car bodies are nets of smooth curves. Every station lists where the character
// lines of the body pass (sill, waist, shoulder, bonnet...). The curves between
// the stations and the bulge between the lines give the surface.

function through(rows, t) {
  const n = rows.length - 1,
    i = Math.min(n - 1, Math.max(0, Math.floor(t))),
    f = t - i
  const a = rows[Math.max(0, i - 1)],
    b = rows[i],
    c = rows[i + 1],
    d = rows[Math.min(n, i + 2)]
  const one = (k) => {
    const p = b[k],
      q = c[k]
    // Limited slopes: a line never overshoots the points it was drawn through.
    const slope = (l, m, r) => ((r - m) * (m - l) <= 0 ? 0 : 0.5 * (r - l))
    const s = i ? slope(a[k], p, q) : q - p,
      e = i < n - 1 ? slope(p, q, d[k]) : q - p
    const f2 = f * f,
      f3 = f2 * f
    return p * (2 * f3 - 3 * f2 + 1) + s * (f3 - 2 * f2 + f) + q * (3 * f2 - 2 * f3) + e * (f3 - f2)
  }
  return [one(0), one(1), one(2)]
}
// Narrow faces beside a crease act as the small radius of pressed metal.
const ACROSS = [0, 0.045, 0.16, 0.36, 0.6, 0.82, 0.955]

export function net(stations, bulge, { steps = 6, across = ACROSS } = {}) {
  const lines = stations[0].length,
    rows = []
  const line = (k) => stations.map((s) => s[k])
  const all = Array.from({ length: lines }, (_, k) => line(k))
  const count = (stations.length - 1) * steps
  for (let i = 0; i <= count; i++) {
    const t = i / steps
    const at = all.map((l) => through(l, t))
    const next = all.map((l) => through(l, Math.min(stations.length - 1, t + 0.05)))
    const last = all.map((l) => through(l, Math.max(0, t - 0.05)))
    const row = []
    for (let k = 0; k < lines - 1; k++) {
      const a = at[k],
        b = at[k + 1]
      const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        g = [next[k][0] - last[k][0], next[k][1] - last[k][1], next[k][2] - last[k][2]]
      const n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]],
        size = Math.hypot(...n) || 1
      const swell = typeof bulge[k] === 'function' ? bulge[k](t) : bulge[k]
      for (const u of across) {
        const h = (swell * 4 * u * (1 - u)) / size
        row.push([
          a[0] + e[0] * u + n[0] * h,
          a[1] + e[1] * u + n[1] * h,
          a[2] + e[2] * u + n[2] * h,
          k + u,
          t,
        ])
      }
    }
    row.push([...at[lines - 1], lines - 1, t])
    rows.push(row)
  }
  return rows
}
// Turn a net into geometry, one part per name, mirrored to the other side.
// sort(cell) gives the name of the part a cell belongs to, or null for a hole.
export function parts(rows, sort, mirror = true) {
  const cols = rows[0].length
  const whole = new T.BufferGeometry(),
    flat = []
  for (const r of rows) for (const p of r) flat.push(p[0], p[1], p[2])
  const cells = new Map(),
    every = []
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j,
        b = a + cols
      const quad = [a, a + 1, b, a + 1, b + 1, b]
      every.push(...quad)
      const p = rows[i][j],
        q = rows[i + 1][j + 1]
      const name = sort({
        x: (p[0] + q[0]) / 2,
        y: (p[1] + q[1]) / 2,
        z: (p[2] + q[2]) / 2,
        u: (p[3] + q[3]) / 2,
        t: (p[4] + q[4]) / 2,
      })
      if (!name) continue
      if (!cells.has(name)) cells.set(name, [])
      cells.get(name).push(...quad)
    }
  whole.setAttribute('position', new T.Float32BufferAttribute(flat, 3))
  whole.setIndex(every)
  whole.computeVertexNormals()
  const normal = whole.attributes.normal
  if (mirror)
    for (let i = 0; i < normal.count; i++)
      if (Math.abs(flat[i * 3]) < 1e-4) {
        const y = normal.getY(i),
          z = normal.getZ(i),
          l = Math.hypot(y, z) || 1
        normal.setXYZ(i, 0, y / l, z / l)
      }
  const out = {}
  for (const [name, index] of cells) {
    const half = pick(flat, normal.array, index)
    if (!mirror) {
      out[name] = half
      continue
    }
    const other = half.clone()
    for (const a of [other.attributes.position, other.attributes.normal])
      for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i))
    const idx = other.index.array
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]
    out[name] = mergeGeometries([half, other])
  }
  return out
}
function pick(pos, normal, index) {
  const map = new Map(),
    p = [],
    n = [],
    idx = index.map((i) => {
      if (!map.has(i)) {
        map.set(i, map.size)
        p.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])
        n.push(normal[i * 3], normal[i * 3 + 1], normal[i * 3 + 2])
      }
      return map.get(i)
    })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
  g.setIndex(idx)
  return g
}
// A closed bar along a path: splitters, wheel arch lips and window seals.
export function rail(path, section, closed = true) {
  const pos = [],
    idx = [],
    n = section.length
  path.forEach((p, i) => {
    const a = path[Math.max(0, i - 1)],
      b = path[Math.min(path.length - 1, i + 1)]
    const f = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const out = new T.Vector3(...(p[3] || [1, 0, 0]))
    out.addScaledVector(f, -out.dot(f)).normalize()
    const up = f.clone().cross(out)
    for (const [u, v] of section)
      pos.push(p[0] + out.x * u + up.x * v, p[1] + out.y * u + up.y * v, p[2] + out.z * u + up.z * v)
    if (i)
      for (let k = 0; k < (closed ? n : n - 1); k++) {
        const c = (i - 1) * n + k,
          d = (i - 1) * n + ((k + 1) % n)
        idx.push(c, d, c + n, d, d + n, c + n)
      }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  // Hard edges between the sides of the bar.
  const flat = g.toNonIndexed()
  flat.computeVertexNormals()
  flat.setIndex([...Array(flat.attributes.position.count).keys()])
  return flat
}
export const flip = (g) => {
  const o = g.clone()
  for (const a of [o.attributes.position, o.attributes.normal])
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i))
  const idx = o.index.array
  for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]
  return o
}
// Half width of a net at a height and length, read from its nearest points.
export function widthAt(rows, z, y, from = 0, to = 3) {
  let best = 1,
    near = 1e9
  for (const r of rows)
    for (const p of r) {
      if (p[3] < from || p[3] > to || p[0] < 0.5) continue
      const d = (p[2] - z) ** 2 + (p[1] - y) ** 2
      if (d < near) {
        near = d
        best = p[0]
      }
    }
  return best
}

// ---------------------------------------------------------------- the coupé
// [sill edge, sill, waist, shoulder, inner fender, centre] from nose to tail.
const row = (s0, s1, s2, s3, s4x, s4y, s5y) => [s0, s1, s2, s3, [s4x, s4y, s3[2]], [0, s5y, s3[2]]]
const coupe = [
  row([0, 0.12, -2.42], [0, 0.22, -2.47], [0, 0.36, -2.48], [0, 0.415, -2.41], 0, 0.417, 0.418),
  row(
    [0.42, 0.12, -2.4],
    [0.43, 0.22, -2.45],
    [0.43, 0.363, -2.455],
    [0.42, 0.425, -2.38],
    0.24,
    0.43,
    0.432,
  ),
  row(
    [0.79, 0.12, -2.26],
    [0.83, 0.225, -2.3],
    [0.84, 0.385, -2.29],
    [0.81, 0.47, -2.21],
    0.46,
    0.476,
    0.478,
  ),
  row(
    [0.935, 0.12, -2.0],
    [0.97, 0.235, -2.0],
    [0.985, 0.445, -1.97],
    [0.925, 0.594, -1.93],
    0.55,
    0.57,
    0.556,
  ),
  row(
    [0.98, 0.12, -1.72],
    [1.008, 0.25, -1.71],
    [1.025, 0.51, -1.69],
    [0.958, 0.712, -1.67],
    0.585,
    0.652,
    0.63,
  ),
  row(
    [0.99, 0.12, -1.42],
    [1.022, 0.26, -1.42],
    [1.043, 0.552, -1.42],
    [0.968, 0.785, -1.4],
    0.605,
    0.718,
    0.692,
  ),
  row([0.975, 0.12, -1.0], [1.0, 0.268, -1.0], [1.02, 0.566, -1.0], [0.955, 0.785, -1.0], 0.625, 0.775, 0.76),
  row(
    [0.955, 0.12, -0.5],
    [0.98, 0.272, -0.5],
    [0.998, 0.57, -0.5],
    [0.938, 0.768, -0.5],
    0.645,
    0.785,
    0.79,
  ),
  row([0.958, 0.12, 0.1], [0.985, 0.277, 0.1], [1.005, 0.582, 0.1], [0.945, 0.776, 0.1], 0.665, 0.79, 0.795),
  row(
    [0.98, 0.125, 0.65],
    [1.018, 0.285, 0.65],
    [1.045, 0.606, 0.65],
    [0.985, 0.81, 0.65],
    0.685,
    0.826,
    0.83,
  ),
  row(
    [1.005, 0.13, 1.05],
    [1.05, 0.292, 1.05],
    [1.082, 0.626, 1.05],
    [1.012, 0.852, 1.05],
    0.71,
    0.866,
    0.862,
  ),
  row([1.02, 0.135, 1.45], [1.07, 0.3, 1.45], [1.102, 0.64, 1.45], [1.022, 0.882, 1.45], 0.72, 0.892, 0.886),
  row([1.01, 0.15, 1.9], [1.055, 0.31, 1.92], [1.088, 0.65, 1.94], [1.008, 0.888, 1.95], 0.72, 0.9, 0.9),
  row([0.965, 0.17, 2.2], [1.02, 0.32, 2.25], [1.058, 0.655, 2.3], [0.985, 0.88, 2.31], 0.71, 0.896, 0.9),
  row([0.925, 0.19, 2.3], [0.985, 0.33, 2.37], [1.02, 0.658, 2.45], [0.955, 0.865, 2.48], 0.7, 0.885, 0.89),
]
export const FRONT = -1.42,
  REAR = 1.42,
  FRONT_R = 0.348,
  REAR_R = 0.362

const cabin = [
  // [window base, roof edge, centre line]
  [
    [0.83, 0.755, -1.06],
    [0.8, 0.764, -1.09],
    [0, 0.765, -1.3],
  ],
  [
    [0.885, 0.76, -0.72],
    [0.735, 0.935, -0.7],
    [0, 0.955, -0.82],
  ],
  [
    [0.9, 0.76, -0.3],
    [0.64, 1.085, -0.26],
    [0, 1.112, -0.32],
  ],
  [
    [0.905, 0.768, 0.1],
    [0.606, 1.142, 0.08],
    [0, 1.168, 0.05],
  ],
  [
    [0.905, 0.785, 0.42],
    [0.6, 1.14, 0.45],
    [0, 1.165, 0.45],
  ],
  [
    [0.9, 0.815, 0.75],
    [0.612, 1.098, 0.78],
    [0, 1.118, 0.78],
  ],
  [
    [0.88, 0.85, 1.2],
    [0.64, 1.02, 1.2],
    [0, 1.03, 1.2],
  ],
  [
    [0.85, 0.87, 1.7],
    [0.67, 0.945, 1.7],
    [0, 0.95, 1.7],
  ],
  [
    [0.82, 0.87, 2.25],
    [0.7, 0.886, 2.25],
    [0, 0.888, 2.25],
  ],
]
let model
export function coupeModel() {
  if (model) return model
  const skin = net(coupe, [0.004, 0.014, 0.01, 0.007, 0.01])
  const glass = net(cabin, [0.012, 0.012], { steps: 8 })
  const shell = parts(skin, (c) => (c.u > 4 && c.z > -1.0 && c.z < 0.62 ? null : 'paint'))
  const top = parts(glass, (c) => {
    if (c.u > 1) {
      const edge = c.u < 1.1
      if (c.t < 2.55) return edge ? 'pillar' : 'window'
      if (c.t < 4.25) return 'paint'
      if (edge || c.u < 1.2) return 'paint'
      return c.t < 4.9 ? 'dark' : 'deck'
    }
    if (c.t < 0.32) return 'pillar'
    if (c.t < 4.12 && c.u > 0.1 && c.u < 0.9) return 'window'
    if (c.t < 4.4) return c.u >= 0.9 && c.t > 2.4 ? 'paint' : 'pillar'
    return 'paint'
  })
  const deck = (z) => {
    let best = glass[0][glass[0].length - 1]
    for (const r of glass) {
      const p = r[r.length - 1]
      if (Math.abs(p[2] - z) < Math.abs(best[2] - z)) best = p
    }
    return best[1]
  }
  model = { shell, top, skin, deck, tail: tail(skin) }
  return model
}
// Half width and length of the last section of a body at a height.
function ending(skin) {
  const last = skin[skin.length - 1]
  return (y) => {
    for (let j = 1; j < last.length; j++) {
      const a = last[j - 1],
        b = last[j]
      if (b[1] >= y && b[1] > a[1]) {
        const f = (y - a[1]) / (b[1] - a[1])
        return { x: a[0] + (b[0] - a[0]) * f, z: a[2] + (b[2] - a[2]) * f }
      }
    }
    return { x: last[last.length - 1][0] || 0.9, z: last[last.length - 1][2] }
  }
}
// The flat rear end: a painted frame round a recessed black panel.
function tail(skin) {
  const width = ending(skin)
  const TOP = 0.828,
    BOTTOM = 0.462,
    DEEP = 0.07
  const heights = [
    0.192,
    0.26,
    0.34,
    0.4,
    0.452,
    BOTTOM,
    BOTTOM,
    0.55,
    0.64,
    0.72,
    TOP,
    TOP,
    0.836,
    0.85,
    0.8649,
  ]
  const across = [0, 0.25, 0.5, 0.72, 0.9, 0.943, 0.95, 0.95, 0.975, 1]
  const grid = heights.map((y, i) => {
    const w = width(y)
    return across.map((k, j) => {
      const inside = i >= 6 && i <= 10 && j <= 6
      const crown = i > 11 ? 0.024 * (1 - k ** 4) * ((i - 11) / 3) : 0
      // The bumper stands proud of the panel, the edges are rolled.
      const lip = i <= 5 ? 0.024 * Math.sin(Math.min(1, (y - 0.19) / 0.27) * 2.6) * (1 - k ** 8) : 0
      const over = i >= 11 ? 0.022 * (1 - k ** 8) : 0
      return [w.x * k, y + crown, w.z + 0.035 * (1 - k ** 4) + lip + over - (inside ? DEEP : 0), j, i]
    })
  })
  const { paint, panel } = parts(grid, (c) => (c.t > 5 && c.t < 11 && c.u < 7 ? 'panel' : 'paint'))
  return { paint, panel, width, TOP, BOTTOM, DEEP, z: 2.45 + 0.035 - DEEP }
}

// ---------------------------------------------------------------- the saloon
// Police cars and the traffic share this body.
const saloon = [
  row([0, 0.16, -2.38], [0, 0.3, -2.45], [0, 0.56, -2.46], [0, 0.7, -2.38], 0, 0.704, 0.706),
  row([0.42, 0.16, -2.35], [0.44, 0.3, -2.42], [0.44, 0.565, -2.43], [0.43, 0.708, -2.34], 0.24, 0.72, 0.724),
  row([0.76, 0.16, -2.2], [0.8, 0.31, -2.26], [0.805, 0.58, -2.25], [0.75, 0.735, -2.16], 0.44, 0.765, 0.772),
  row([0.88, 0.16, -1.95], [0.93, 0.32, -1.96], [0.94, 0.62, -1.93], [0.86, 0.795, -1.88], 0.52, 0.825, 0.83),
  row(
    [0.925, 0.17, -1.45],
    [0.975, 0.33, -1.45],
    [0.985, 0.66, -1.45],
    [0.895, 0.865, -1.42],
    0.58,
    0.888,
    0.895,
  ),
  row([0.92, 0.18, -0.95], [0.965, 0.34, -0.95], [0.98, 0.68, -0.95], [0.9, 0.91, -0.95], 0.62, 0.938, 0.948),
  row([0.915, 0.18, -0.2], [0.965, 0.345, -0.2], [0.985, 0.69, -0.2], [0.905, 0.94, -0.2], 0.64, 0.95, 0.955),
  row([0.915, 0.18, 0.6], [0.97, 0.345, 0.6], [0.99, 0.7, 0.6], [0.905, 0.965, 0.6], 0.64, 0.97, 0.975),
  row([0.925, 0.18, 1.42], [0.98, 0.345, 1.42], [1.0, 0.71, 1.42], [0.9, 0.985, 1.42], 0.62, 1.0, 1.005),
  row([0.9, 0.19, 1.95], [0.955, 0.35, 1.98], [0.975, 0.72, 1.98], [0.87, 0.985, 1.98], 0.6, 1.015, 1.025),
  row([0.82, 0.21, 2.28], [0.88, 0.37, 2.36], [0.9, 0.73, 2.42], [0.8, 0.975, 2.4], 0.56, 1.015, 1.03),
]
const cabinet = [
  [
    [0.8, 0.9, -1.0],
    [0.77, 0.915, -1.03],
    [0, 0.93, -1.2],
  ],
  [
    [0.865, 0.915, -0.6],
    [0.7, 1.14, -0.58],
    [0, 1.18, -0.74],
  ],
  [
    [0.875, 0.93, -0.15],
    [0.625, 1.355, -0.1],
    [0, 1.4, -0.2],
  ],
  [
    [0.875, 0.95, 0.4],
    [0.6, 1.405, 0.4],
    [0, 1.45, 0.38],
  ],
  [
    [0.865, 0.965, 0.95],
    [0.61, 1.375, 0.95],
    [0, 1.42, 0.97],
  ],
  [
    [0.84, 0.98, 1.4],
    [0.66, 1.2, 1.42],
    [0, 1.24, 1.48],
  ],
  [
    [0.8, 0.985, 1.8],
    [0.72, 1.02, 1.84],
    [0, 1.03, 1.94],
  ],
]
export const SALOON = { front: -1.45, rear: 1.42, r: 0.345 }
const saloons = {}
export function saloonModel(fine) {
  if (saloons[fine]) return saloons[fine]
  const across = fine ? ACROSS : [0, 0.07, 0.4, 0.9]
  const skin = net(saloon, [0.004, 0.02, 0.022, 0.012, 0.012], { steps: fine ? 6 : 2, across })
  const house = net(cabinet, [0.014, 0.02], {
    steps: fine ? 8 : 4,
    across: fine ? ACROSS : [0, 0.1, 0.5, 0.92],
  })
  const lamp = (c) => c.t < 2.9 && c.t > 1.1 && c.u > 2.5 && c.u < 3
  const tailLamp = (c) => c.t > 9.45 && c.u > 2.12 && c.u < 2.85
  const shell = parts(skin, (c) => (lamp(c) ? 'head' : tailLamp(c) ? 'tail' : 'paint'))
  const top = parts(house, (c) => {
    const edge = c.u > 0.88 && c.u < 1.1
    if (c.u > 1) return (c.t < 2.05 || c.t > 4.1) && !edge && c.t < 5.6 ? 'glass' : 'paint'
    if (c.t < 0.5 || c.t > 4.9 || edge) return 'paint'
    if (c.u < 0.09) return 'dark'
    return Math.abs(c.t - 2.9) < 0.13 ? 'dark' : 'glass'
  })
  const width = ending(skin)
  const heights = [0.21, 0.3, 0.37, 0.45, 0.6, 0.7, 0.72, 0.8, 0.88, 0.9, 0.955, 0.975],
    ks = [0, 0.3, 0.5, 0.56, 0.75, 0.9, 1]
  const grid = heights.map((y, i) => {
    const w = width(y)
    return ks.map((k, j) => [
      w.x * k,
      y + (i === 11 ? 0.055 * (1 - k ** 3) : i === 10 ? 0.03 * (1 - k ** 3) : 0),
      w.z + 0.05 * (1 - k ** 3) + (i > 1 && i < 6 ? 0.035 * (1 - k ** 6) : 0),
      j,
      i,
    ])
  })
  const back = parts(grid, (c) => (c.t > 6 && c.t < 8 && c.u > 3 ? 'tail' : c.t < 1 ? 'dark' : 'paint'))
  const out = {}
  for (const set of [shell, top, back])
    for (const [name, g] of Object.entries(set)) (out[name] ??= []).push(g)
  for (const name of Object.keys(out)) out[name] = mergeGeometries(out[name])
  return (saloons[fine] = { ...out, skin })
}
