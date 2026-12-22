import * as T from 'three'
import { V, basic, lit, mesh, texture, geom } from './util.js'
import { leaves } from './scenery.js'

const none = [0, 0, 0]
const lift = (p, y) => p.clone().add(V(0, y, 0))
const between = (d, a, b) => d >= a && d <= b
const pole = new T.CylinderGeometry(1, 1, 1, 10),
  taper = new T.CylinderGeometry(0.72, 1, 1, 12),
  cone = new T.ConeGeometry(1, 1, 12),
  ball = new T.SphereGeometry(1, 18, 12),
  dome = new T.SphereGeometry(1, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2),
  puff = new T.IcosahedronGeometry(1, 1),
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
  return geom(pts, null, idx)
})()

function sea(scene, base, shine, y = -4) {
  const map = texture(512, 512, (c) => {
    c.fillStyle = base
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 5200; i++) {
      c.fillStyle = shine[i % shine.length]
      c.fillRect(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 24, 1 + Math.random())
    }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(64, 64)
  mesh(scene, new T.PlaneGeometry(3400, 3400), basic(0xffffff, { map }), 300, y, 0).rotation.x = -Math.PI / 2
}
const paint = (w, h, draw) => basic(0xffffff, { map: texture(w, h, draw), side: T.DoubleSide })

// Helpers shared by both cities. free() keeps everything off the course.
function site(tr) {
  const pts = tr.samples.filter((_, i) => i % 5 === 0)
  const free = (x, z, r) => !pts.some(({ p }) => (x - p.x) ** 2 + (z - p.z) ** 2 < r * r)
  // Ground beside the road, as wide as the neighbouring stretch allows.
  const land = (batch, m, d, s, widths, y = -0.55) => {
    for (const w of widths) {
      const c = tr.point(d, s * (10.9 + w / 2), 0)
      const clear = !tr.samples.some(
        ({ p }, i) =>
          i % 6 === 0 &&
          Math.abs(tr.gap(i, d)) > w + 24 &&
          (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < (w / 2 + 15) ** 2,
      )
      if (!clear) continue
      batch.box(m, lift(c, y - 9), tr.at(d).q, w, 18, 23)
      return w
    }
    return 0
  }
  return { free, land }
}

// Harbour principality: yachts, pale apartment terraces, a casino square, a
// seaside tunnel and red and white everything.
export function monaco(scene, tr, batch, rng) {
  sea(scene, '#1b74ad', ['#7fd6ea66', '#0d4d8455', '#ffffff30'])
  const { free, land } = site(tr)
  const pick = (a) => a[Math.floor(rng() * a.length)]
  const facades = ['#f3dfbd', '#efc3a0', '#f7ead5', '#e9b99b', '#f1d9cf'].map((color) =>
    paint(256, 256, (c) => {
      c.fillStyle = color
      c.fillRect(0, 0, 256, 256)
      for (let y = 6; y < 256; y += 42) {
        for (let x = 10; x < 250; x += 40) {
          c.fillStyle = '#39506a'
          c.fillRect(x, y + 4, 22, 27)
          c.fillStyle = rng() > 0.5 ? '#7ea39a' : '#c7d6d8'
          c.fillRect(x - 5, y + 4, 5, 27)
          c.fillRect(x + 22, y + 4, 5, 27)
          if (rng() > 0.72) {
            c.fillStyle = pick(['#d8453c', '#f0f0ea', '#e2a23c'])
            c.fillRect(x - 5, y, 32, 8)
          }
        }
        c.fillStyle = '#ffffffb0'
        c.fillRect(0, y + 25, 256, 3)
        c.fillStyle = '#5b4a4030'
        c.fillRect(0, y + 33, 256, 4)
      }
    }),
  )
  const stone = lit(0xb9a68c),
    quay = lit(0xa79a8c),
    white = lit(0xffffff, { roughness: 0.35 }),
    glass = lit(0x1b2c44, { metalness: 0.5, roughness: 0.2 }),
    tiles = lit(0xbf6241),
    teak = lit(0x9b6b3f),
    copper = lit(0x5f9d8c, { roughness: 0.5 }),
    gold = basic(0xffd66b),
    trunk = lit(0x5a4636),
    steel = lit(0x8d93a1),
    lamp = basic(0xfff0c2),
    cliff = lit(0x8d9579, { flatShading: true })
  const flag = paint(32, 32, (c) => {
    c.fillStyle = '#d4182c'
    c.fillRect(0, 0, 32, 16)
    c.fillStyle = '#ffffff'
    c.fillRect(0, 16, 32, 16)
  })
  const boards = ['MONTE CARLO', 'APEX RUSH', 'PORT HERCULE', 'GRAND PRIX'].map((text, i) =>
    paint(512, 64, (c) => {
      c.fillStyle = i % 2 ? '#ffffff' : '#d4182c'
      c.fillRect(0, 0, 512, 64)
      c.fillStyle = i % 2 ? '#d4182c' : '#ffffff'
      c.font = 'italic 900 48px Arial'
      c.textAlign = 'center'
      c.fillText(text, 256, 49)
    }),
  )
  const [leaf, foliage] = leaves(rng)
  foliage.color.setHex(0x3c7a48)
  const palm = (p) => {
    const h = 7 + rng() * 3
    batch.add(taper, trunk, lift(p, h / 2), none, V(0.3, h, 0.3))
    for (let i = 0; i < 12; i++)
      batch.add(leaf, foliage, lift(p, h), [rng() * 0.45, i * 2.4, rng() * 0.8 - 0.3], V(3.4, 3.4, 3.4))
  }
  const block = (p, q, w, h, d) => {
    batch.box(pick(facades), lift(p, h / 2), q, w, h, d)
    batch.box(white, lift(p, h), q, w + 0.8, 0.5, d + 0.8)
    if (h < 20) batch.add(hip, tiles, lift(p, h + 1.5), q, V(w, 2.6, d))
    else batch.box(glass, lift(p, h + 1.4), q, w * 0.6, 2.4, d * 0.6)
  }
  const tunnel = [1236, 1462]
  const town = (d, s) => (s < 0 ? !between(d, 1130, 1660) : between(d, 430, 1090))
  for (let d = 0; d < tr.length; d += 22) {
    const { q } = tr.at(d)
    for (const s of [-1, 1]) {
      const inside = between(d, tunnel[0] - 12, tunnel[1] + 12)
      if (!town(d, s)) {
        // Quayside with palms, bollards and banners.
        if (inside) continue
        batch.box(quay, tr.point(d, s * 13.6, -5.6), q, 5.8, 10.4, 23)
        if (d % 44 === 0) palm(tr.point(d, s * 13.4, -0.4))
        else {
          batch.add(pole, steel, tr.point(d, s * 12.6, 3.6), none, V(0.07, 8, 0.07))
          batch.add(
            plane,
            flag,
            tr.point(d + 1.25, s * 12.6, 6.6),
            q.clone().multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2)),
            V(2.4, 1.6, 1),
          )
        }
        continue
      }
      const w = land(batch, stone, d, s, [64, 42, 24, 13])
      if (!w) continue
      if (rng() < 0.3) palm(tr.point(d, s * 12.2, -0.5))
      // The town climbs the slope in rows, each taller than the one in front.
      for (let row = 0; row * 19 + 16 < w; row++) {
        const size = 12 + rng() * 4
        const p = tr.point(d + rng() * 4, s * (20.5 + row * 19), -0.6)
        if (!free(p.x, p.z, 17.5)) continue
        const step = row * 5
        if (step) batch.box(stone, lift(p, step / 2), q, 18, step, 21)
        block(lift(p, step), q, size, (row ? 22 : 12) + rng() * (14 + row * 13), 17 + rng() * 3)
      }
    }
    if (d % 66 === 0 && !between(d, tunnel[0], tunnel[1]))
      for (const s of [-1, 1])
        batch.add(
          plane,
          pick(boards),
          tr.point(d, s * 9.93, 0.5),
          q.clone().multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), (-s * Math.PI) / 2)),
          V(9, 0.62, 1),
        )
  }
  // Tunnel under the hotel, open to the sea between its columns.
  const dark = lit(0x6d6660)
  for (let d = tunnel[0]; d < tunnel[1]; d += 9) {
    const { q } = tr.at(d)
    batch.box(dark, tr.point(d, 0, 9.4), q, 25, 1, 9.6)
    batch.box(dark, tr.point(d, 11.6, 4.2), q, 1.2, 9.6, 9.6)
    batch.box(dark, tr.point(d, -11.4, 4.4), q, 0.9, 9.4, 1.6)
    batch.box(lamp, tr.point(d, 5, 8.84), q, 0.5, 0.1, 5.4)
    batch.box(lamp, tr.point(d, -5, 8.84), q, 0.5, 0.1, 5.4)
    if (Math.round((d - tunnel[0]) / 9) % 3 === 1) {
      const h = 16 + rng() * 18
      block(tr.point(d, 0, 9.9), q, 21, h, 24)
    }
  }
  // Casino on the hill, inside the fast right-hander.
  const c = tr.at(742),
    front = tr.point(742, -34, -0.5)
  if (free(front.x, front.z, 24)) {
    batch.box(facades[2], lift(front, 8), c.q, 24, 16, 40)
    batch.box(gold, lift(front, 16.2), c.q, 25, 0.7, 41)
    for (const k of [-1, 0, 1]) {
      const p = lift(tr.point(742 + k * 15, -24.5, -0.5), 0)
      batch.box(facades[2], lift(p, k ? 11 : 9.5), c.q, 7, k ? 22 : 19, 8)
      batch.add(dome, copper, lift(p, k ? 22 : 19), none, V(4.6, k ? 5.4 : 4.4, 4.6))
      batch.add(cone, gold, lift(p, k ? 29 : 25), none, V(0.28, 4, 0.28))
    }
  }
  // Yachts, moored bow out in the harbour and at anchor in the bay.
  const yacht = (x, z, size, turn) => {
    const p = V(x, -4.2, z),
      q = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), turn)
    const at = (dx, y, dz) => V(dx, y, dz).applyQuaternion(q).add(p)
    batch.add(hull, white, p, q, V(size * 0.27, size * 0.13, size))
    batch.box(teak, at(0, size * 0.132, size * 0.13), q, size * 0.2, 0.06, size * 0.66)
    batch.box(white, at(0, size * 0.172, size * 0.1), q, size * 0.18, size * 0.08, size * 0.46)
    batch.box(glass, at(0, size * 0.18, size * 0.09), q, size * 0.184, size * 0.034, size * 0.47)
    batch.box(white, at(0, size * 0.24, size * 0.13), q, size * 0.14, size * 0.06, size * 0.28)
    batch.box(glass, at(0, size * 0.245, size * 0.12), q, size * 0.144, size * 0.026, size * 0.29)
    batch.add(pole, steel, at(0, size * 0.33, size * 0.16), none, V(0.07, size * 0.18, 0.07))
  }
  for (let i = 0; i < 9; i++)
    for (let k = 0; k < 6; k++) {
      const x = 62 + k * 62 + rng() * 14,
        z = -210 + i * 48 + rng() * 10,
        size = 17 + rng() * 20
      if (free(x, z, 26 + size * 0.5)) yacht(x, z, size, (k % 2 ? 0.12 : -0.1) + (i % 3 ? 0 : Math.PI))
    }
  for (let i = 0; i < 16; i++) {
    const x = 690 + rng() * 330,
      z = -260 + rng() * 620
    if (free(x, z, 60)) yacht(x, z, 24 + rng() * 34, rng() * 6)
  }
  // Limestone heights behind the town.
  for (let i = 0; i < 34; i++) {
    const a = Math.PI * (0.98 + (i / 33) * 0.86),
      r = 640 + rng() * 170
    const size = 130 + rng() * 90
    const x = 280 + Math.cos(a) * r,
      z = -130 + Math.sin(a) * r * 0.95
    if (free(x, z, size + 60))
      batch.add(ball, cliff, V(x, -20, z), [0, rng() * 6, 0], V(size, 90 + rng() * 130, size))
  }
}

