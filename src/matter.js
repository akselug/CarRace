import * as T from 'three'
import { random } from './util.js'

// Surfaces made of numbers: every texture in the game is worked out here, with
// the bumps and the gloss that belong to its colours.

// Smooth noise that repeats after n points, between 0 and 1.
export function clouds(n, cells, octaves, seed, fall = 0.5) {
  const out = new Float32Array(n * n)
  let sum = 0,
    weight = 1
  for (let o = 0; o < octaves; o++) {
    const c = cells << o,
      rng = random(seed + o * 977),
      grid = Float32Array.from({ length: c * c }, rng)
    for (let y = 0; y < n; y++) {
      const v = (y / n) * c,
        j = Math.floor(v),
        fv = v - j,
        b = fv * fv * (3 - 2 * fv),
        r0 = (j % c) * c,
        r1 = ((j + 1) % c) * c
      for (let x = 0; x < n; x++) {
        const u = (x / n) * c,
          i = Math.floor(u),
          fu = u - i,
          a = fu * fu * (3 - 2 * fu),
          i1 = (i + 1) % c
        const top = grid[r0 + i] + (grid[r0 + i1] - grid[r0 + i]) * a,
          low = grid[r1 + i] + (grid[r1 + i1] - grid[r1 + i]) * a
        out[y * n + x] += (top + (low - top) * b) * weight
      }
    }
    sum += weight
    weight *= fall
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum
  return out
}
function finish(t, color) {
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  if (color) t.colorSpace = T.SRGBColorSpace
  t.needsUpdate = true
  return t
}
// fill(i, x, y) returns up to four channels between 0 and 255.
export function pixels(n, fill, color = false) {
  const data = new Uint8Array(n * n * 4)
  for (let y = 0, i = 0; y < n; y++)
    for (let x = 0; x < n; x++, i++) {
      const c = fill(i, x, y)
      data[i * 4] = c[0]
      data[i * 4 + 1] = c[1]
      data[i * 4 + 2] = c[2]
      data[i * 4 + 3] = c[3] ?? 255
    }
  return finish(new T.DataTexture(data, n, n), color)
}
export function bumps(height, n, strength) {
  return pixels(n, (i, x, y) => {
    const l = height[y * n + ((x + n - 1) % n)],
      r = height[y * n + ((x + 1) % n)],
      d = height[((y + n - 1) % n) * n + x],
      u = height[((y + 1) % n) * n + x]
    const a = (l - r) * strength,
      b = (d - u) * strength,
      k = 127.5 / Math.hypot(a, b, 1)
    return [127.5 + a * k, 127.5 + b * k, 127.5 + k]
  })
}
const once = (make) => {
  let held
  return () => (held ??= make())
}
// Three independent noises in one picture, plus their slope for lighting.
export const grain = once(() => {
  const n = 512
  const a = clouds(n, 4, 6, 11, 0.55),
    b = clouds(n, 8, 6, 23, 0.6),
    c = clouds(n, 32, 4, 37, 0.7)
  const wide = (v) => Math.max(0, Math.min(255, (v - 0.5) * 420 + 127))
  return pixels(n, (i) => [wide(a[i]), wide(b[i]), wide(c[i])])
})
export const pebbles = once(() => {
  const n = 512,
    a = clouds(n, 16, 5, 71, 0.75)
  return bumps(a, n, 9)
})
// Rolled asphalt: stones of different greys in dark binder.
export const asphalt = once(() => {
  const n = 512,
    rng = random(428),
    h = clouds(n, 64, 3, 5, 0.8),
    tone = new Float32Array(n * n).fill(0.4)
  for (let k = 0; k < 15000; k++) {
    const x = rng() * n,
      y = rng() * n,
      r = 1 + rng() * 2.1,
      t = 0.3 + rng() * 0.5,
      top = 0.55 + rng() * 0.45
    for (let j = -3; j <= 3; j++)
      for (let i = -3; i <= 3; i++) {
        const d = Math.hypot(i, j * (0.8 + (k % 5) * 0.1)) / r
        if (d >= 1) continue
        const at = ((Math.floor(y + j) + n) % n) * n + ((Math.floor(x + i) + n) % n)
        const v = top * (1 - d * d * 0.5)
        if (v > h[at]) {
          h[at] = v
          tone[at] = t
        }
      }
  }
  return {
    map: pixels(
      n,
      (i) => {
        const v = 78 + tone[i] * 74 + (h[i] - 0.5) * 34
        return [v, v * 0.985, v * 0.965]
      },
      true,
    ),
    normalMap: bumps(h, n, 1.7),
  }
})
export const concrete = once(() => {
  const n = 512,
    a = clouds(n, 4, 7, 301, 0.62),
    rng = random(5)
  const h = a.map((v) => v * 0.6)
  for (let k = 0; k < 900; k++) {
    const x = Math.floor(rng() * n),
      y = Math.floor(rng() * n),
      r = 1 + Math.floor(rng() * 3)
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++)
        if (i * i + j * j <= r * r) h[((y + j + n) % n) * n + ((x + i + n) % n)] -= 0.16
  }
  return {
    map: pixels(
      n,
      (i) => {
        const v = 150 + (h[i] - 0.3) * 150
        return [v, v * 0.985, v * 0.95]
      },
      true,
    ),
    normalMap: bumps(h, n, 2.4),
  }
})
// Stones laid by hand, each with its own height, tilt and colour.
export const cobbles = once(() => {
  const n = 1024,
    rows = 16,
    cols = 12,
    rng = random(99),
    rough = clouds(n, 32, 4, 9, 0.7)
  const stones = Array.from({ length: rows * cols }, () => [rng(), rng(), rng(), rng()])
  const h = new Float32Array(n * n),
    tone = new Float32Array(n * n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      const wave = (rough[i] - 0.5) * 9
      const v = ((y + wave + n) / n) * rows,
        j = Math.floor(v) % rows
      const u = ((x + wave) / n) * cols + (j % 2) * 0.5 + cols,
        k = Math.floor(u) % cols
      const s = stones[j * cols + k],
        a = (u % 1) - 0.5,
        b = (v % 1) - 0.5
      const edge = Math.max(
        (Math.abs(a) - 0.4) * 1.2 + 0.4,
        (Math.abs(b) - 0.4) * 1 + 0.4,
        Math.hypot(a, b) * 0.76,
      )
      const dome = Math.max(0, Math.min(1, (0.475 - edge) / 0.1))
      h[i] = dome * (0.7 + s[0] * 0.22 + a * (s[1] - 0.5) * 0.4) + rough[i] * 0.2
      tone[i] = dome * (0.62 + s[2] * 0.42) + (1 - dome) * 0.3
    }
  return {
    map: pixels(
      n,
      (i) => {
        const v = 158 * tone[i] * (0.76 + rough[i] * 0.5)
        return [v * 1.02, v * 0.97, v * 0.9]
      },
      true,
    ),
    normalMap: bumps(h, n, 5),
  }
})
// Gravel, packed sand and packed snow share one relief.
export const loose = once(() => {
  const n = 512,
    a = clouds(n, 8, 7, 641, 0.7),
    rng = random(8),
    h = a.slice()
  for (let k = 0; k < 2600; k++) {
    const x = rng() * n,
      y = rng() * n,
      r = 1 + rng() ** 3 * 4.4,
      m = Math.ceil(r)
    for (let j = -m; j <= m; j++)
      for (let i = -m; i <= m; i++) {
        const d = Math.hypot(i, j) / r
        if (d < 1) {
          const at = ((Math.floor(y + j) + n) % n) * n + ((Math.floor(x + i) + n) % n)
          h[at] = Math.max(h[at], 0.5 + 0.4 * Math.sqrt(1 - d * d))
        }
      }
  }
  return {
    map: pixels(n, (i) => {
      const v = 128 + (h[i] - 0.5) * 170
      return [v, v, v]
    }),
    normalMap: bumps(h, n, 3),
  }
})
export const ripples = once(() => {
  const n = 512,
    a = clouds(n, 8, 5, 777, 0.62)
  return bumps(a, n, 11)
})

