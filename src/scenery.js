import * as T from 'three'
import { istanbul, monaco } from './places.js'
import { mesh, texture, random, lit, basic, V, geom } from './util.js'
export function facade(night, rng, idx) {
  const tex = texture(256, 768, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, night ? '#372464' : ['#7a6385', '#555475', '#987e90', '#405577'][idx])
    g.addColorStop(0.6, night ? '#141328' : '#373552')
    g.addColorStop(1, '#201f3a')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < w; i += 16)
      for (let j = 0; j < h; j += 16) {
        let active = rng() < (night ? 0.36 : 0.109)
        c.fillStyle = active
          ? night && rng() > 0.5
            ? '#62e6ff'
            : rng() > 0.35
              ? '#ffbd79'
              : '#ffebbc'
          : rng() > 0.5
            ? '#0d133532'
            : '#afbcfd12'
        c.fillRect(i + 1, j + 2, idx === 1 ? 14 : 12, idx === 3 ? 5 : 10)
      }
    for (let i = 0; i < w; i += idx === 1 ? 64 : 32) {
      c.fillStyle = '#0d112562'
      c.fillRect(i, 0, 3, h)
    }
    for (let j = 0; j < h; j += idx === 2 ? 16 : 96) {
      c.fillStyle = '#0d112587'
      c.fillRect(0, j, w, 3)
    }
    if (idx === 2 || night) {
      c.fillStyle = night ? ['#f444cf', '#6bfaff', '#a274ff', '#f87592'][idx] : '#ffa76a'
      for (const i of [5, w - 8]) c.fillRect(i, 0, 3, h)
      c.fillRect(0, 8, w, 4)
    }
  })
  return basic(0xffffff, { map: tex })
}
export function leaves(rng) {
  const map = texture(512, 160, (c) => {
    c.lineCap = 'round'
    c.strokeStyle = '#efffff'
    c.lineWidth = 4
    c.beginPath()
    c.moveTo(0, 80)
    c.lineTo(502, 80)
    c.stroke()
    for (let i = 0; i < 112; i++)
      for (let s of [-1, 1]) {
        const x = i * 4.18,
          span = (0.62 + rng() * 0.4) * Math.sin((i / 117) * Math.PI) ** 0.59
        c.fillStyle = rng() > 0.25 ? 'white' : '#b0d1dc'
        c.beginPath()
        c.moveTo(x, 80)
        c.lineTo(x + 8, 80)
        c.quadraticCurveTo(x + 28, 80 + span * 25 * s, x + span * 65 + 27, 80 + span * 81 * s)
        c.fill()
      }
  })
  const coords = [],
    uv = [],
    idx = []
  for (let i = 0; i <= 9; i++) {
    const t = i / 9
    coords.push(t, 0, -0.189, t, 0, 0.189)
    uv.push(t, 0, t, 1)
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
  }
  for (let i = 0; i < coords.length; i += 3)
    coords[i + 1] = 0.29 * Math.sin(coords[i] * Math.PI * 0.89) - coords[i] ** 2 * 0.45
  return [geom(coords, uv, idx), basic(0x172337, { map, alphaTest: 0.38, side: T.DoubleSide })]
}
// A broken ridge line with an uneven snow boundary, shared by all peaks.
function mountain() {
  const rng = random(67),
    points = [],
    colors = []
  const rows = [[], [], [], []],
    n = 12
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n,
      x = Math.sin(a),
      z = Math.cos(a)
    const k = 0.61 + rng() * 0.35,
      h = 0.62 + rng() * 0.21
    rows[0].push([x, -0.5, z])
    rows[1].push([x * k * 0.68 - 0.1, rng() * 0.16 - 0.24, z * k * 0.69])
    rows[2].push([x * (1 - h) * k - 0.06, h - 0.5, z * (1 - h) * k])
    rows[3].push([0.053, 0.5, 0.013])
  }
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n,
        a = rows[j],
        b = rows[j + 1]
      points.push(...a[i], ...a[k], ...b[k], ...b[k], ...b[i], ...a[i])
      for (let q = 0; q < 6; q++)
        colors.push(...new T.Color(j === 2 ? 0xf6faff : j === 1 ? 0x66648a : 0x404e69).toArray())
    }
  const g = geom(points)
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return g
}
export function scenery(scene, tr, batch) {
  const rng = random(412 + tr.id),
    night = tr.id === 1
  if (tr.theme) {
    ;({ monaco, istanbul })[tr.theme](scene, tr, batch, rng)
    return
  }
  const natural = !!tr.surface,
    snow = tr.surface === 'snow',
    farm = tr.surface === 'dirt'
  const waterTex = texture(512, 512, (c) => {
    c.fillStyle = snow ? '#e3edf8' : farm ? '#7d8748' : natural ? '#2f9fc0' : night ? '#282354' : '#596584'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 6500; i++) {
      c.fillStyle = snow
        ? ['#ffffff99', '#c3d6ec66'][i % 2]
        : farm
          ? ['#a9a65266', '#55683366', '#c2ad5a55'][i % 3]
          : natural
            ? ['#8fe6ea66', '#14709a55'][i % 2]
            : rng() > 0.74
              ? '#ffb79770'
              : '#22285163'
      c.fillRect(rng() * 512, rng() * 512, rng() * 24, 1 + rng())
    }
  })
  waterTex.wrapS = waterTex.wrapT = T.RepeatWrapping
  waterTex.repeat.set(56, 56)
  mesh(scene, new T.PlaneGeometry(2800, 2800), basic(0xffffff, { map: waterTex }), 0, -4, 0).rotation.x =
    -Math.PI / 2
  if (natural) {
    countryside(tr, batch, rng)
    return
  }
  const buildings = Array.from({ length: 4 }, (_, i) => facade(night, rng, i))
  const trunk = lit(0x292337),
    steel = lit(0x34344d),
    light = basic(night ? 0xa6ffff : 0xfff9d6),
    red = basic(0xff3750),
    concrete = lit(0x534e62),
    hill = lit(0xffffff, { vertexColors: true, side: T.DoubleSide })
  const pole = new T.CylinderGeometry(0.128, 0.256, 1, 7)
  const [leaf, foliage] = leaves(rng)
  function palm(pos, h) {
    const bend = rng() * 0.19 - 0.095
    batch.add(pole, trunk, pos.clone().add(V(-bend * h * 0.5, h * 0.5, 0)), [0, 0, bend], V(h / 10, h, 1))
    const top = pos.clone().add(V(-bend * h, h * 0.99, 0))
    for (let i = 0; i < 16; i++) {
      const scale = h * (0.274 + rng() * 0.181)
      batch.add(leaf, foliage, top, [rng() * 0.68, i * 2.4, rng() * 0.95 - 0.31], V(scale, scale, scale))
    }
  }
  function tower(x, z, w, h, y = -5) {
    const rot = [0, 0, 0],
      d = w * (rng() * 0.49 + 0.73)
    const type = buildings[Math.floor(rng() * 4)]
    batch.box(type, V(x, y + h / 2, z), rot, w, h, d)
    batch.box(steel, V(x, y + h, z), rot, w * 1.015, 1, d * 1.015)
    if (rng() > 0.4) {
      const tier = h * 0.117
      batch.box(type, V(x, y + h + tier * 0.5, z), rot, w * 0.78, tier, d * 0.74)
      h += tier
    }
    if (h > 86) {
      batch.box(steel, V(x, y + h + 6, z), rot, 0.33, 14, 0.33)
      batch.box(red, V(x, y + h + 13, z), rot, 0.71, 0.85, 0.71)
    }
  }
  const free = (x, z, r) =>
    !tr.samples.some(({ p }, i) => i % 6 === 0 && (x - p.x) ** 2 + (z - p.z) ** 2 < r * r)
  const peak = new T.ConeGeometry(1, 1, 9),
    mount = mountain()
  const pine = lit(0x163544)
  for (let i = 0; i < 350; i++) {
    const x = rng() * 1360 - 380,
      z = rng() * 1500 - 870,
      w = rng() * 28 + 15
    if (!free(x, z, tr.id === 2 ? 113 : w + 45) || (tr.id === 0 && x > 0 && x < 371 && z > -352 && z < 210))
      continue
    if (tr.id === 2) {
      const h = 68 + rng() * 131
      const skyline = x > 0 && x < 250 && z < 0 && z > -350
      if (!skyline) batch.add(mount, hill, V(x, h * 0.5 - 14, z), [0, rng() * 6, 0], V(91, h, 94))
    } else tower(x, z, w, 23 + rng() ** 2 * 143)
  }
  if (!tr.id) {
    for (const [x, z, w, h] of [
      [150, -194, 33, 28],
      [254, -81, 50, 136],
      [302, -44, 41, 92],
      [302, -127, 38, 112],
      [121, -258, 39, 77],
      [122, -201, 24, 52],
    ])
      tower(x, z, w, h)
  }
  for (let d = 0; d < tr.length; d += 22) {
    const a = tr.at(d)
    for (const s of [-1, 1]) {
      const u = d + (s > 0 ? 6 : 0)
      const p = tr.point(u, s * 13, -0.5)
      if ((d / 22) % 7 !== 3) {
        batch.box(concrete, tr.point(u, s * 13, -6.05), tr.at(u).q, 5.71, 12, 22.66)
        if (tr.id !== 2) palm(p, 7 + rng() * 9)
        else {
          const size = 0.46 + rng() * 0.62
          batch.add(pole, trunk, tr.point(u, s * 13, 1.2), [0, 0, 0], V(1, 3, 1))
          for (let j = 0; j < 5; j++)
            batch.add(
              peak,
              pine,
              tr.point(u, s * 13, 1.6 + size * (1.64 + j * 1.12)),
              [0, 0, 0],
              V((2.58 - j * 0.37) * size, 4 * size, (2.58 - j * 0.37) * size),
            )
        }
      }
      if ((d / 22) % 2 === 0) {
        const pos = tr.point(d, s * 10.48)
        batch.box(steel, pos.clone().add(V(0, 4.5, 0)), [0, 0, 0], 0.144, 9, 0.144)
        const head = tr.point(d, s * 9.12, 9)
        batch.box(steel, head, a.q, 2.91, 0.138, 0.23)
        batch.box(light, tr.point(d, s * 8.49, 8.919), a.q, 1.55, 0.077, 0.25)
        if (night) batch.box(light, tr.point(d, s * 10.395, 4.81), a.q, 0.066, 7, 0.186)
      }
      if ((s === 1 && tr.id !== 1) || tr.id === 2) continue
      const pt = tr.point(u, s * (37 + rng() * 13))
      if (free(pt.x, pt.z, 28)) tower(pt.x, pt.z, 19 + rng() * 12, 31 + pt.y + rng() * 89)
    }
  }
}

