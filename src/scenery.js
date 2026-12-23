import * as T from 'three'
import { istanbul, monaco, yacht } from './places.js'
import { V, basic, clamp, lit, mesh, mix, texture } from './util.js'
import { Land, sea, smooth } from './land.js'
import { palm, plant } from './flora.js'
import { asphalt, concrete, solidStone } from './matter.js'
import { flats, masonry, office, plaster } from './walls.js'

const none = [0, 0, 0]
const lift = (p, y) => p.clone().add(V(0, y, 0))
const post = new T.CylinderGeometry(0.62, 1, 1, 8)
const hip = new T.ConeGeometry(0.76, 1, 4).rotateY(Math.PI / 4)
// Four-sided roof with eaves, in fired clay.
let clay
export const tiles = () =>
  (clay ??= (() => {
    const map = texture(256, 256, (c) => {
      c.fillStyle = '#8a4a30'
      c.fillRect(0, 0, 256, 256)
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++) {
          const v = Math.sin(x * 37.1 + y * 91.7) * 0.5 + 0.5
          c.fillStyle = `rgb(${150 + v * 50},${78 + v * 34},${52 + v * 24})`
          c.fillRect(x * 16 + 1, y * 16, 13, 13)
          c.fillStyle = '#00000050'
          c.fillRect(x * 16, y * 16 + 12, 16, 4)
        }
    })
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.repeat.set(10, 3)
    return lit(0xffffff, { map, roughness: 0.9 })
  })())
// Course points thinned out, to keep things off the road.
export function spacing(tr) {
  const pts = tr.samples.filter((_, i) => i % 6 === 0).map(({ p }) => p)
  return (x, z, r) => !pts.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < r * r)
}
// Lamp posts on alternating sides; their light falls on the road shader.
function lamps(tr, batch, night, every = 44) {
  const steel = lit(0x6f7378, { metalness: 0.75, roughness: 0.45 }),
    light = basic(0xffd9a8)
  light.color.multiplyScalar(night ? 9 : 0.7)
  for (let d = 0; d < tr.length; d += every)
    for (const s of night ? [-1, 1] : [(d / every) % 2 ? 1 : -1]) {
      const { q } = tr.at(d)
      batch.add(post, steel, tr.point(d, s * 11.1, 4.4), none, V(0.11, 9, 0.11))
      batch.box(steel, tr.point(d, s * 9.8, 8.95), q, 2.7, 0.08, 0.1)
      batch.box(steel, tr.point(d, s * 8.6, 8.95), q, 1.05, 0.1, 0.3)
      batch.box(light, tr.point(d, s * 8.6, 8.885), q, 0.8, 0.03, 0.22)
    }
}
export function scenery(scene, tr, batch, rng) {
  const free = spacing(tr)
  if (tr.theme) return { monaco, istanbul }[tr.theme](scene, tr, batch, rng, free)
  return [coast, neon, summit, beach, harbour, vineyards, pass][tr.id](scene, tr, batch, rng, free)
}
// Walk along both sides of the course and offer places at growing distances.
function beside(tr, rng, step, from, to, use) {
  for (let d = 0; d < tr.length; d += step)
    for (const s of [-1, 1]) {
      const out = from + (to - from) * rng() ** 1.6,
        p = tr.point(d + rng() * step, s * out, 0)
      use(p, d, s, out)
    }
}
const quat = (a) => new T.Quaternion().setFromAxisAngle(V(0, 1, 0), a)
function house(batch, rng, p, a, w, h, d, walls) {
  const q = quat(a),
    wall = walls[Math.floor(rng() * walls.length)]
  batch.box(wall, lift(p, h / 2 - 3), q, w, h + 6, d)
  if (rng() < 0.72) {
    batch.add(hip, tiles(), lift(p, h + 0.85), q, V(w * 1.02, 1.9, d * 1.02))
    if (rng() < 0.5)
      batch.box(
        wall,
        V(w * 0.24, h + 1.3, d * 0.1)
          .applyQuaternion(q)
          .add(p),
        q,
        0.8,
        1.9,
        0.7,
      )
  } else {
    batch.box(wall, lift(p, h + 0.35), q, w + 0.2, 0.7, d + 0.2)
    batch.box(
      wall,
      V(w * 0.2, h + 1.6, 0)
        .applyQuaternion(q)
        .add(p),
      q,
      w * 0.4,
      2.4,
      d * 0.45,
    )
  }
}
// Houses climbing a slope, packed where the noise says there is a village.
function village(
  batch,
  rng,
  land,
  free,
  walls,
  { x0, x1, z0, z1, step, dense, room = 26, low = 0, steep = 0.6 },
) {
  for (let x = x0; x < x1; x += step)
    for (let z = z0; z < z1; z += step) {
      const px = x + rng() * step * 0.5,
        pz = z + rng() * step * 0.5
      if (land.noise.hills(px + 900, pz, 150, 2) < 1 - dense) continue
      if (!free(px, pz, room)) continue
      const y = land.at(px, pz)
      if (y < low || land.slope(px, pz) > steep) continue
      const e = 6,
        a = Math.atan2(land.at(px + e, pz) - land.at(px - e, pz), land.at(px, pz + e) - land.at(px, pz - e))
      house(
        batch,
        rng,
        V(px, y, pz),
        a + (rng() - 0.5) * 0.3 + (rng() < 0.3 ? Math.PI / 2 : 0),
        8 + rng() * 6,
        5.5 + Math.floor(rng() * 3) * 3.1,
        8 + rng() * 5,
        walls,
      )
    }
}

