import * as T from 'three'
import { V, basic, lit, texture, geom } from './util.js'
import { Land, sea, smooth } from './land.js'
import { palm, plant } from './flora.js'
import { concrete, solidStone } from './matter.js'
import { flats, masonry, plaster, timber } from './walls.js'
import { lamps, quat, tiles } from './scenery.js'

const none = [0, 0, 0]
const lift = (p, y) => p.clone().add(V(0, y, 0))
const between = (d, a, b) => d >= a && d <= b
const pole = new T.CylinderGeometry(1, 1, 1, 12),
  taper = new T.CylinderGeometry(0.72, 1, 1, 16),
  cone = new T.ConeGeometry(1, 1, 16),
  dome = new T.SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2),
  ball = new T.SphereGeometry(1, 16, 10),
  hip = new T.ConeGeometry(0.76, 1, 4).rotateY(Math.PI / 4),
  plane = new T.PlaneGeometry(1, 1)

// Pointed bow, flat stern. One unit long, wide and high, bow towards -z.
const hull = (() => {
  const rows = [
    [-0.5, 0.02, 0.02],
    [-0.28, 0.32, 0.18],
    [0.05, 0.48, 0.34],
    [0.5, 0.42, 0.34],
  ]
  const pts = [],
    idx = []
  for (const [z, top, keel] of rows) pts.push(-top, 1, z, top, 1, z, keel, 0, z * 0.94, -keel, 0, z * 0.94)
  for (let i = 0; i < 3; i++)
    for (let k = 0; k < 4; k++) {
      const a = i * 4 + k,
        b = i * 4 + ((k + 1) % 4)
      idx.push(a, a + 4, b, b, a + 4, b + 4)
    }
  idx.push(12, 15, 13, 13, 15, 14)
  // Every plank edge stays crisp.
  const g = geom(pts, null, idx).toNonIndexed()
  g.computeVertexNormals()
  return g
})()

const paint = (w, h, draw, props) =>
  lit(0xffffff, { map: texture(w, h, draw), side: T.DoubleSide, roughness: 0.8, ...props })
let fleet
const shipyard = () =>
  (fleet ??= {
    white: lit(0xe9ebec, { roughness: 0.22 }),
    navy: lit(0x14243c, { roughness: 0.2 }),
    glass: lit(0x0c1116, { metalness: 0.3, roughness: 0.06 }),
    teak: lit(0x8c6238, { roughness: 0.75 }),
    steel: lit(0xa9adb3, { metalness: 0.9, roughness: 0.3 }),
    sail: lit(0xece7da, { roughness: 0.95, side: T.DoubleSide }),
  })
const jib = geom([0, 0, 0, 0, 1, 0, 0, 0, 1], null, [0, 1, 2])
// Small boats carry a mast and sails, long ones decks and dark windows.
export function yacht(batch, x, z, size, turn, y = -4.2) {
  const { white, navy, glass, teak, steel, sail } = shipyard()
  const p = V(x, y, z),
    q = quat(turn)
  const at = (dx, h, dz) => V(dx, h, dz).applyQuaternion(q).add(p)
  batch.add(hull, size % 1 > 0.7 ? navy : white, p, q, V(size * 0.27, size * 0.13, size))
  batch.box(teak, at(0, size * 0.128, size * 0.13), q, size * 0.2, 0.06, size * 0.66)
  if (size < 15) {
    batch.box(white, at(0, size * 0.155, size * 0.12), q, size * 0.13, size * 0.055, size * 0.3)
    batch.add(pole, steel, at(0, size * 0.72, 0), none, V(0.05, size * 1.18, 0.05))
    if (size % 1 > 0.35) {
      batch.add(jib, sail, at(0, size * 0.24, size * 0.03), q, V(1, size * 1.02, size * 0.42))
      batch.add(jib, sail, at(0, size * 0.18, -size * 0.03), q, V(1, size * 0.9, -size * 0.4))
    }
    return
  }
  batch.box(white, at(0, size * 0.172, size * 0.1), q, size * 0.18, size * 0.08, size * 0.46)
  batch.box(glass, at(0, size * 0.18, size * 0.09), q, size * 0.184, size * 0.034, size * 0.47)
  batch.box(white, at(0, size * 0.24, size * 0.13), q, size * 0.14, size * 0.06, size * 0.28)
  batch.box(glass, at(0, size * 0.245, size * 0.12), q, size * 0.144, size * 0.026, size * 0.29)
  batch.add(pole, steel, at(0, size * 0.33, size * 0.16), none, V(0.07, size * 0.18, 0.07))
}

