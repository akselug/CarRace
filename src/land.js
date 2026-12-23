import * as T from 'three'
import { V, clamp, mesh, mix, random } from './util.js'
import { grain, pebbles, ripples } from './matter.js'

export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
// Rolling ground without a grid: a few turned waves of noise.
function relief(seed) {
  const rng = random(seed),
    n = 64,
    v = Float32Array.from({ length: n * n }, rng)
  const at = (x, z) => {
    const i = Math.floor(x),
      j = Math.floor(z),
      f = x - i,
      g = z - j,
      a = f * f * (3 - 2 * f),
      b = g * g * (3 - 2 * g)
    const p = (k, l) => v[(l & (n - 1)) * n + (k & (n - 1))]
    return mix(mix(p(i, j), p(i + 1, j), a), mix(p(i, j + 1), p(i + 1, j + 1), a), b)
  }
  return {
    // Between 0 and 1, features about size metres wide.
    hills(x, z, size, octaves = 4) {
      let s = 0,
        w = 0.55,
        t = 0
      x /= size
      z /= size
      for (let o = 0; o < octaves; o++) {
        s += at(x, z) * w
        t += w
        w *= 0.46
        ;[x, z] = [x * 1.62 - z * 1.18 + 7.3, x * 1.18 + z * 1.62 + 3.1]
      }
      return s / t
    },
    // Sharp crests, as rock breaks.
    crags(x, z, size, octaves = 5) {
      let s = 0,
        w = 0.6,
        t = 0,
        k = 1
      x /= size
      z /= size
      for (let o = 0; o < octaves; o++) {
        const r = 1 - Math.abs(at(x, z) * 2 - 1)
        s += r * r * w * k
        t += w
        k = clamp(r * 1.5, 0.2, 1)
        w *= 0.5
        ;[x, z] = [x * 1.62 - z * 1.18 + 7.3, x * 1.18 + z * 1.62 + 3.1]
      }
      return s / t
    },
  }
}
export const soils = {
  // [lush, dry, bare earth, rock]
  coast: [0x4a5a2c, 0x8b7f4a, 0x9a8560, 0x9c9082],
  alpine: [0x33451f, 0x5c6a34, 0x6f6450, 0x77746e],
  beach: [0xb09a66, 0xcfb280, 0xdcc190, 0xa8957a],
  town: [0x55632f, 0x8f8550, 0xa28c68, 0xa89c8a],
  vines: [0x55692b, 0x8a8440, 0x8d6a45, 0x94866f],
  snow: [0xe4ebf2, 0xdfe7f0, 0xd3dde8, 0x6b6a6c],
}
// Ground cover chosen per pixel from height, slope and noise.
export function soil(kind, sea = -4) {
  const [a, b, c, d] = soils[kind].map((v) => new T.Color(v))
  const m = new T.MeshStandardMaterial({ roughness: 0.95, normalMap: pebbles(), map: grain() })
  m.customProgramCacheKey = () => `soil ${kind} ${sea}`
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      lush: { value: a },
      dry: { value: b },
      earth: { value: c },
      rock: { value: d },
    })
    s.vertexShader =
      'varying vec3 vSpot;varying vec3 vUpward;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vSpot=(modelMatrix*vec4(position,1.)).xyz;
        vUpward=normalize(mat3(modelMatrix)*normal);
        vNormalMapUv=vSpot.xz/3.1;`,
      )
    s.fragmentShader =
      'varying vec3 vSpot;varying vec3 vUpward;uniform vec3 lush,dry,earth,rock;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `vec3 g1=texture2D(map,vSpot.xz/173.).rgb,g2=texture2D(map,vSpot.xz/31.).rgb,g3=texture2D(map,vSpot.xz/4.7).rgb;
          float steep=1.-normalize(vUpward).y;
          float wild=g1.r*.55+g2.g*.45;
          vec3 ground=mix(lush,dry,smoothstep(.34,.66,wild));
          ground=mix(ground,earth,smoothstep(.56,.72,g2.r*.6+g3.g*.4)*${kind === 'snow' ? '.5' : '.75'});
          ground*=.62+.76*g3.b*(.6+.8*g2.b);
          vec3 cliff=texture2D(map,vec2(vSpot.x+vSpot.z,vSpot.y*2.6)/19.).rgb;
          float bare=smoothstep(${kind === 'snow' ? '.2,.34' : '.17,.32'},steep+(cliff.g-.5)*.16);
          ground=mix(ground,rock*(.45+1.1*cliff.r*(.55+.9*g3.b)),bare);
          ${kind === 'alpine' ? 'float white=smoothstep(62.,96.,vSpot.y+(g2.g-.5)*46.-steep*46.);ground=mix(ground,vec3(.86,.9,.95),white);' : ''}
          ${
            kind === 'snow'
              ? ''
              : `float shore=smoothstep(${(sea + 3.4).toFixed(1)},${(sea + 1.2).toFixed(1)},vSpot.y+(g2.g-.5)*1.6);
          ground=mix(ground,mix(vec3(.55,.45,.30),rock*.7,smoothstep(.12,.3,steep))*(.8+.4*g3.b),shore);
          ground*=1.-.5*smoothstep(${(sea + 0.5).toFixed(1)},${(sea + 0.1).toFixed(1)},vSpot.y);`
          }
          diffuseColor.rgb=ground;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#ifdef USE_NORMALMAP_TANGENTSPACE
          vec3 fine=texture2D(normalMap,vNormalMapUv).xyz*2.-1.;
          vec3 broad=texture2D(normalMap,vNormalMapUv*.137).xyz*2.-1.;
          vec3 bump=normalize(vec3(fine.xy*.6+broad.xy*(.5+bare*1.4),1.));
          normal=normalize(tbn*bump);
          #endif`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          ${kind === 'snow' ? 'roughnessFactor=mix(.62,.9,bare);' : `roughnessFactor=mix(.95,.35,smoothstep(${(sea + 0.7).toFixed(1)},${(sea + 0.2).toFixed(1)},vSpot.y));`}`,
        )
  }
  return m
}
// Ground that meets the road. wild(x, z, near) is the height the land would have
// by itself; near tells it the closest point of the course.
export class Land {
  constructor(
    scene,
    tr,
    { kind, wild, flat = 21, reach = 70, cell = 7, margin = 330, sink = 0.9, sea = -4 },
  ) {
    const pts = tr.samples
        .map(({ p }, d) => ({ x: p.x, z: p.z, y: p.y, d }))
        .filter((_, d) => d % 5 === 0 && !tr.bridges?.some(([a, b]) => d > a + 6 && d < b - 6)),
      xs = pts.map((p) => p.x),
      zs = pts.map((p) => p.z)
    this.noise = relief(700 + tr.id)
    this.x0 = Math.min(...xs) - margin
    this.z0 = Math.min(...zs) - margin
    this.cell = cell
    this.nx = Math.ceil((Math.max(...xs) + margin - this.x0) / cell) + 1
    this.nz = Math.ceil((Math.max(...zs) + margin - this.z0) / cell) + 1
    // Points of the course sorted into squares, so each vertex asks only a few.
    const S = 60,
      bins = new Map()
    for (const p of pts) {
      const k = Math.floor(p.x / S) + ',' + Math.floor(p.z / S)
      if (!bins.has(k)) bins.set(k, [])
      bins.get(k).push(p)
    }
    const coarse = pts.filter((_, i) => i % 8 === 0)
    const nearest = (x, z) => {
      let best = null,
        d2 = 1e12,
        low = 1e9
      const i = Math.floor(x / S),
        j = Math.floor(z / S)
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (const p of bins.get(i + a + ',' + (j + b)) || []) {
            const q = (p.x - x) ** 2 + (p.z - z) ** 2
            if (q < (flat + 4) ** 2) low = Math.min(low, p.y)
            if (q < d2) {
              d2 = q
              best = p
            }
          }
      if (!best)
        for (const p of coarse) {
          const q = (p.x - x) ** 2 + (p.z - z) ** 2
          if (q < d2) {
            d2 = q
            best = p
          }
        }
      const a = tr.heading(best.d),
        dx = x - best.x,
        dz = z - best.z
      return {
        d: best.d,
        y: low < 1e8 ? Math.min(low, best.y) : best.y,
        dist: Math.sqrt(d2),
        side: Math.sign(dx * Math.cos(a) + dz * Math.sin(a)) || 1,
        ahead: dx * Math.sin(a) - dz * Math.cos(a),
      }
    }
    const { nx, nz, x0, z0 } = this
    const h = (this.h = new Float32Array(nx * nz)),
      pos = new Float32Array(nx * nz * 3)
    for (let j = 0, i = 0; j < nz; j++)
      for (let k = 0; k < nx; k++, i++) {
        const x = x0 + k * cell,
          z = z0 + j * cell,
          near = nearest(x, z)
        const t = smooth(flat, flat + reach, near.dist)
        let y = wild(x, z, near, this.noise)
        y = t ? mix(near.y - sink, y, t) : near.y - sink
        h[i] = y
        pos.set([x, y, z], i * 3)
      }
    const idx = []
    for (let j = 0; j < nz - 1; j++)
      for (let k = 0; k < nx - 1; k++) {
        const a = j * nx + k,
          b = a + nx
        // Nothing is seen of the sea bed.
        if (Math.max(h[a], h[a + 1], h[b], h[b + 1]) < sea - 1.5) continue
        idx.push(a, b, a + 1, a + 1, b, b + 1)
      }
    this.material = soil(kind, sea)
    // Squares of ground, so that only what is in view gets drawn.
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(pos, 3))
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array(nx * nz * 2), 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    const tiles = new Map(),
      size = Math.ceil(210 / cell)
    for (let i = 0; i < idx.length; i += 6) {
      const k = Math.floor((idx[i] % nx) / size) + ',' + Math.floor(Math.floor(idx[i] / nx) / size)
      if (!tiles.has(k)) tiles.set(k, [])
      tiles.get(k).push(...idx.slice(i, i + 6))
    }
    for (const list of tiles.values()) {
      const part = new T.BufferGeometry()
      for (const n of ['position', 'normal', 'uv']) part.setAttribute(n, g.attributes[n])
      part.setIndex(list)
      const v = V(),
        box = new T.Box3()
      for (const i of list) box.expandByPoint(v.fromArray(pos, i * 3))
      part.boundingSphere = box.getBoundingSphere(new T.Sphere())
      const o = mesh(scene, part, this.material)
      o.receiveShadow = true
      o.matrixAutoUpdate = false
    }
  }
  // Height of the ground as drawn.
  at(x, z) {
    const { nx, nz, cell } = this,
      u = clamp((x - this.x0) / cell, 0, nx - 1.001),
      v = clamp((z - this.z0) / cell, 0, nz - 1.001),
      i = Math.floor(u),
      j = Math.floor(v),
      f = u - i,
      g = v - j,
      a = j * nx + i,
      { h } = this
    return f + g < 1
      ? h[a] + (h[a + 1] - h[a]) * f + (h[a + nx] - h[a]) * g
      : h[a + nx + 1] + (h[a + nx] - h[a + nx + 1]) * (1 - f) + (h[a + 1] - h[a + nx + 1]) * (1 - g)
  }
  slope(x, z) {
    const e = 5
    return Math.hypot(this.at(x + e, z) - this.at(x - e, z), this.at(x, z + e) - this.at(x, z - e)) / (2 * e)
  }
}
// Open water. Two trains of ripples cross each other, swell bends the mirror.
export function sea(scene, { deep = 0x0a2f3a, shallow = 0x1b6a70, y = -4, calm = 1 } = {}) {
  const m = new T.MeshStandardMaterial({ color: deep, roughness: 0.09, normalMap: ripples() })
  const time = { value: 0 },
    turquoise = { value: new T.Color(shallow) }
  m.customProgramCacheKey = () => 'sea ' + calm
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { time, turquoise })
    s.vertexShader =
      'varying vec3 vSpot;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\nvSpot=(modelMatrix*vec4(position,1.)).xyz;',
      )
    s.fragmentShader =
      'varying vec3 vSpot;uniform float time;uniform vec3 turquoise;float seaFar;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `seaFar=length(vSpot-cameraPosition);
          float patchy=texture2D(normalMap,vSpot.xz/410.).r;
          float steepView=max(0.,normalize(cameraPosition-vSpot).y);
          diffuseColor.rgb=mix(diffuseColor.rgb,turquoise,clamp(.12+(patchy-.5)*1.2+steepView*.8,0.,.8));`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor=mix(roughness,.26,smoothstep(60.,900.,seaFar));',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `vec2 w=vSpot.xz;
          vec3 r1=texture2D(normalMap,w/7.3+time*vec2(.021,.013)).xyz*2.-1.;
          vec3 r2=texture2D(normalMap,w/19.7-time*vec2(.009,.014)).xyz*2.-1.;
          vec3 r3=texture2D(normalMap,w/83.+time*vec2(.004,-.003)).xyz*2.-1.;
          float flatter=${(0.3 * calm).toFixed(3)}/(1.+seaFar*.006);
          vec2 tilt=(r1.xy*.5+r2.xy*.8+r3.xy*.7)*flatter;
          // Far waves show the eye their near side, which mirrors higher, bluer sky.
          vec2 near_=normalize(cameraPosition.xz-vSpot.xz)*.24*smoothstep(15.,420.,seaFar);
          normal=normalize((viewMatrix*vec4(normalize(vec3(tilt.x+near_.x,1.,tilt.y+near_.y)),0.)).xyz);`,
        )
  }
  const o = mesh(scene, new T.PlaneGeometry(5200, 5200).rotateX(-Math.PI / 2), m, 250, y, 0)
  o.receiveShadow = true
  return (t) => (time.value = t)
}