// 0 — Golden hour on a Mediterranean coast road.
function coast(scene, tr, batch, rng, free) {
  const swell = sea(scene, { deep: 0x0b3440, shallow: 0x1f7f83 })
  const land = new Land(scene, tr, {
    kind: 'coast',
    reach: 60,
    margin: 420,
    wild(x, z, near, n) {
      const shore = x + 34 + (n.hills(z, 7, 140, 3) - 0.5) * 70 + smooth(330, 520, z) * -260
      const up = smooth(24, 210, near.dist),
        far = smooth(120, 460, near.dist)
      const y =
        3 +
        n.hills(x, z, 190) * (16 + 66 * up) -
        10 * up +
        far * n.crags(x, z, 330) * 150 +
        near.y * 0.35 * (1 - up)
      return mix(-11, y, smooth(-26, 34, shore))
    },
  })
  const walls = [0, 1, 2, 4, 5].map((i) => plaster(i)),
    blocks = [flats(0), flats(2)]
  village(batch, rng, land, free, walls, { x0: 20, x1: 960, z0: -820, z1: 640, step: 17, dense: 0.62 })
  // Newer flats along the start straight.
  for (let d = 40; d < 330; d += 34) {
    const p = tr.point(d, 38 + rng() * 10, 0)
    if (!free(p.x, p.z, 27)) continue
    const y = land.at(p.x, p.z),
      h = 13 + Math.floor(rng() * 5) * 3.1,
      q = tr.at(d).q
    batch.box(blocks[Math.floor(rng() * 2)], V(p.x, y + h / 2 - 2, p.z), q, 15, h + 4, 21)
    batch.box(blocks[0], V(p.x, y + h + 1.2, p.z), q, 6, 2.6, 6)
  }
  beside(tr, rng, 5, 14.5, 90, (p, d, s, out) => {
    const y = land.at(p.x, p.z)
    if (y < -2.4 || !free(p.x, p.z, 14)) return
    p.y = y - 0.15
    const r = rng()
    if (out < 26 || r < 0.5) plant(batch, 'shrub', p, 0.8 + rng() * 1.3, rng() * 7)
    else if (r < 0.68) plant(batch, 'olive', p, 0.9 + rng() * 0.6, rng() * 7)
    else if (r < 0.84) plant(batch, 'cypress', p, 0.9 + rng() * 0.7, rng() * 7)
    else plant(batch, 'pine', p, 0.9 + rng() * 0.6, rng() * 7)
  })
  for (let i = 0; i < 900; i++) {
    const x = -20 + rng() * 980,
      z = -820 + rng() * 1440,
      y = land.at(x, z)
    if (y < 1 || !free(x, z, 24)) continue
    plant(
      batch,
      ['shrub', 'olive', 'oakFar', 'cypress', 'bush'][i % 5],
      V(x, y - 0.2, z),
      1.1 + rng() * 0.8,
      rng() * 7,
    )
  }
  for (let d = 12; d < tr.length; d += 26) {
    const s = -1,
      p = tr.point(d, s * 13.4, 0),
      y = land.at(p.x, p.z)
    if (Math.abs(p.x) < 40 && free(p.x, p.z, 12.5)) palm(batch, rng, V(p.x, y - 0.3, p.z), 6.5 + rng() * 3)
  }
  for (let i = 0; i < 26; i++) {
    const x = -90 - rng() * 520,
      z = -620 + rng() * 1200
    yacht(batch, x, z, 9 + rng() ** 2 * 26, rng() * 7)
  }
  lamps(tr, batch, false)
  return swell
}

