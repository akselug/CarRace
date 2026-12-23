import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, lit, random, texture } from './util.js'

// Trees are clouds of small cards with painted leaves. The light treats each
// crown as one round body, which is how foliage looks from a moving car.
const cutout = (m) => {
  // Mipmaps thin out the leaves; keep the coverage of the crown at a distance.
  const t = m.map
  t.anisotropy = 4
  t.wrapS = t.wrapT = T.ClampToEdgeWrapping
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying float vShade;varying float vKin;attribute float shade;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vShade=shade;vKin=.5;
        #ifdef USE_INSTANCING
        vKin=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9898,78.233)))*43758.5453);
        #endif`,
      )
    s.fragmentShader =
      'varying float vShade;varying float vKin;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          diffuseColor.a*=1.+max(0.,log2(length(fwidth(vMapUv))*180.))*.17;
          diffuseColor.rgb*=mix(vec3(.82,.9,.78),vec3(1.2,1.08,.95),vKin)*(.3+.7*vShade);`,
        )
        // Both faces of a leaf take the light of the crown.
        .replace(
          '#include <normal_fragment_begin>',
          `vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;float faceDirection=1.;`,
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS>0
          // Sun shining through the leaves towards the eye.
          float through=pow(max(0.,dot(-geometryViewDir,directionalLights[0].direction)),3.);
          reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*vec3(.9,1.,.35)*(.03+through*.22)*vShade;
          #endif`,
        )
  }
  return m
}
const painted = (w, h, draw) => {
  const t = texture(w, h, draw)
  t.generateMipmaps = true
  return t
}
function sprig(rng, tones, { n = 70, long = 17, wide = 8, spread = 0.47 } = {}) {
  return painted(256, 256, (c) => {
    c.clearRect(0, 0, 256, 256)
    // Colour under the holes, so edges do not turn black.
    for (let k = 0; k < n; k++) {
      const a = rng() * 7,
        r = Math.sqrt(rng()) * 256 * spread * 0.9
      const x = 128 + Math.cos(a) * r,
        y = 128 + Math.sin(a) * r
      c.save()
      c.translate(x, y)
      c.rotate(a + (rng() - 0.5) * 2)
      c.fillStyle = tones[Math.floor(rng() * tones.length)]
      c.beginPath()
      const l = long * (0.7 + rng() * 0.7),
        w = wide * (0.7 + rng() * 0.6)
      c.moveTo(-l, 0)
      c.quadraticCurveTo(0, -w, l, 0)
      c.quadraticCurveTo(0, w, -l, 0)
      c.fill()
      c.strokeStyle = '#00000022'
      c.lineWidth = 1
      c.beginPath()
      c.moveTo(-l, 0)
      c.lineTo(l, 0)
      c.stroke()
      c.restore()
    }
  })
}
// One card: corner points, a rounded normal and how deep inside the crown it is.
function cards(list) {
  const pos = [],
    nor = [],
    uv = [],
    sh = [],
    idx = []
  for (const { at, right, up, out, shade } of list) {
    const n = pos.length / 3
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      pos.push(at.x + right.x * a + up.x * b, at.y + right.y * a + up.y * b, at.z + right.z * a + up.z * b)
      nor.push(out.x, out.y, out.z)
      uv.push((a + 1) / 2, (b + 1) / 2)
      sh.push(shade)
    }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('shade', new T.Float32BufferAttribute(sh, 1))
  g.setIndex(idx)
  return g
}
// lobes: [x, y, z, radius] of the round masses of a crown.
function crown(rng, lobes, count, size, squash = 0.85) {
  const list = []
  const total = lobes.reduce((s, l) => s + l[3] ** 2, 0)
  const y0 = Math.min(...lobes.map((l) => l[1] - l[3])),
    y1 = Math.max(...lobes.map((l) => l[1] + l[3]))
  for (const [x, y, z, r] of lobes) {
    const n = Math.round((count * r * r) / total)
    for (let i = 0; i < n; i++) {
      const h = 1 - (2 * (i + 0.5)) / n,
        a = i * 2.39996 + rng()
      const out = V(Math.cos(a) * Math.sqrt(1 - h * h), h, Math.sin(a) * Math.sqrt(1 - h * h))
      const deep = 0.72 + rng() * 0.3
      const at = V(x, y, z).addScaledVector(V(out.x, out.y * squash, out.z), r * deep)
      const turn = V(rng() - 0.5, rng() - 0.5, rng() - 0.5)
        .multiplyScalar(1.5)
        .add(out)
        .normalize()
      const right = V(0, 1, 0).cross(turn).normalize(),
        up = turn.clone().cross(right)
      const s = size * (0.75 + rng() * 0.5)
      const spin = rng() * 7
      const r2 = right.clone().multiplyScalar(Math.cos(spin)).addScaledVector(up, Math.sin(spin)),
        u2 = up.clone().multiplyScalar(Math.cos(spin)).addScaledVector(right, -Math.sin(spin))
      const height = (at.y - y0) / (y1 - y0)
      list.push({
        at,
        right: r2.multiplyScalar(s),
        up: u2.multiplyScalar(s),
        out: out
          .clone()
          .add(V(0, 0.35, 0))
          .normalize(),
        shade: Math.min(1, 0.32 + 0.55 * height + 0.35 * (deep - 0.72)),
      })
    }
  }
  return cards(list)
}
const bark = (rng) => {
  const t = painted(128, 256, (c) => {
    c.fillStyle = '#8d8478'
    c.fillRect(0, 0, 128, 256)
    for (let i = 0; i < 900; i++) {
      c.fillStyle = ['#5c524755', '#b3a89a44', '#3b342e55'][i % 3]
      c.fillRect(rng() * 128, rng() * 256, 1 + rng() * 3, 6 + rng() * 34)
    }
  })
  t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
function limbs(list, sides = 7) {
  const parts = list.map(([a, b, r1, r2]) => {
    const g = new T.CylinderGeometry(r2, r1, a.distanceTo(b), sides, 1, true)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()))
    const m = a.clone().lerp(b, 0.5)
    return g.translate(m.x, m.y, m.z)
  })
  return mergeGeometries(parts)
}
let kit
// Every kind is a list of [geometry, material] of unit size, drawn together.
export function flora() {
  if (kit) return kit
  const rng = random(2024)
  const wood = lit(0x6d6254, { map: bark(rng), roughness: 0.95 })
  const leaf = (tones, shape, color = 0xffffff) =>
    cutout(
      lit(color, { map: sprig(rng, tones, shape), alphaTest: 0.42, side: T.DoubleSide, roughness: 0.72 }),
    )
  const oakLeaf = leaf(['#4f6a2a', '#5d7a32', '#3f5722', '#6f8a3e'], { n: 90, long: 15, wide: 11 })
  const oliveLeaf = leaf(['#7d8a62', '#6c7a52', '#94a07a', '#58663f'], { n: 110, long: 15, wide: 5 })
  const cypressLeaf = leaf(['#2f4526', '#263a1f', '#3a5230', '#1f3019'], { n: 150, long: 15, wide: 5 })
  const shrubLeaf = leaf(['#6b7440', '#7c7f48', '#565f33', '#8d8650'], { n: 110, long: 13, wide: 6 })
  const blossom = leaf(['#c2589a', '#d676ae', '#a94383', '#e196c3'], { n: 120, long: 9, wide: 9 })
  const vineLeaf = leaf(['#5e7a2d', '#6f8b36', '#4d6625', '#8b9a43'], { n: 80, long: 14, wide: 13 })
  // Needles hang from a branch: a card seen from above.
  const needle = (tones, white) =>
    cutout(
      lit(0xffffff, {
        map: painted(256, 256, (c) => {
          c.clearRect(0, 0, 256, 256)
          for (let i = 0; i < 430; i++) {
            const u = rng(),
              x = 10 + u * 236,
              side = rng() < 0.5 ? -1 : 1,
              l = (1 - u * 0.72) * 104 * (0.55 + rng() * 0.45)
            c.strokeStyle = tones[Math.floor(rng() * tones.length)]
            c.lineWidth = 2.2
            c.beginPath()
            c.moveTo(x, 128)
            c.lineTo(Math.min(250, x + l * 0.55), 128 + side * l)
            c.stroke()
            if (white && rng() < 0.62) {
              c.strokeStyle = '#eef4fb'
              c.lineWidth = 3.4
              c.beginPath()
              c.moveTo(x + l * 0.1, 128 + side * l * 0.18)
              c.lineTo(Math.min(250, x + l * 0.5), 128 + side * l * 0.9)
              c.stroke()
            }
          }
        }),
        alphaTest: 0.4,
        side: T.DoubleSide,
        roughness: 0.8,
      }),
    )
  const firLeaf = needle(['#2c4327', '#38522f', '#22361f', '#456038'], false),
    snowLeaf = needle(['#2a3d2c', '#3a5239', '#cfdbe6', '#dfe8f1'], true)
  const frond = cutout(
    lit(0xffffff, {
      map: painted(512, 128, (c) => {
        c.clearRect(0, 0, 512, 128)
        c.strokeStyle = '#8f8a4c'
        c.lineWidth = 4
        c.beginPath()
        c.moveTo(0, 64)
        c.lineTo(455, 64)
        c.stroke()
        for (let i = 0; i < 128; i++)
          for (const s of [-1, 1]) {
            const x = i * 3.8,
              l = 62 * Math.sin(Math.min(1, (i + 6) / 100) * Math.PI) ** 0.5
            c.strokeStyle = ['#5b7434', '#6d8640', '#495f29', '#80934c'][Math.floor(rng() * 4)]
            c.lineWidth = 2.6
            c.beginPath()
            c.moveTo(x, 64)
            c.quadraticCurveTo(x + 14, 64 + s * l * 0.5, x + 24 + rng() * 6, 64 + s * l)
            c.stroke()
          }
      }),
      alphaTest: 0.36,
      side: T.DoubleSide,
      roughness: 0.6,
    }),
  )
  const oak = (count, seed) => {
    const r = random(seed),
      lobes = [[0, 4.6, 0, 1.9]]
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + r()
      lobes.push([Math.cos(a) * 1.6, 3.6 + r() * 1.3, Math.sin(a) * 1.6, 1.15 + r() * 0.5])
    }
    const forks = lobes.slice(1).map(([x, y, z]) => [V(0, 2, 0), V(x * 0.7, y - 0.3, z * 0.7), 0.13, 0.05])
    return [
      [crown(r, lobes, count, 0.78), oakLeaf],
      [limbs([[V(0, -0.4, 0), V(0.05, 2.3, 0), 0.24, 0.16], ...forks]), wood],
    ]
  }
  const spire = (n, seed, material) => {
    const r = random(seed),
      list = []
    for (let i = 0; i < n; i++) {
      const u = i / n,
        y = 0.9 + u * 8.6,
        a = i * 2.39996,
        long = (1 - u) ** 0.86 * 2.15 + 0.28
      const dir = V(Math.cos(a), -0.24 + u * 0.3 + (r() - 0.5) * 0.12, Math.sin(a)).normalize()
      const side = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(long * 0.42)
      list.push({
        at: V(0, y, 0).addScaledVector(dir, long * 0.5),
        right: dir.clone().multiplyScalar(long * 0.5),
        up: side,
        out: V(dir.x * 0.8, 0.75, dir.z * 0.8).normalize(),
        shade: 0.5 + u * 0.5,
      })
      // A hanging twin gives the branch body when seen from the side.
      if (i % 2 === 0)
        list.push({
          at: V(0, y - long * 0.1, 0).addScaledVector(dir, long * 0.5),
          right: dir.clone().multiplyScalar(long * 0.48),
          up: V(0, long * 0.3, 0),
          out: V(dir.x, 0.35, dir.z).normalize(),
          shade: 0.42 + u * 0.5,
        })
    }
    return [
      [cards(list), material],
      [limbs([[V(0, -0.4, 0), V(0, 8.6, 0), 0.17, 0.03]]), wood],
    ]
  }
  const palmTree = (n) => {
    const parts = []
    const r = random(77)
    for (let k = 0; k < n; k++) {
      const a = k * 2.39996,
        lift = 0.95 - (k / n) * 1.55 + r() * 0.15,
        long = 2.5 + r() * 0.5
      const seg = 6,
        pos = [],
        nor = [],
        uv = [],
        sh = [],
        idx = []
      for (let i = 0; i <= seg; i++) {
        const u = i / seg,
          x = long * (u - 0.16 * u * u),
          y = lift * u * 1.7 - 2.3 * u * u * (0.44 + 0.2 * (k / n))
        for (const s of [-1, 1]) {
          const w = 0.46,
            droop = 0.2
          const p = V(x, y - droop, s * w).applyAxisAngle(V(0, 1, 0), a)
          const q = V(-0.2 + u * 0.5, 0.9, s * 0.4)
            .normalize()
            .applyAxisAngle(V(0, 1, 0), a)
          pos.push(p.x, p.y, p.z)
          nor.push(q.x, q.y, q.z)
          uv.push(u, (s + 1) / 2)
          sh.push(0.55 + 0.45 * (1 - k / n))
        }
        // The mid rib is higher than the tips of the leaflets.
        const p = V(x, y, 0).applyAxisAngle(V(0, 1, 0), a)
        pos.push(p.x, p.y, p.z)
        nor.push(0, 1, 0)
        uv.push(u, 0.5)
        sh.push(0.55 + 0.45 * (1 - k / n))
        if (i) {
          const c = i * 3,
            b = c - 3
          idx.push(b, c, b + 2, c, c + 2, b + 2, b + 2, c + 2, b + 1, c + 2, c + 1, b + 1)
        }
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      g.setAttribute('shade', new T.Float32BufferAttribute(sh, 1))
      g.setIndex(idx)
      parts.push(g)
    }
    return mergeGeometries(parts)
  }
  const ball = (count, size, lobes, material, seed) => [[crown(random(seed), lobes, count, size), material]]
  const stem = limbs([[V(0, 0, 0), V(0, 1, 0), 1, 0.72]], 10)
  kit = {
    oak: oak(150, 3),
    oakFar: oak(38, 4).map(([g, m], i) => (i ? [g, m] : [crown(random(5), [[0, 4.3, 0, 2.5]], 34, 1.25), m])),
    olive: [
      [
        crown(
          random(9),
          [
            [0.3, 3.1, 0.2, 1.3],
            [-0.9, 2.8, 0.5, 1.0],
            [0.6, 2.7, -0.9, 1.0],
          ],
          110,
          0.62,
        ),
        oliveLeaf,
      ],
      [
        limbs([
          [V(0, -0.3, 0), V(0.15, 1.3, 0), 0.26, 0.2],
          [V(0.1, 1.2, 0), V(-0.7, 2.5, 0.4), 0.15, 0.06],
          [V(0.1, 1.2, 0), V(0.6, 2.6, -0.5), 0.15, 0.06],
        ]),
        wood,
      ],
    ],
    cypress: [
      [
        crown(
          random(13),
          [
            [0, 1.5, 0, 0.72],
            [0, 2.7, 0, 0.8],
            [0, 4, 0, 0.74],
            [0, 5.3, 0, 0.62],
            [0, 6.5, 0, 0.46],
            [0, 7.5, 0, 0.28],
          ],
          120,
          0.52,
          1.25,
        ),
        cypressLeaf,
      ],
      [limbs([[V(0, -0.3, 0), V(0, 1.4, 0), 0.14, 0.12]]), wood],
    ],
    pine: [
      // Umbrella pine
      [
        crown(
          random(15),
          [
            [0, 6.4, 0, 1.9],
            [1.5, 6.1, 0.6, 1.4],
            [-1.4, 6.0, 0.7, 1.4],
            [0.2, 6.0, -1.5, 1.4],
          ],
          120,
          0.75,
          0.42,
        ),
        cypressLeaf,
      ],
      [
        limbs([
          [V(0, -0.3, 0), V(0.2, 5, 0), 0.24, 0.15],
          [V(0.2, 4.8, 0), V(1.2, 6, 0.4), 0.1, 0.05],
          [V(0.2, 4.8, 0), V(-1.1, 5.9, 0.4), 0.1, 0.05],
        ]),
        wood,
      ],
    ],
    fir: spire(110, 21, firLeaf),
    firFar: spire(48, 22, firLeaf),
    firSnow: spire(110, 23, snowLeaf),
    firSnowFar: spire(48, 24, snowLeaf),
    palm: [[palmTree(22), frond]],
    stem: [[stem, wood]],
    shrub: ball(
      26,
      0.42,
      [
        [0, 0.35, 0, 0.7],
        [0.5, 0.3, 0.3, 0.45],
      ],
      shrubLeaf,
      31,
    ),
    bush: ball(40, 0.5, [[0, 0.7, 0, 0.95]], oakLeaf, 33),
    judas: [
      [
        crown(
          random(35),
          [
            [0, 3.4, 0, 1.4],
            [1, 3, 0.5, 1],
            [-0.9, 3.1, -0.5, 1],
          ],
          110,
          0.62,
        ),
        blossom,
      ],
      [
        limbs([
          [V(0, -0.3, 0), V(0, 1.8, 0), 0.16, 0.1],
          [V(0, 1.6, 0), V(0.9, 2.8, 0.4), 0.08, 0.04],
          [V(0, 1.6, 0), V(-0.8, 2.9, -0.4), 0.08, 0.04],
        ]),
        wood,
      ],
    ],
    // Two metres of a row of vines on their wires.
    vine: ball(
      26,
      0.42,
      [
        [0, 0.9, -0.5, 0.55],
        [0, 0.95, 0.5, 0.55],
        [0, 0.9, 0, 0.5],
      ],
      vineLeaf,
      41,
    ),
  }
  return kit
}
// Puts a plant into the batch. size scales it, turn is its compass direction.
export function plant(batch, kind, p, size = 1, turn = 0, stretch = 1) {
  for (const [g, m] of flora()[kind]) batch.add(g, m, p, [0, turn, 0], V(size, size * stretch, size))
}
export function palm(batch, rng, p, h = 7) {
  const bend = rng() * 0.16 - 0.08,
    kit_ = flora()
  const [stem, wood] = kit_.stem[0]
  batch.add(stem, wood, p, [0, 0, bend], V(0.19, h, 0.19))
  const top = p.clone().add(V(-Math.sin(bend) * h, Math.cos(bend) * h, 0)),
    s = 0.95 + rng() * 0.35
  for (const [g, m] of kit_.palm) batch.add(g, m, top, [0, rng() * 7, 0], V(s, s, s))
}