// Two shores joined by a suspension bridge, with domes and minarets on the
// hills, ferries on the strait, waterside houses and Judas trees in bloom.
export function istanbul(scene, tr, batch, rng) {
  sea(scene, '#2b6c8c', ['#ffd29a55', '#174a6a66', '#8cc9d455'])
  const { free, land } = site(tr)
  const pick = (a) => a[Math.floor(rng() * a.length)]
  const bridge = [505, 985],
    galata = [1870, 2150]
  const onBridge = (d) => between(d, ...bridge) || between(d, ...galata)
  const houses = ['#c9523f', '#e8dcc3', '#d99a4e', '#7f9bb0', '#b9775d', '#efe6d6'].map((color) =>
    paint(256, 256, (c) => {
      c.fillStyle = color
      c.fillRect(0, 0, 256, 256)
      for (let y = 0; y < 256; y += 9) {
        c.fillStyle = '#00000014'
        c.fillRect(0, y, 256, 2)
      }
      for (let y = 18; y < 256; y += 62)
        for (let x = 16; x < 240; x += 48) {
          c.fillStyle = '#fbf4e6'
          c.fillRect(x - 4, y - 4, 32, 46)
          c.fillStyle = rng() > 0.62 ? '#ffca72' : '#33445a'
          c.fillRect(x, y, 24, 38)
          c.fillStyle = '#fbf4e6'
          c.fillRect(x + 11, y, 2, 38)
          c.fillRect(x, y + 15, 24, 2)
        }
    }),
  )
  const earth = lit(0x8c8468),
    quay = lit(0x9d958c),
    tiles = lit(0xa9502f),
    marble = lit(0xe2d6c0),
    lead = lit(0x74889b, { metalness: 0.35, roughness: 0.45 }),
    gold = basic(0xffd877),
    glow = basic(0xffdf9b),
    steel = lit(0x9fa9b8, { metalness: 0.4, roughness: 0.4 }),
    cable = lit(0xd4dae3),
    bloom = lit(0xc2478f),
    bloom2 = lit(0xe07fb4),
    pine = lit(0x2f5d43),
    trunk = lit(0x53403a),
    hill = lit(0x71804f, { flatShading: true }),
    black = lit(0x20242d),
    cream = lit(0xf6efdc),
    yellow = basic(0xf2b51d)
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
  function judas(p) {
    batch.add(taper, trunk, lift(p, 1.3), none, V(0.24, 2.7, 0.24))
    for (let i = 0; i < 4; i++)
      batch.add(
        puff,
        i % 2 ? bloom : bloom2,
        lift(p, 3.3 + rng() * 1.1).add(V(rng() * 2 - 1, 0, rng() * 2 - 1)),
        [rng() * 3, rng() * 3, 0],
        V(1.4 + rng() * 0.6, 1 + rng() * 0.4, 1.4 + rng() * 0.6),
      )
  }
  function house(p, q, w, h, d) {
    batch.box(pick(houses), lift(p, h / 2), q, w, h, d)
    // Upper floors lean out over the street.
    batch.box(pick(houses), lift(p, h * 0.72), q, w + 1.4, h * 0.5, d * 0.62)
    batch.add(hip, tiles, lift(p, h + 1.3), q, V(w + 1.8, 2.8, d + 0.8))
  }
  for (let d = 0; d < tr.length; d += 21) {
    const { q } = tr.at(d)
    if (onBridge(d)) continue
    for (const s of [-1, 1]) {
      if (s > 0) {
        // Bosphorus side: quay, railings of flags and wooden waterside houses.
        batch.box(quay, tr.point(d, 13.4, -5.8), q, 5.4, 10.6, 22)
        const p = tr.point(d, 21.4, -4)
        if ((d / 21) % 4 === 2 && free(p.x, p.z, 18)) {
          batch.box(quay, lift(p, 1.2), q, 12, 5, 15)
          house(lift(p, 3.6), q, 9, 9 + rng() * 3, 12)
        } else if ((d / 21) % 4 === 0) judas(tr.point(d, 13.2, -0.5))
        continue
      }
      // Leave the view open towards the great mosque at the bridgehead.
      const w = land(batch, earth, d, s, between(d, 2230, 2480) ? [26, 13] : [70, 46, 26, 13])
      if (!w) continue
      if (rng() < 0.42) judas(tr.point(d + 6, -12.4, -0.5))
      for (let row = 0; row * 17 + 15 < w; row++) {
        const p = tr.point(d + rng() * 4, -(19.5 + row * 17), -0.6)
        if (!free(p.x, p.z, 16.5)) continue
        const step = row * 6
        if (step) batch.box(earth, lift(p, step / 2), q, 17, step, 21)
        if (rng() < 0.16) {
          batch.add(taper, trunk, lift(p, step + 2), none, V(0.4, 4, 0.4))
          batch.add(ball, pine, lift(p, step + 6.4), none, V(4.8, 2.4, 4.8))
        } else house(lift(p, step), q, 10.5 + rng() * 2, 9 + rng() * 8, 15 + rng() * 4)
      }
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
  const terrace = (x, z, r, h) => {
    batch.add(ball, hill, V(x, -8, z), none, V(r, h + 8, r))
    batch.box(marble, V(x, h - 1.6, z), none, r * 0.72, 3, r * 0.9)
    return h
  }
  mosque(-140, terrace(-140, -150, 92, 20), -150, 1.25, 1.3, 6)
  mosque(-112, terrace(-112, 292, 84, 15), 292, 1.35, 1.5, 6)
  mosque(-40, terrace(-40, -520, 90, 26), -520, 1.1, 2.4, 4)
  mosque(880, terrace(880, -250, 92, 24), -250, 1.1, -1.4, 4)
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
    const p = V(96, 0, 402)
    terrace(p.x, p.z, 66, 18)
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
    batch.add(hip, tiles, lift(p, 9.8), none, V(19, 3, 15))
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
  // Wooded ridges close the horizon on both continents.
  for (let i = 0; i < 46; i++) {
    const west = i % 2,
      x = west ? -330 - rng() * 220 : 1010 + rng() * 220,
      z = -700 + (i / 46) * 1400,
      r = 100 + rng() * 80
    batch.add(ball, hill, V(x, -12, z), [0, rng() * 6, 0], V(r, 40 + rng() * 45, r))
    if (i % 3) continue
    for (let k = 0; k < 5; k++) {
      const p = V(x + (west ? 1 : -1) * (70 + rng() * 40), 16 + rng() * 10, z + rng() * 90 - 45)
      batch.box(pick(houses), p, none, 13, 26, 13)
    }
  }
}