// 1 — Elevated road through a wet city at night.
function neon(scene, tr, batch, rng, free) {
  const floor = asphalt()
  const ground = lit(0x55575c, { map: floor.map, normalMap: floor.normalMap, roughness: 0.32 })
  const g = new T.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2)
  for (let i = 0; i < g.attributes.uv.count; i++)
    g.attributes.uv.setXY(i, g.attributes.uv.getX(i) * 500, g.attributes.uv.getY(i) * 500)
  mesh(scene, g, ground, 200, -4.2, -100)
  towers(tr, batch, rng, free)
  lamps(tr, batch, true)
}
const words = [
  ['ZENİT', '#ff2f6d'],
  ['GECE', '#19d3ff'],
  ['AURORA', '#ffb02e'],
  ['NAR', '#ff3b30'],
  ['KÖRFEZ', '#35ffb0'],
  ['PİT 24', '#ffe14a'],
  ['MOR SOKAK', '#b46bff'],
  ['LİMAN', '#4a8dff'],
]
let tubes
// Bent glass tubes: a white core inside a coloured glow.
export const neonSigns = () =>
  (tubes ??= words.map(([word, color], i) => {
    const tall = i % 2 === 1 && word.length < 7
    const map = texture(tall ? 128 : 512, tall ? 512 : 128, (c, w, h) => {
      c.fillStyle = '#050507'
      c.fillRect(0, 0, w, h)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.lineJoin = 'round'
      const put = (paint) => {
        if (tall) {
          const step = h / (word.length + 0.6)
          c.font = `700 ${Math.min(92, step * 0.92)}px Arial`
          ;[...word].forEach((l, k) => paint(l, w / 2, step * (k + 0.8)))
        } else {
          c.font = '700 86px Arial'
          paint(word, w / 2, h / 2 + 4)
        }
      }
      c.shadowColor = color
      c.shadowBlur = 22
      c.strokeStyle = color
      c.lineWidth = 7
      put((s, x, y) => c.strokeText(s, x, y, w - 40))
      c.strokeRect(9, 9, w - 18, h - 18)
      c.shadowBlur = 0
      c.strokeStyle = '#ffffffd0'
      c.lineWidth = 2
      put((s, x, y) => c.strokeText(s, x, y, w - 40))
    })
    const m = basic(0xffffff, { map, side: T.DoubleSide })
    m.color.multiplyScalar(4.2)
    // Seen from behind the word must not be mirrored.
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <map_fragment>',
        'diffuseColor*=texture2D(map,vec2(gl_FrontFacing?vMapUv.x:1.-vMapUv.x,vMapUv.y));',
      )
    }
    return { m, tall }
  }))