// A wall is painted once and kept as colour, relief, gloss and light.
export class Plate {
  constructor(size, bay, wall, { rough = 0.85, night = false } = {}) {
    this.n = size
    this.layers = ['map', 'height', 'orm', 'glow'].map(() => {
      const c = document.createElement('canvas')
      c.width = c.height = size
      return c.getContext('2d', { willReadFrequently: true })
    })
    this.bay = bay
    this.night = night
    this.rect(0, 0, size, size, { color: wall, depth: 0.5, rough })
  }
  rect(x, y, w, h, { color, depth, rough, metal = 0, glow } = {}) {
    const [map, height, orm, light] = this.layers
    if (color) {
      map.fillStyle = color
      map.fillRect(x, y, w, h)
    }
    if (depth !== undefined) {
      const v = Math.round(depth * 255)
      height.fillStyle = `rgb(${v},${v},${v})`
      height.fillRect(x, y, w, h)
    }
    if (rough !== undefined) {
      orm.fillStyle = `rgb(255,${Math.round(rough * 255)},${Math.round(metal * 255)})`
      orm.fillRect(x, y, w, h)
    }
    if (glow || color) {
      light.fillStyle = glow || '#000'
      light.fillRect(x, y, w, h)
    }
    if (glow) {
      // A room is brightest under its ceiling lamp and dark near the floor.
      const g = light.createLinearGradient(0, y, 0, y + h)
      g.addColorStop(0, '#00000040')
      g.addColorStop(0.18, '#00000000')
      g.addColorStop(1, '#000000d8')
      light.fillStyle = g
      light.fillRect(x, y, w, h)
      light.fillStyle = '#00000088'
      if (w > 12) light.fillRect(x + w * ((x * 0.37 + y * 0.11) % 0.7), y + h * 0.45, w * 0.28, h * 0.55)
    }
  }
  // Weathering: stains run down, colours vary.
  age(amount, seed) {
    const { n } = this,
      ctx = this.layers[0],
      img = ctx.getImageData(0, 0, n, n),
      a = clouds(n, 4, 6, seed, 0.6),
      rng = random(seed),
      streak = Float32Array.from({ length: n }, rng)
    for (let x = 0; x < n; x++) streak[x] = (streak[x] + streak[(x + 1) % n] + streak[(x + 2) % n]) / 3
    for (let i = 0; i < n * n; i++) {
      const k = 1 + ((a[i] - 0.5) * 1.5 + (streak[i % n] - 0.5) * 0.5) * amount
      for (let c = 0; c < 3; c++) img.data[i * 4 + c] *= k
    }
    ctx.putImageData(img, 0, 0)
    return this
  }
  // bay is [metres wide, metres high, bays across, storeys] of the picture.
  material(props = {}) {
    const { n } = this,
      raw = this.layers[1].getImageData(0, 0, n, n).data,
      h = new Float32Array(n * n)
    // Canvas rows run downwards, texture rows upwards.
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) h[(n - 1 - y) * n + x] = raw[(y * n + x) * 4] / 255
    const picture = (ctx, color) => finish(new T.CanvasTexture(ctx.canvas), color)
    const orm = picture(this.layers[2])
    const m = new T.MeshStandardMaterial({
      map: picture(this.layers[0], true),
      normalMap: bumps(h, n, 2.6),
      roughnessMap: orm,
      metalnessMap: orm,
      metalness: 1,
      ...props,
    })
    if (this.night) {
      m.emissiveMap = picture(this.layers[3], true)
      m.emissive.setScalar(1)
    }
    return tiled(m, this.bay)
  }
}
// Boxes of any size carry whole windows: the picture repeats by true metres.
// Flat tops get a plain roof instead.
export function tiled(m, [w, h, across, storeys]) {
  // three.js knows shaders by the text of onBeforeCompile alone, so numbers
  // that are written into one have to be part of its name.
  m.customProgramCacheKey = () => `tiled ${[w, h, across, storeys]}`
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying float vRoof;varying vec2 vLot;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vec3 dim=vec3(1.);
        #ifdef USE_INSTANCING
        dim=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vLot=instanceMatrix[3].xz;
        #endif
        vRoof=step(.5,abs(normal.y));
        vec2 face=abs(normal.x)>.5?dim.zy:dim.xy;
        vec2 many=max(vec2(1.),floor(face/vec2(${w.toFixed(2)},${h.toFixed(2)})+.5));
        vec2 start=floor(fract(sin(vec2(dot(vLot,vec2(12.9,78.2)),dot(vLot,vec2(39.3,11.1))))*437.5)*vec2(${across.toFixed(1)},${storeys.toFixed(1)}));
        vec2 at=(uv*many+start)/vec2(${across.toFixed(1)},${storeys.toFixed(1)});
        #ifdef USE_MAP
        vMapUv=at;
        #endif
        #ifdef USE_NORMALMAP
        vNormalMapUv=at;
        #endif
        #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv=at;
        #endif
        #ifdef USE_METALNESSMAP
        vMetalnessMapUv=at;
        #endif
        #ifdef USE_EMISSIVEMAP
        vEmissiveMapUv=at;
        #endif`,
      )
    s.fragmentShader =
      'varying float vRoof;varying vec2 vLot;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float lot=fract(sin(dot(vLot,vec2(41.3,17.7)))*731.7);
          diffuseColor.rgb*=.86+.28*lot;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.105,.1),step(.5,vRoof));`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.95,step(.5,vRoof));',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor*=step(vRoof,.5);',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=step(vRoof,.5);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          'vec3 flat_=normal;\n#include <normal_fragment_maps>\nif(vRoof>.5)normal=flat_;',
        )
  }
  return m
}
// Plain material whose picture is laid on in metres, whatever the box size.
export function solidStone(color, { map, normalMap }, metres = 3, props = {}) {
  const m = new T.MeshStandardMaterial({ color, map, normalMap, roughness: 0.9, ...props })
  m.customProgramCacheKey = () => 'stone ' + metres
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      vec3 dim=vec3(1.);
      vec3 lot=vec3(0.);
      #ifdef USE_INSTANCING
      dim=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      lot=instanceMatrix[3].xyz;
      #endif
      vec3 pm=position*dim;
      vec2 at=(abs(normal.y)>.6?pm.xz:abs(normal.x)>.6?pm.zy:pm.xy)/${metres.toFixed(2)}+fract(lot.xz*.37);
      vMapUv=at;
      #ifdef USE_NORMALMAP
      vNormalMapUv=at;
      #endif`,
    )
  }
  return m
}