// Harbour principality: yachts, pale apartment terraces, a casino square, a
// seaside tunnel and red and white everything.
export function monaco(scene, tr, batch, rng, free) {
  const swell = sea(scene, { deep: 0x0b3c50, shallow: 0x1d7f8c })
  const pick = (a) => a[Math.floor(rng() * a.length)]
  const tunnel = [1236, 1462]
  const town = (d, s) => (s < 0 ? !between(d, 1130, 1660) : between(d, 430, 1090))
  const land = new Land(scene, tr, {
    kind: 'town',
    flat: 19,
    reach: 26,
    cell: 6,
    margin: 420,
    wild(x, z, near, n) {
      if (!town(near.d, near.side)) return -10
      const far = smooth(90, 420, near.dist)
      return near.y + near.dist * 0.17 + (n.hills(x, z, 90) - 0.5) * 9 + far * (n.crags(x, z, 330) * 230 - 30)
    },
  })
  const fronts = [flats(0), flats(2), flats(1), plaster(0), plaster(2), plaster(4)],
    stone = masonry(0),
    quay = solidStone(0xb6ada0, concrete(), 4),
    { white, glass, steel } = shipyard(),
    copper = lit(0x4d8575, { roughness: 0.55, metalness: 0.3 }),
    gold = lit(0xd8a83c, { metalness: 1, roughness: 0.28 }),
    lamp = basic(0xffe3b8)
  lamp.color.multiplyScalar(5)
  const flag = paint(32, 32, (c) => {
    c.fillStyle = '#b3152a'
    c.fillRect(0, 0, 32, 16)
    c.fillStyle = '#e8e8e6'
    c.fillRect(0, 16, 32, 16)
  })
  const block = (p, q, w, h, d) => {
    batch.box(pick(fronts), lift(p, h / 2 - 3), q, w, h + 6, d)
    batch.box(quay, lift(p, h), q, w + 0.7, 0.45, d + 0.7)
    if (h < 16) batch.add(hip, tiles(), lift(p, h + 1.4), q, V(w, 2.5, d))
    else batch.box(rng() < 0.5 ? quay : glass, lift(p, h + 1.4), q, w * 0.6, 2.6, d * 0.6)
  }
  for (let d = 0; d < tr.length; d += 21) {
    const { q } = tr.at(d)
    for (const s of [-1, 1]) {
      if (!town(d, s)) {
        // Quayside with palms, bollards and banners.
        if (between(d, tunnel[0] - 12, tunnel[1] + 12)) continue
        batch.box(quay, tr.point(d, s * 13.7, -5.55), q, 6, 10.4, 22)
        if (d % 42 === 0) palm(batch, rng, tr.point(d, s * 13.4, -0.4), 6.5 + rng() * 2.5)
        else {
          batch.add(pole, steel, tr.point(d, s * 12.6, 3.6), none, V(0.06, 8, 0.06))
          batch.add(
            plane,
            flag,
            tr.point(d + 1.25, s * 12.6, 6.6),
            q.clone().multiply(quat(Math.PI / 2)),
            V(2.4, 1.6, 1),
          )
        }
        continue
      }
      // The town climbs the slope in rows, each taller than the one in front.
      for (let row = 0; row < 6; row++) {
        const p = tr.point(d + rng() * 4, s * (20 + row * 19 + rng() * 3), 0),
          w = 12 + rng() * 5
        if (!free(p.x, p.z, 18.5)) continue
        p.y = land.at(p.x, p.z)
        if (p.y < -2) continue
        if (rng() < 0.12) {
          for (let k = 0; k < 5; k++)
            plant(
              batch,
              pick(['cypress', 'pine', 'olive', 'bush']),
              V(p.x + rng() * 12 - 6, p.y - 0.4, p.z + rng() * 12 - 6),
              1.1 + rng() * 0.6,
              rng() * 7,
            )
          continue
        }
        block(p, q, w, 10 + Math.floor(rng() * (3 + row * 2.2)) * 3.1 + row * 2, 16 + rng() * 4)
      }
      const f = tr.point(d + 10, s * 12.6, 0)
      if (rng() < 0.4 && free(f.x, f.z, 12.4))
        palm(batch, rng, V(f.x, land.at(f.x, f.z) - 0.2, f.z), 6 + rng() * 2)
    }
  }
  for (let i = 0; i < 1500; i++) {
    const x = land.x0 + rng() * land.nx * land.cell,
      z = land.z0 + rng() * land.nz * land.cell,
      y = land.at(x, z)
    if (y < 3 || !free(x, z, 60)) continue
    const p = V(x, y - 0.3, z)
    if (i % 3 === 0 && land.slope(x, z) < 0.5 && free(x, z, 110))
      block(p, quat(rng() * 6), 11 + rng() * 5, 9 + Math.floor(rng() * 5) * 3.1, 11 + rng() * 5)
    else plant(batch, ['oakFar', 'cypress', 'shrub', 'pine'][i % 4], p, 1.2 + rng(), rng() * 7)
  }
  // Tunnel under the hotel, open to the sea between its columns.
  for (let d = tunnel[0]; d < tunnel[1]; d += 9) {
    const { q } = tr.at(d)
    batch.box(quay, tr.point(d, 0, 9.4), q, 25, 1, 9.6)
    batch.box(quay, tr.point(d, 11.9, 4.2), q, 1.2, 9.6, 9.6)
    batch.box(quay, tr.point(d, -11.6, 4.4), q, 0.9, 9.4, 1.6)
    for (const x of [-5, 5]) batch.box(lamp, tr.point(d, x, 8.84), q, 0.28, 0.08, 6.4)
    if (Math.round((d - tunnel[0]) / 9) % 3 === 1)
      block(tr.point(d, 0, 12.9), q, 21, 13 + Math.floor(rng() * 6) * 3.1, 24)
  }
  // Casino on the hill, inside the fast right-hander.
  const c = tr.at(742),
    front = tr.point(742, -34, -0.5)
  if (free(front.x, front.z, 24)) {
    front.y = Math.max(front.y, land.at(front.x, front.z) - 1)
    batch.box(fronts[4], lift(front, 7), c.q, 24, 18, 40)
    batch.box(gold, lift(front, 16.2), c.q, 25, 0.5, 41)
    for (const k of [-1, 0, 1]) {
      const p = tr.point(742 + k * 15, -24.5, -0.5)
      batch.box(fronts[4], lift(p, k ? 10 : 8.5), c.q, 7, k ? 24 : 21, 8)
      batch.add(dome, copper, lift(p, k ? 22 : 19), none, V(4.6, k ? 5.4 : 4.4, 4.6))
      batch.add(cone, gold, lift(p, k ? 29 : 25), none, V(0.24, 4, 0.24))
    }
  }
  // Yachts, moored bow out in the harbour and at anchor in the bay.
  for (let i = 0; i < 9; i++)
    for (let k = 0; k < 6; k++) {
      const x = 62 + k * 62 + rng() * 14,
        z = -210 + i * 48 + rng() * 10,
        size = 10 + rng() * 26
      if (free(x, z, 26 + size * 0.5) && land.at(x, z) < -5)
        yacht(batch, x, z, size, (k % 2 ? 0.12 : -0.1) + (i % 3 ? 0 : Math.PI))
    }
  for (let i = 0; i < 26; i++) {
    const x = 690 + rng() * 430,
      z = -260 + rng() * 720
    if (free(x, z, 60) && land.at(x, z) < -5) yacht(batch, x, z, 12 + rng() * 44, rng() * 6)
  }
  lamps(tr, batch, false, 66)
  return swell
}