const board = new T.PlaneGeometry(1, 1)
function towers(tr, batch, rng, free) {
  const night = [0, 1, 2, 3].map((i) => office(i, true)),
    homes = [flats(1, true), flats(3, true)],
    steel = lit(0x2c2e33, { metalness: 0.6, roughness: 0.5 }),
    red = basic(0xff2418)
  red.color.multiplyScalar(5)
  const signs = neonSigns()
  const tower = (x, z, w, h, d, a) => {
    const q = quat(a),
      wall = h > 40 ? night[Math.floor(rng() * 4)] : homes[Math.floor(rng() * 2)],
      base = V(x, -4.2, z)
    batch.box(wall, lift(base, h / 2), q, w, h, d)
    batch.box(steel, lift(base, h + 0.6), q, w + 0.3, 1.2, d + 0.3)
    if (rng() < 0.5) {
      const k = 0.55 + rng() * 0.25
      batch.box(wall, lift(base, h + h * 0.09), q, w * k, h * 0.18, d * k)
      h *= 1.18
    } else batch.box(steel, lift(base, h + 2), q, w * 0.4, 3, d * 0.3)
    if (h > 90) {
      batch.box(steel, lift(base, h + 9), q, 0.4, 18, 0.4)
      batch.box(red, lift(base, h + 18), q, 0.6, 0.6, 0.6)
    }
  }
  for (let d = 0; d < tr.length; d += 23)
    for (const s of [-1, 1]) {
      const out = 27 + rng() * 9,
        w = 17 + rng() * 9,
        p = tr.point(d + rng() * 5, s * (out + w / 2), 0)
      if (!free(p.x, p.z, 22 + w * 0.6)) continue
      const a = -tr.heading(d),
        h = 22 + p.y + rng() ** 1.6 * 96
      tower(p.x, p.z, w, h, 18 + rng() * 5, a)
      if (rng() < 0.62) {
        const { m, tall } = signs[Math.floor(rng() * signs.length)],
          f = tr.point(d + rng() * 5, s * (out - 0.5), 0),
          y = p.y + 4 + rng() * 14
        if (tall) batch.add(board, m, V(f.x, y + 4, f.z), quat(a), V(2.6, 10.4, 1))
        else batch.add(board, m, V(f.x, y + 2, f.z), quat(a - (s * Math.PI) / 2), V(14, 3.5, 1))
      }
    }
  for (let i = 0; i < 520; i++) {
    const x = rng() * 1500 - 480,
      z = rng() * 1700 - 980,
      w = 18 + rng() * 22
    if (free(x, z, w + 50))
      tower(x, z, w, 26 + rng() ** 1.8 * 170, w * (0.7 + rng() * 0.5), Math.floor(rng() * 4) * 0.4)
  }
}

// 2 — Summer in high mountains.
function summit(scene, tr, batch, rng, free) {
  const land = new Land(scene, tr, {
    kind: 'alpine',
    reach: 64,
    margin: 520,
    cell: 8,
    sea: -60,
    wild(x, z, near, n) {
      const up = smooth(20, 330, near.dist),
        bank = (n.hills(x, z, 70, 3) - 0.46) * 34
      return near.y + bank + up * (n.crags(x, z, 430) * 285 - 62) + smooth(30, 120, near.dist) * near.side * 9
    },
  })
  beside(tr, rng, 3.2, 15, 105, (p, d, s, out) => {
    if (!free(p.x, p.z, 14.5) || land.slope(p.x, p.z) > 0.8) return
    p.y = land.at(p.x, p.z) - 0.2
    if (rng() < 0.24) plant(batch, 'shrub', p, 0.8 + rng() * 0.8, rng() * 7)
    else plant(batch, out < 48 ? 'fir' : 'firFar', p, 0.8 + rng() * 1.1, rng() * 7, 0.9 + rng() * 0.35)
  })
  for (let i = 0; i < 2600; i++) {
    const x = land.x0 + 150 + rng() * (land.nx * land.cell - 300),
      z = land.z0 + 150 + rng() * (land.nz * land.cell - 300)
    if (land.noise.hills(x, z, 90, 2) < 0.42 || !free(x, z, 40)) continue
    const y = land.at(x, z)
    if (y > 78 || land.slope(x, z) > 0.72) continue
    plant(batch, 'firFar', V(x, y - 0.5, z), 1.1 + rng() * 1.2, rng() * 7)
  }
  boulders(batch, rng, tr, land, free, 0x7b7772)
  lamps(tr, batch, false, 88)
}
const lump = (() => {
  const g = new T.IcosahedronGeometry(1, 2),
    p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      k = 0.8 + 0.16 * Math.sin(x * 4.1 + y * 2.3) + 0.14 * Math.sin(z * 5.3 - y * 3.7)
    p.setXYZ(i, x * k, y * k * 0.72, z * k)
  }
  g.computeVertexNormals()
  return g
})()
function boulders(batch, rng, tr, land, free, color) {
  const rock = solidStone(color, concrete(), 2.4)
  beside(tr, rng, 14, 15, 60, (p) => {
    if (!free(p.x, p.z, 14.5)) return
    const k = 0.4 + rng() ** 3 * 2.8
    p.y = land.at(p.x, p.z) - k * 0.15
    batch.add(lump, rock, p, [rng(), rng() * 7, rng()], V(k, k, k * 1.2))
  })
}