// Beach, old harbour town and vineyards. Trees on the verge are solid and come
// from the course, everything beyond the fence is for show.
function countryside(tr, batch, rng) {
  const no = [0, 0, 0]
  const trunk = lit(0x6b4a30),
    dark = lit(0x3d4f2a),
    cypress = lit(0x27452c),
    olive = lit(0x7f8f58),
    snow = tr.surface === 'snow',
    hill = lit(snow ? 0xe6eff9 : tr.surface === 'dirt' ? 0x8f9a55 : 0x6f8a63, { flatShading: true }),
    fir = lit(0x2c5148),
    cap = lit(0xf6faff)
  const stem = new T.CylinderGeometry(0.7, 1, 1, 9),
    cone = new T.ConeGeometry(1, 1, 9),
    crown = new T.IcosahedronGeometry(1, 1),
    mound = new T.SphereGeometry(1, 14, 8),
    roof = new T.ConeGeometry(0.78, 1, 4).rotateY(Math.PI / 4)
  const [leaf, foliage] = leaves(rng)
  foliage.color.setHex(0x3f8f4e)
  const lift = (p, y) => p.clone().add(V(0, y, 0))
  function palm(p, r, size) {
    const h = 5.5 + size * 4
    batch.add(stem, trunk, lift(p, h / 2), no, V(r, h, r))
    for (let i = 0; i < 13; i++)
      batch.add(leaf, foliage, lift(p, h), [rng() * 0.5, i * 2.4, rng() * 0.9 - 0.3], V(3.7, 3.7, 3.7))
  }
  function spruce(p, r, size) {
    const h = 5.4 + size * 6
    batch.add(stem, trunk, lift(p, 0.8), no, V(r, 1.6, r))
    for (let i = 0; i < 4; i++) {
      const y = 1.1 + h * (0.2 + i * 0.2),
        w = 2.5 - i * 0.52
      batch.add(cone, fir, lift(p, y), [0, i, 0], V(w, h * 0.36, w))
      batch.add(cone, cap, lift(p, y + h * 0.075), [0, i, 0], V(w * 0.72, h * 0.25, w * 0.72))
    }
  }
  function tree(p, r, size) {
    if (size < 0.45) {
      const h = 7 + size * 9
      batch.add(stem, trunk, lift(p, 0.7), no, V(r, 1.4, r))
      batch.add(cone, cypress, lift(p, 0.9 + h / 2), no, V(1.05, h, 1.05))
      return
    }
    const h = 2.6 + size
    batch.add(stem, trunk, lift(p, h / 2), no, V(r, h, r))
    for (let i = 0; i < 4; i++)
      batch.add(
        crown,
        i % 2 ? olive : dark,
        lift(p, h + 0.7 + rng()).add(V(rng() * 2 - 1, 0, rng() * 2 - 1)),
        [rng() * 3, rng() * 3, 0],
        V(1.5 + rng() * 0.6, 1.1 + rng() * 0.4, 1.5 + rng() * 0.6),
      )
  }
  const beach = tr.surface === 'sand'
  for (const t of tr.trees) (beach ? palm : snow ? spruce : tree)(tr.point(t.d, t.x, -0.1), t.r, t.size)
  const walls = ['#f2d6a2', '#e8a77e', '#f3e7cf', '#d98b6b'].map((color) => {
    const map = texture(128, 128, (c) => {
      c.fillStyle = color
      c.fillRect(0, 0, 128, 128)
      for (let i = 0; i < 500; i++) {
        c.fillStyle = i % 2 ? '#ffffff14' : '#6b3b2212'
        c.fillRect(rng() * 128, rng() * 128, 9, 3)
      }
      for (const x of [18, 76])
        for (const y of [16, 74]) {
          c.fillStyle = '#4c6b62'
          c.fillRect(x - 7, y, 48, 34)
          c.fillStyle = '#2b3545'
          c.fillRect(x + 5, y, 24, 34)
          c.fillStyle = '#ffffff40'
          c.fillRect(x - 7, y + 35, 48, 3)
        }
    })
    return basic(0xffffff, { map })
  })
  const tiles = lit(snow ? 0xf4f8fd : 0xc2603a),
    stone = lit(0x9f8d7c)
  function house(p, q, w, h, d) {
    batch.box(walls[Math.floor(rng() * 4)], lift(p, h / 2), q, w, h, d)
    batch.add(roof, tiles, lift(p, h + 1.1), q, V(w * 0.98, 2.3, d * 0.98))
  }
  const free = (x, z, r) =>
    !tr.samples.some(({ p }, i) => i % 6 === 0 && (x - p.x) ** 2 + (z - p.z) ** 2 < r * r)
  // Hills on the horizon, never on top of the course.
  const xs = tr.samples.map(({ p }) => p.x),
    zs = tr.samples.map(({ p }) => p.z)
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    z0 = Math.min(...zs),
    z1 = Math.max(...zs)
  for (let i = 0; i < 90; i++) {
    const x = x0 - 420 + rng() * (x1 - x0 + 840),
      z = z0 - 420 + rng() * (z1 - z0 + 840),
      r = 60 + rng() * 95
    if (!free(x, z, r + 70)) continue
    batch.add(
      mound,
      hill,
      V(x, -9, z),
      [0, rng() * 6, 0],
      V(r, r * (0.24 + rng() * 0.3) * (snow ? 1.9 : 1), r),
    )
  }
  for (let d = 0; d < tr.length; d += beach ? 34 : 19)
    for (const s of [-1, 1]) {
      const q = tr.at(d).q
      if (tr.surface === 'stone') {
        // Terraces of the old town press right up to the harbour wall.
        const w = 12 + rng() * 5
        const p = tr.point(d, s * 19.5, -6)
        if (free(p.x, p.z, 16.5) && rng() > 0.12) {
          batch.box(stone, lift(p, 1), q, 15, 12, w + 3)
          house(lift(p, 6), q, 11.5, 6 + rng() * 9, w)
        }
        continue
      }
      if (beach) {
        const p = tr.point(d + 9, s * (17 + rng() * 2), 0)
        if (tr.trees.some((t) => Math.abs(tr.gap(t.d, d + 9)) < 7 && t.x * s > 0)) continue
        // Parasols stand behind the fence, well clear of the racing line.
        const behind = tr.point(d + 9, s * 23.4, -0.9)
        batch.add(stem, stone, lift(behind, 1.2), no, V(0.06, 2.6, 0.06))
        batch.add(
          cone,
          [tiles, foliage, walls[2]][Math.floor(rng() * 3)],
          lift(behind, 2.6),
          no,
          V(1.9, 0.8, 1.9),
        )
        if (rng() > 0.72 && free(p.x, p.z, 12)) house(tr.point(d, s * 29, -5), q, 7, 7, 6)
        continue
      }
      if (snow) {
        // Forest on the slopes and a few chalets.
        for (let k = 0; k < 3; k++) {
          const p = tr.point(d + rng() * 14, s * (25 + k * 6 + rng() * 4), -2.5 - k * 3.4)
          if (free(p.x, p.z, 23)) spruce(p, 0.4, 0.4 + rng())
        }
        const p = tr.point(d, s * 46, -14)
        if (rng() > 0.86 && free(p.x, p.z, 38)) house(p, q, 11, 9, 10)
        continue
      }
      // Rows of vines climbing the banks.
      for (let k = 0; k < 3; k++) {
        const x = 24 + k * 3.1
        batch.box(dark, tr.point(d, s * x, -1.4 - k * 1.9), q, 0.7, 1.5, 16.5)
      }
      if (rng() > 0.86) {
        const p = tr.point(d, s * 40, -12)
        if (free(p.x, p.z, 34)) house(p, q, 12, 9, 9)
      }
    }
}