// Two shores joined by a suspension bridge, with domes and minarets on the
// hills, ferries on the strait, waterside houses and Judas trees in bloom.
export function istanbul(scene, tr, batch, rng, free) {
  const swell = sea(scene, { deep: 0x0d3341, shallow: 0x1e6a72 })
  const pick = (a) => a[Math.floor(rng() * a.length)]
  const [bridge, galata] = tr.bridges
  const onBridge = (d) => between(d, ...bridge) || between(d, ...galata)
  // Hills that carry the great mosques: x, z, height, radius.
  const mounts = [
    [-140, -150, 30, 95],
    [-112, 292, 24, 90],
    [-40, -520, 36, 110],
    [880, -250, 34, 105],
    [96, 402, 22, 70],
  ]
  const land = new Land(scene, tr, {
    kind: 'town',
    flat: 19,
    reach: 30,
    cell: 6,
    margin: 420,
    wild(x, z, near, n) {
      let hill = 0,
        top = 0
      for (const [mx, mz, h, r] of mounts) {
        const k = smooth(r, r * 0.3, Math.hypot(x - mx, z - mz))
        if (k > hill) {
          hill = k
          top = h
        }
      }
      // Water under both bridges and on the outer side of the road.
      let shore = near.side < 0 ? 1 : 0
      for (const [a, b] of tr.bridges) {
        if (Math.abs(near.d - a) < 13) shore *= smooth(34, 4, near.ahead)
        if (Math.abs(near.d - b) < 13) shore *= smooth(34, 4, -near.ahead)
      }
      const far = smooth(110, 420, near.dist),
        y = near.y + near.dist * 0.13 + (n.hills(x, z, 100) - 0.5) * 12 + far * n.hills(x, z, 280) * 90
      const base = -11 + (y + 11) * shore
      return base + (Math.max(top, base) - base) * hill
    },
  })
  const houses = [0, 1, 2, 3, 4, 5].map((i) => timber(i)),
    modern = [flats(0), flats(1), plaster(1), plaster(4)],
    earth = masonry(0),
    quay = solidStone(0xa9a299, concrete(), 4),
    marble = solidStone(0xd6ccba, concrete(), 5),
    lead = lit(0x5f6e79, { metalness: 0.55, roughness: 0.42 }),
    gold = lit(0xd8a83c, { metalness: 1, roughness: 0.28 }),
    glow = basic(0xffcf86),
    steel = lit(0x8e979f, { metalness: 0.5, roughness: 0.45 }),
    cable = lit(0xb9bfc6, { metalness: 0.6, roughness: 0.4 }),
    black = lit(0x17191d, { roughness: 0.4 }),
    cream = lit(0xe4dcc8, { roughness: 0.6 }),
    yellow = lit(0xd9980f, { roughness: 0.5 })
  glow.color.multiplyScalar(1.6)
  const flag = paint(192, 128, (c) => {
    c.fillStyle = '#e30a17'
    c.fillRect(0, 0, 192, 128)
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.arc(68, 64, 32, 0, 7)
    c.fill()
    c.fillStyle = '#e30a17'
    c.beginPath()
    c.arc(76, 64, 25.6, 0, 7)
    c.fill()
    c.fillStyle = '#ffffff'
    c.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = Math.PI + (i * Math.PI) / 5,
        r = i % 2 ? 6.2 : 16
      c.lineTo(112 + Math.cos(a) * r, 64 + Math.sin(a) * r)
    }
    c.fill()
  })
  const banner = (p, q, size) => batch.add(plane, flag, p, q, V(size * 1.5, size, 1))

  function minaret(p, h) {
    batch.box(marble, lift(p, h * 0.07), none, h * 0.07, h * 0.14, h * 0.07)
    batch.add(taper, marble, lift(p, h * 0.46), none, V(h * 0.026, h * 0.78, h * 0.026))
    for (const k of [0.5, 0.68, 0.84]) {
      batch.add(pole, marble, lift(p, h * k), none, V(h * 0.04, h * 0.018, h * 0.04))
      batch.add(pole, glow, lift(p, h * k + h * 0.012), none, V(h * 0.034, h * 0.006, h * 0.034))
    }
    batch.add(cone, lead, lift(p, h * 0.93), none, V(h * 0.026, h * 0.17, h * 0.026))
    batch.add(cone, gold, lift(p, h * 1.03), none, V(h * 0.005, h * 0.05, h * 0.005))
  }
  // Main dome on a drum, half domes stepping down to a courtyard, slim towers.
  function mosque(x, y, z, k, turn = 0, towers = 4) {
    const q = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), turn)
    const at = (dx, h, dz) =>
      V(dx * k, h * k, dz * k)
        .applyQuaternion(q)
        .add(V(x, y, z))
    batch.box(marble, at(0, 5, 0), q, 34 * k, 10 * k, 34 * k)
    batch.box(marble, at(0, 11, 0), q, 25 * k, 5 * k, 25 * k)
    batch.box(marble, at(0, 3, 27), q, 32 * k, 6 * k, 22 * k)
    batch.add(pole, marble, at(0, 15, 0), none, V(9.6 * k, 4 * k, 9.6 * k))
    batch.add(pole, glow, at(0, 15.2, 0), none, V(9.75 * k, 1.1 * k, 9.75 * k))
    batch.add(dome, lead, at(0, 17, 0), none, V(9.9 * k, 8 * k, 9.9 * k))
    batch.add(cone, gold, at(0, 26.5, 0), none, V(0.32 * k, 4 * k, 0.32 * k))
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      batch.add(dome, lead, at(dx * 10, 11.6, dz * 10), none, V(7.4 * k, 5 * k, 7.4 * k))
    for (const dx of [-1, 1])
      for (const dz of [-1, 1]) {
        batch.add(dome, lead, at(dx * 13, 10, dz * 13), none, V(3.7 * k, 3 * k, 3.7 * k))
        if (towers > 2 || dz > 0) minaret(at(dx * 19, 0, dz * 19), 52 * k)
        if (towers > 4 && dz > 0) minaret(at(dx * 18, 0, 38), 42 * k)
      }
    for (let i = -2; i <= 2; i++) batch.add(dome, lead, at(i * 6, 6, 37), none, V(2.7 * k, 1.9 * k, 2.7 * k))
  }
  function home(p, q, w, h, d) {
    const wall = pick(houses)
    batch.box(wall, lift(p, h / 2 - 3), q, w, h + 6, d)
    // Upper floors lean out over the street.
    batch.box(wall, lift(p, h * 0.72), q, w + 1.3, h * 0.46, d * 0.6)
    batch.add(hip, tiles(), lift(p, h + 1.1), q, V(w + 1.6, 2.3, d + 0.8))
  }
  for (let d = 0; d < tr.length; d += 19) {
    const { q } = tr.at(d)
    if (onBridge(d)) continue
    for (const s of [-1, 1]) {
      if (s > 0) {
        // Bosphorus side: quay and wooden waterside houses.
        batch.box(quay, tr.point(d, 13.5, -5.75), q, 5.6, 10.6, 20)
        const p = tr.point(d, 21.8, -4),
          k = Math.round(d / 19) % 5
        if ((k === 2 || k === 3) && free(p.x, p.z, 18)) {
          batch.box(quay, lift(p, 1.2), q, 12, 5, 16)
          home(lift(p, 3.6), q, 9, 9.3 + rng() * 3, 12)
        } else if (k === 0) plant(batch, 'judas', tr.point(d, 13.2, -0.5), 1.15 + rng() * 0.3, rng() * 7)
        continue
      }
      for (let row = 0; row < 7; row++) {
        // Leave the view open towards the great mosque at the bridgehead.
        if (row > 0 && between(d, 2230, 2480)) break
        const p = tr.point(d + rng() * 4, -(19 + row * 16.5 + rng() * 2), 0)
        if (!free(p.x, p.z, 17.5)) continue
        p.y = land.at(p.x, p.z)
        if (p.y < -2) continue
        const r = rng()
        if (r < 0.17)
          for (let k = 0; k < 3; k++)
            plant(
              batch,
              pick(['pine', 'judas', 'cypress', 'oak']),
              V(p.x + rng() * 9 - 4.5, p.y - 0.3, p.z + rng() * 9 - 4.5),
              1 + rng() * 0.4,
              rng() * 7,
            )
        else if (row > 2 && r < 0.55) {
          const h = 12 + Math.floor(rng() * 5) * 3.1
          batch.box(pick(modern), lift(p, h / 2 - 3), q, 12, h + 6, 15)
          batch.add(hip, tiles(), lift(p, h + 1), q, V(12.6, 2, 15.6))
        } else home(p, q, 10 + rng() * 2, 9.3 + Math.floor(rng() * 3) * 3.1, 13 + rng() * 4)
      }
      const f = tr.point(d + 8, -12.7, 0)
      if (rng() < 0.4 && free(f.x, f.z, 12.4))
        plant(batch, 'judas', V(f.x, land.at(f.x, f.z) - 0.2, f.z), 1 + rng() * 0.3, rng() * 7)
    }
  }
  for (let i = 0; i < 2600; i++) {
    const x = land.x0 + rng() * land.nx * land.cell,
      z = land.z0 + rng() * land.nz * land.cell,
      y = land.at(x, z)
    if (y < 2 || !free(x, z, 105)) continue
    if (mounts.some(([a, b]) => Math.hypot(x - a, z - b) < 62)) continue
    const p = V(x, y - 0.3, z)
    if (i % 2) plant(batch, ['oakFar', 'pine', 'cypress', 'judas'][(i % 8) >> 1], p, 1.2 + rng(), rng() * 7)
    else if (land.slope(x, z) < 0.45) {
      const h = 9 + Math.floor(rng() * 6) * 3.1,
        q = quat(rng() * 6)
      batch.box(pick(i % 3 ? modern : houses), lift(p, h / 2 - 3), q, 11, h + 6, 13)
      batch.add(hip, tiles(), lift(p, h + 1), q, V(11.8, 2.2, 13.8))
    }
  }
  // Suspension bridge. Cables sag between the towers and hangers meet the deck.
  const mid = (bridge[0] + bridge[1]) / 2,
    legs = [bridge[0] + 62, bridge[1] - 62],
    half = (legs[1] - legs[0]) / 2
  const height = (d) =>
    d < legs[0]
      ? 44 * ((d - bridge[0]) / 62) ** 1.4
      : d > legs[1]
        ? 44 * ((bridge[1] - d) / 62) ** 1.4
        : 5 + 39 * ((d - mid) / half) ** 2
  for (const d of legs) {
    const { q } = tr.at(d)
    for (const s of [-1, 1]) {
      batch.box(steel, tr.point(d, s * 12.7, 4), q, 2.6, 84, 3.4)
      batch.box(glow, tr.point(d, s * 11.35, 24), q, 0.1, 34, 0.5)
    }
    for (const h of [15, 45]) batch.box(steel, tr.point(d, 0, h), q, 26, 3, 2.6)
    banner(tr.point(d, 0, 32), q, 15)
    batch.box(quay, tr.point(d, 0, -34), q, 36, 12, 12)
  }
  for (let d = bridge[0]; d < bridge[1]; d += 8)
    for (const s of [-1, 1]) {
      const a = tr.point(d, s * 12.4, height(d)),
        b = tr.point(d + 8, s * 12.4, height(Math.min(bridge[1], d + 8)))
      const line = b.clone().sub(a)
      const q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), line.clone().normalize())
      batch.add(pole, cable, a.clone().lerp(b, 0.5), q, V(0.24, line.length() + 0.1, 0.24))
      batch.add(
        pole,
        cable,
        tr.point(d, s * 12.4, height(d) / 2),
        tr.at(d).q,
        V(0.06, Math.max(0.2, height(d)), 0.06),
      )
    }
  for (let d = bridge[0]; d < bridge[1]; d += 12)
    batch.box(steel, tr.point(d, 0, -1.9), tr.at(d).q, 25, 2.2, 12.6)
  // The low bridge across the Golden Horn, with people fishing from the rail.
  const coats = [0xd9483b, 0x3c6ea8, 0xe5b545, 0x4c8a5e].map((c) => lit(c))
  for (let d = galata[0]; d < galata[1]; d += 12) {
    const { q } = tr.at(d)
    batch.box(quay, tr.point(d, 0, -1.5), q, 29, 1.7, 12.6)
    for (const s of [-1, 1]) {
      batch.box(quay, tr.point(d, s * 9, -7), q, 2, 11, 2)
      batch.add(pole, pick(coats), tr.point(d + rng() * 6, s * 12.4, 0.2), none, V(0.27, 1.5, 0.27))
      batch.add(ball, cream, tr.point(d + 3, s * 12.4, 1.15), none, V(0.01, 0.01, 0.01))
      batch.add(pole, black, tr.point(d + rng() * 6, s * 14.2, 0.9), [0, 0, -s * 1], V(0.025, 4.2, 0.025))
    }
  }
  // Skyline: the great mosques crown the old town, one more on the far shore.
  const crown = (x, z, r) => {
    const y = land.at(x, z)
    batch.box(marble, V(x, y - 3, z), none, r * 0.72, 8, r * 0.9)
    return y + 1
  }
  mosque(-140, crown(-140, -150, 92), -150, 1.25, 1.3, 6)
  mosque(-112, crown(-112, 292, 84), 292, 1.35, 1.5, 6)
  mosque(-40, crown(-40, -520, 90), -520, 1.1, 2.4, 4)
  mosque(880, crown(880, -250, 92), -250, 1.1, -1.4, 4)
  // Small mosque by the water, next to the foot of the bridge.
  {
    const p = tr.point(1560, 36, -4)
    if (free(p.x, p.z, 24)) {
      batch.box(quay, lift(p, 1), none, 34, 6, 34)
      mosque(p.x, 0, p.z, 0.52, 0.4, 2)
    }
  }
  // Galata tower.
  {
    const p = V(96, land.at(96, 402) - 18, 402)
    batch.add(taper, marble, lift(p, 38), none, V(9.6, 44, 9.6))
    batch.add(pole, glow, lift(p, 55), none, V(7.7, 1.2, 7.7))
    batch.add(pole, marble, lift(p, 59), none, V(8.4, 2, 8.4))
    batch.add(pole, marble, lift(p, 63), none, V(6.6, 7, 6.6))
    batch.add(cone, lead, lift(p, 74), none, V(7.6, 16, 7.6))
    batch.add(cone, gold, lift(p, 84), none, V(0.4, 5, 0.4))
  }
  // Maiden's tower on its islet.
  {
    const p = V(560, -4, 60)
    batch.add(pole, quay, lift(p, 0.6), none, V(17, 2.4, 17))
    batch.box(cream, lift(p, 5), none, 17, 7, 13)
    batch.add(hip, tiles(), lift(p, 9.8), none, V(19, 3, 15))
    batch.box(cream, lift(p, 11), none, 7, 19, 7)
    batch.box(glow, lift(p, 18), none, 7.1, 1.8, 4)
    batch.add(dome, lead, lift(p, 20.5), none, V(4, 3.4, 4))
    batch.add(cone, lead, lift(p, 25), none, V(0.9, 5, 0.9))
    batch.add(pole, steel, lift(p, 29), none, V(0.08, 7, 0.08))
    banner(lift(p, 30.6).add(V(2.2, 0, 0)), none, 2.6)
  }
  // City ferries with their yellow funnels.
  const ferry = (x, z, turn) => {
    const p = V(x, -4.3, z),
      q = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), turn)
    const at = (dx, y, dz) => V(dx, y, dz).applyQuaternion(q).add(p)
    batch.add(hull, black, p, q, V(15, 3.4, 52))
    batch.box(cream, at(0, 4.6, 3), q, 11.4, 2.8, 39)
    batch.box(glow, at(0, 4.9, 3), q, 11.5, 0.9, 36)
    batch.box(cream, at(0, 7.6, 3), q, 9.6, 2.5, 30)
    batch.box(black, at(0, 7.8, 3), q, 9.7, 0.9, 28)
    batch.box(cream, at(0, 10, -8), q, 6, 2.1, 5)
    batch.add(pole, yellow, at(0, 11.4, 5), none, V(1.7, 5.4, 1.7))
    batch.add(pole, black, at(0, 14.2, 5), none, V(1.75, 0.8, 1.75))
    banner(at(0, 8.8, 27), q, 2.6)
  }
  for (const [x, z, a] of [
    [190, -240, 0.5],
    [345, -120, -0.7],
    [300, 90, 1.9],
    [470, -300, 2.7],
    [180, 120, -1.2],
    [430, 560, 1.4],
  ])
    if (free(x, z, 44)) ferry(x, z, a)
  lamps(tr, batch, false, 57)
  return swell
}