// 3 — Packed sand between a lagoon and the open sea.
function beach(scene, tr, batch, rng, free) {
  const swell = sea(scene, { deep: 0x0a4a5c, shallow: 0x35b5b0, y: -1.6 })
  const land = new Land(scene, tr, {
    kind: 'beach',
    flat: 31,
    reach: 40,
    sink: 1.5,
    sea: -1.6,
    margin: 420,
    wild(x, z, near, n) {
      const dune = n.hills(x, z, 62, 3),
        far = smooth(70, 330, near.dist)
      const isle = Math.max(0, n.hills(x + 500, z, 260, 3) - 0.52) * far
      return -4.4 + dune * 6.6 * (1 - far) + isle * 260 - far * 2
    },
  })
  trees(tr, (p, t) => palm(batch, rng, p, 5.6 + t.size * 3.6))
  beside(tr, rng, 6, 23, 120, (p, d, s, out) => {
    const y = land.at(p.x, p.z)
    if (y < -0.7 || !free(p.x, p.z, 23.5)) return
    p.y = y - 0.1
    if (rng() < 0.55) plant(batch, 'shrub', p, 0.7 + rng(), rng() * 7)
    else palm(batch, rng, p, 6 + rng() * 5)
  })
  for (let i = 0; i < 700; i++) {
    const x = land.x0 + rng() * land.nx * land.cell,
      z = land.z0 + rng() * land.nz * land.cell,
      y = land.at(x, z)
    if (y > 2 && free(x, z, 60))
      plant(batch, i % 3 ? 'oakFar' : 'bush', V(x, y - 0.3, z), 1.2 + rng(), rng() * 7)
  }
  // Parasols and huts behind the fence.
  const canvas = ['#e9e2d2', '#b4452f', '#2f7f8a'].map((c) =>
      lit(new T.Color(c), { roughness: 0.95, side: T.DoubleSide }),
    ),
    pole = lit(0xd8cdb8),
    thatch = lit(0x9c8254, { roughness: 1 }),
    shade = new T.ConeGeometry(1, 1, 10, 1, true),
    wood = solidStone(0x9a7c58, concrete(), 1.6)
  for (let d = 0; d < tr.length; d += 21)
    for (const s of [-1, 1]) {
      const p = tr.point(d + rng() * 9, s * (24.5 + rng() * 6), 0),
        y = land.at(p.x, p.z)
      if (y < -1.3 || !free(p.x, p.z, 23.5) || rng() < 0.35) continue
      p.y = Math.max(y, -1.4)
      if (rng() < 0.12) {
        batch.box(wood, lift(p, 1.5), tr.at(d).q, 4.4, 3, 3.6)
        batch.add(hip, thatch, lift(p, 3.9), tr.at(d).q, V(6.4, 2.2, 5.6))
        continue
      }
      batch.add(post, pole, lift(p, 1.2), none, V(0.035, 2.5, 0.035))
      batch.add(shade, canvas[Math.floor(rng() * 3)], lift(p, 2.35), [0, rng(), 0], V(1.5, 0.55, 1.5))
      batch.box(canvas[0], lift(p, 0.36).add(V(1.1, 0, 0.3)), [0, rng() * 3, 0], 0.62, 0.08, 1.9)
    }
  for (let i = 0; i < 26; i++) {
    const x = land.x0 + rng() * land.nx * land.cell,
      z = land.z0 + rng() * land.nz * land.cell
    if (free(x, z, 90) && land.at(x, z) < -4) yacht(batch, x, z, 9 + rng() * 15, rng() * 7, -1.8)
  }
  return swell
}
function trees(tr, make) {
  for (const t of tr.trees) make(tr.point(t.d, t.x, -0.12), t)
}

