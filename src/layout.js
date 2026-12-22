import { clamp, random } from './util.js'

export const STEP = 142,
  N = 4,
  LIMIT = N * STEP + 20
export const axis = (v) => clamp(Math.round(v / STEP), -N, N) * STEP
export const angle = (v) => Math.atan2(Math.sin(v), Math.cos(v))
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
export const cardinal = (a) => (Math.round(a / (Math.PI / 2)) * Math.PI) / 2
export const districts = [
  { name: 'LİMAN', x: -355, z: 355 },
  { name: 'MARİNA', x: 355, z: 355 },
  { name: 'KULELER', x: 355, z: -355 },
  { name: 'SANAYİ', x: -355, z: -355 },
  { name: 'MERKEZ', x: 0, z: 0 },
]
export function district(p) {
  if (Math.max(Math.abs(p.x), Math.abs(p.z)) < 232) return districts[4]
  return districts[(p.z < 0 ? 2 : 0) + (p.x * p.z > 0 ? 1 : 0)]
}

// All vehicles, the radar, the buildings and police sight lines use the same city layout.
export function makeCity() {
  const rng = random(488),
    blocks = [],
    nodes = [],
    posts = []
  const lot = (x, z, w, d, type) => blocks.push({ x, z, w, d, type })
  for (let i = -N; i <= N; i++)
    for (let j = -N; j <= N; j++) {
      nodes.push({ x: i * STEP, z: j * STEP })
      if (i === N || j === N) continue
      const x = (i + 0.5) * STEP,
        z = (j + 0.5) * STEP
      const style = rng()
      if ((i === -1 && j === -1) || (i === 2 && j === 1) || (i === -3 && j === 2) || (i === 1 && j === -3)) {
        // Open squares that can be crossed diagonally, between two rows of trees.
        for (const s of [-1, 1]) lot(x + 33 * s, z - 33 * s, 26, 26, 'park')
        for (const s of [-1, 1])
          for (const k of [-30, 0, 30])
            posts.push({ x: x + k + s * 9.5, z: z + k - s * 9.5, r: 0.36, kind: 'tree', plaza: true })
      } else if (style < 0.32) {
        for (const s of [-1, 1]) lot(x + s * 30, z, 44, 104, 'towers')
      } else if (style < 0.66) {
        for (const s of [-1, 1]) lot(x, z + s * 30, 104, 44, 'towers')
      } else lot(x, z, 104, 104, 'towers')
    }
  // Pavement trees and lamp posts. The view draws exactly these, so what you
  // see is what stops the car.
  for (const o of blocks) {
    const zone = district(o).name
    const kind = zone === 'MARİNA' || zone === 'LİMAN' ? 'tree' : 'lamp'
    const out = kind === 'tree' ? 1.38 : 1.25
    for (const side of [-1, 1])
      for (const horiz of [true, false]) {
        const l = horiz ? o.w : o.d
        if (l <= 31) continue
        for (const j of [-1, 1]) {
          if (l < 52 && j < 0) continue
          const a = l * 0.36 * j
          const u = side * ((horiz ? o.d : o.w) / 2 + out)
          posts.push({
            x: o.x + (horiz ? a : u),
            z: o.z + (horiz ? u : a),
            r: kind === 'tree' ? 0.3 : 0.2,
            kind,
            side,
            horiz,
          })
        }
      }
  }
  return { blocks, nodes, posts }
}
export const city = makeCity()

// Clip a segment against the rectangles. A gap through an alley works for both
// vision and navigation. Cars need more clearance than an unobstructed view.
export function clear(a, b, pad = 0) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  for (const o of city.blocks) {
    const w = o.w / 2 + pad,
      h = o.d / 2 + pad
    if (
      Math.abs(o.x - (a.x + b.x) / 2) > w + Math.abs(dx) / 2 ||
      Math.abs(o.z - (a.z + b.z) / 2) > h + Math.abs(dz) / 2
    )
      continue
    const x = (o.x - a.x) / (dx || 1e-8),
      z = (o.z - a.z) / (dz || 1e-8)
    const u = w / Math.abs(dx || 1e-8),
      v = h / Math.abs(dz || 1e-8)
    if (Math.max(0, x - u, z - v) < Math.min(1, x + u, z + v)) return false
  }
  return true
}
export function route(c, target) {
  if (clear(c, target, 1.66)) return target
  // There are continuous boulevards between every pair of adjacent junctions.
  // Use the best reachable junction, then reconsider when the next street opens.
  let value = Infinity,
    best = null
  for (const n of city.nodes) {
    const d = distance(c, n)
    if (d > STEP * 1.65 || d < 11) continue
    const next = Math.abs(n.x - target.x) + Math.abs(n.z - target.z)
    const cost = d + next + Math.abs(angle(bearing(c, n) - c.a)) * 10
    if (cost < value && clear(c, n, 1.69)) {
      value = cost
      best = n
    }
  }
  if (best) return best
  // Deep inside a cut-through, head to its nearest open end.
  const points = [
    { x: axis(c.x), z: c.z },
    { x: c.x, z: axis(c.z) },
  ]
  return (
    points
      .filter((n) => distance(c, n) > 5 && clear(c, n, 1.7))
      .sort((a, b) => distance(a, target) - distance(b, target))[0] || target
  )
}