// 4 — Narrow streets of an old harbour town.
function harbour(scene, tr, batch, rng, free) {
  const swell = sea(scene, { deep: 0x0c3b4c, shallow: 0x238a90 })
  const land = new Land(scene, tr, {
    kind: 'town',
    reach: 46,
    margin: 380,
    wild(x, z, near, n) {
      const shore = Math.min(x + 34, 380 - z) + (n.hills(x, z, 120, 3) - 0.5) * 50,
        far = smooth(40, 420, near.dist)
      return mix(
        -10,
        near.y * 0.75 + n.hills(x, z, 150) * 22 - 4 + far * n.crags(x, z, 360) * 130,
        smooth(-20, 30, shore),
      )
    },
  })
  const walls = [0, 1, 2, 3, 4, 5].map((i) => plaster(i)),
    stone = masonry(0)
  for (let d = 0; d < tr.length; d += 15.5)
    for (const s of [-1, 1]) {
      const w = 12 + rng() * 3,
        out = 13.2 + rng() * 1.6 + 5.5
      const p = tr.point(d, s * out, 0),
        { q } = tr.at(d)
      if (!free(p.x, p.z, 16.6) || rng() < 0.1) continue
      const y = tr.point(d, s * 11, 0).y - 0.6
      if (land.at(p.x, p.z) < -3.2) {
        batch.box(stone, V(p.x, y - 5, p.z), q, 13, 11, 16)
        if (rng() < 0.55) continue
      }
      const h = 6 + Math.floor(rng() * 3.4) * 3.2,
        wall = walls[Math.floor(rng() * walls.length)]
      batch.box(wall, V(p.x, y + h / 2 - 2, p.z), q, 11, h + 4, w)
      batch.add(hip, tiles(), V(p.x, y + h + 0.9, p.z), q, V(11.4, 2, w + 0.4))
      if (rng() < 0.3) {
        const f = tr.point(d + rng() * 6 - 3, s * 12.4, 0)
        plant(batch, 'bush', V(f.x, land.at(f.x, f.z) - 0.2, f.z), 0.8, rng() * 7)
      }
    }
  village(batch, rng, land, free, walls, {
    x0: -20,
    x1: 900,
    z0: -820,
    z1: 420,
    step: 15,
    dense: 0.66,
    room: 33,
  })
  // A bell tower over the roofs.
  const top = V(330, land.at(330, -170), -170)
  if (free(top.x, top.z, 20)) {
    batch.box(stone, lift(top, 14), none, 8, 36, 8)
    batch.box(walls[2], lift(top, 35), none, 7, 7, 7)
    batch.add(hip, tiles(), lift(top, 41), none, V(8, 6, 8))
  }
  for (let i = 0; i < 700; i++) {
    const x = -20 + rng() * 940,
      z = -820 + rng() * 1220,
      y = land.at(x, z)
    if (y < 1 || !free(x, z, 28)) continue
    plant(batch, ['cypress', 'olive', 'shrub', 'pine'][i % 4], V(x, y - 0.2, z), 1 + rng() * 0.7, rng() * 7)
  }
  for (let i = 0; i < 24; i++) yacht(batch, -80 - rng() * 420, -520 + rng() * 1000, 8 + rng() * 18, rng() * 7)
  lamps(tr, batch, false, 66)
  return swell
}

// 5 — Vineyards in rolling hills at sundown.
function vineyards(scene, tr, batch, rng, free) {
  const land = new Land(scene, tr, {
    kind: 'vines',
    flat: 31,
    reach: 70,
    sink: 1.7,
    margin: 420,
    sea: -60,
    wild(x, z, near, n) {
      const far = smooth(40, 420, near.dist)
      return (
        near.y * (1 - far * 0.6) +
        (n.hills(x, z, 210) - 0.45) * (40 + 90 * far) +
        far * n.hills(x, z, 520, 3) * 60
      )
    },
  })
  trees(tr, (p, t) =>
    t.size < 0.45
      ? plant(batch, 'cypress', p, 1 + t.size * 0.9, t.d)
      : plant(batch, t.size < 0.7 ? 'olive' : 'oak', p, 0.85 + t.size * 0.35, t.d),
  )
  // Rows of vines follow the fall of the land.
  for (let d = 0; d < tr.length; d += 2.6)
    for (const s of [-1, 1]) {
      if (land.noise.hills(d * 0.9, s * 40, 60, 2) < 0.42) continue
      for (let k = 0; k < 6; k++) {
        const p = tr.point(d, s * (25 + k * 3.4), 0)
        if (!free(p.x, p.z, 24)) continue
        p.y = land.at(p.x, p.z) - 0.1
        plant(batch, 'vine', p, 1.15 + rng() * 0.25, -tr.heading(d))
      }
    }
  beside(tr, rng, 7, 48, 190, (p) => {
    if (!free(p.x, p.z, 34)) return
    p.y = land.at(p.x, p.z) - 0.3
    plant(
      batch,
      ['cypress', 'oakFar', 'oakFar', 'olive', 'bush'][Math.floor(rng() * 5)],
      p,
      1 + rng() * 0.8,
      rng() * 7,
    )
  })
  for (let i = 0; i < 1300; i++) {
    const x = land.x0 + rng() * land.nx * land.cell,
      z = land.z0 + rng() * land.nz * land.cell
    if (land.noise.hills(x, z, 70, 2) < 0.52 || !free(x, z, 60)) continue
    plant(batch, i % 4 ? 'oakFar' : 'cypress', V(x, land.at(x, z) - 0.3, z), 1.1 + rng(), rng() * 7)
  }
  const walls = [0, 1, 4].map((i) => plaster(i)),
    old = masonry(0)
  for (let i = 0; i < 26; i++) {
    const p = tr.point(rng() * tr.length, (rng() < 0.5 ? -1 : 1) * (70 + rng() * 120), 0)
    if (!free(p.x, p.z, 52) || land.slope(p.x, p.z) > 0.3) continue
    p.y = land.at(p.x, p.z)
    const a = rng() * 3
    house(batch, rng, p, a, 11 + rng() * 5, 6.2, 8, [...walls, old])
    if (i % 3 === 0) house(batch, rng, p.clone().add(V(9, 0, 6)), a + 1.57, 6, 9.4, 6, [old])
    for (let k = 0; k < 6; k++) {
      const x = p.x + 14 + k * 4,
        z = p.z - 9
      if (free(x, z, 32)) plant(batch, 'cypress', V(x, land.at(x, z) - 0.2, z), 1 + rng() * 0.4, k)
    }
  }
}

// 6 — A mountain pass in deep snow.
function pass(scene, tr, batch, rng, free) {
  const land = new Land(scene, tr, {
    kind: 'snow',
    flat: 31,
    reach: 60,
    sink: 1.6,
    margin: 480,
    cell: 8,
    sea: -60,
    wild(x, z, near, n) {
      const up = smooth(26, 340, near.dist)
      return near.y + (n.hills(x, z, 90, 3) - 0.42) * 30 + up * (n.crags(x, z, 400) * 250 - 46)
    },
  })
  trees(tr, (p, t) => plant(batch, 'firSnow', p, 0.75 + t.size * 0.55, t.d))
  beside(tr, rng, 3.4, 24, 120, (p, d, s, out) => {
    if (!free(p.x, p.z, 24) || land.slope(p.x, p.z) > 0.75) return
    p.y = land.at(p.x, p.z) - 0.25
    plant(batch, out < 55 ? 'firSnow' : 'firSnowFar', p, 0.8 + rng() * 1.1, rng() * 7)
  })
  for (let i = 0; i < 2200; i++) {
    const x = land.x0 + 130 + rng() * (land.nx * land.cell - 260),
      z = land.z0 + 130 + rng() * (land.nz * land.cell - 260)
    if (land.noise.hills(x, z, 100, 2) < 0.44 || !free(x, z, 50) || land.slope(x, z) > 0.7) continue
    plant(batch, 'firSnowFar', V(x, land.at(x, z) - 0.5, z), 1.1 + rng() * 1.1, rng() * 7)
  }
  boulders(
    batch,
    rng,
    { ...tr, point: (d, x, y) => tr.point(d, x + Math.sign(x) * 10, y), length: tr.length },
    land,
    (x, z) => free(x, z, 25),
    0x86878b,
  )
  const wood = solidStone(0x6a4a32, concrete(), 1.2),
    cap = lit(0xe9eff6, { roughness: 0.7 }),
    window_ = basic(0xffb765)
  window_.color.multiplyScalar(1.7)
  for (let i = 0; i < 20; i++) {
    const p = tr.point(rng() * tr.length, (rng() < 0.5 ? -1 : 1) * (34 + rng() * 46), 0)
    if (!free(p.x, p.z, 31) || land.slope(p.x, p.z) > 0.4) continue
    p.y = land.at(p.x, p.z)
    const q = quat(rng() * 6),
      at = (x, y, z) => V(x, y, z).applyQuaternion(q).add(p)
    batch.box(wood, at(0, 1.6, 0), q, 9, 6.4, 8)
    for (const s of [-1, 1]) {
      const tilt = q.clone().multiply(new T.Quaternion().setFromAxisAngle(V(0, 0, 1), -s * 0.62))
      batch.box(cap, at(s * 2.6, 6.1, 0), tilt, 6.6, 0.5, 9.6)
      batch.box(window_, at(s * 2.2, 2.6, 4.03), q, 1.2, 1.2, 0.05)
      batch.box(window_, at(4.53 * s, 2.6, 1), q, 0.05, 1.2, 1.2)
    }
    batch.box(wood, at(0, 5.6, 0), q, 4, 3.4, 7.9)
  }
}
export { house, village, lamps, quat, clamp }
