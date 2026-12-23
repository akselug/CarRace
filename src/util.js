import * as T from 'three'
export const V = (x, y, z) => new T.Vector3(x, y, z)
export const clamp = (x, l, h) => Math.max(l, Math.min(x, h))
export const mix = (a, b, t) => a + (b - a) * t
export const damp = (a, b, t, dt) => mix(a, b, 1 - Math.exp(-t * dt))
export function random(seed = 173) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export function texture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export const basic = (color, props) => new T.MeshBasicMaterial({ color, ...props })
export const lit = (color, props) => new T.MeshStandardMaterial({ color, ...props })
export function mesh(parent, g, m, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(g, m)
  o.position.set(x, y, z)
  parent.add(o)
  return o
}
const cube = new T.BoxGeometry(1, 1, 1)
export function box(p, m, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
  const o = mesh(p, cube, m, x, y, z)
  o.scale.set(w, h, d)
  o.rotation.set(rx, ry, rz)
  return o
}
export function geom(coords, uv, indices) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  if (indices) g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
export function panel(p, m, points) {
  const idx = []
  for (let j = 2; j < points.length; j++) idx.push(0, j - 1, j)
  m.side = T.DoubleSide
  return mesh(p, geom(points.flat(), null, idx), m)
}
let flare
function glowTexture() {
  return (flare ??= texture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    ;['#fff', '#ffffff81', '#ffffff28', '#ffffff0d', '#ffffff00'].forEach((v, i) =>
      g.addColorStop([0, 0.1, 0.3, 0.6, 1][i], v),
    )
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  }))
}
export function glow(p, color, x, y, z, w, h, opacity = 1) {
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: glowTexture(),
      color,
      blending: T.AdditiveBlending,
      opacity,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  )
  s.position.set(x, y, z)
  s.scale.set(w, h, 1)
  p.add(s)
  return s
}
export function group(parent) {
  const g = new T.Group()
  parent.add(g)
  return g
}
export class Batch {
  constructor(parent) {
    this.batches = new Map()
    this.parent = parent
    this.tmp = new T.Object3D()
  }
  add(g, m, pos, rot, scale) {
    const { tmp: o } = this
    o.position.copy(pos)
    if (rot.isQuaternion) o.quaternion.copy(rot)
    else o.rotation.set(...rot, 'YXZ')
    o.scale.copy(scale)
    o.updateMatrix()
    if (!this.batches.has(m)) this.batches.set(m, new Map())
    const mset = this.batches.get(m)
    if (!mset.has(g)) mset.set(g, [])
    mset.get(g).push(o.matrix.clone())
  }
  box(m, pos, rot, w, h, d) {
    this.add(cube, m, pos, rot, V(w, h, d))
  }
  // Copies are kept in squares of the map, so only those in view are drawn.
  finish(square = 200) {
    for (const [m, geos] of this.batches)
      for (const [geo, all] of geos) {
        const cells = new Map()
        for (const x of all) {
          const k =
            all.length < 24
              ? ''
              : Math.floor(x.elements[12] / square) + ',' + Math.floor(x.elements[14] / square)
          if (!cells.has(k)) cells.set(k, [])
          cells.get(k).push(x)
        }
        for (const arr of cells.values()) {
          const obj = new T.InstancedMesh(geo, m, arr.length)
          arr.forEach((x, i) => obj.setMatrixAt(i, x))
          obj.castShadow = !m.isMeshBasicMaterial
          obj.receiveShadow = !m.isMeshBasicMaterial
          obj.matrixAutoUpdate = false
          this.parent.add(obj)
          // Plants far away can be left out on slower devices.
          if (m.alphaTest) {
            obj.computeBoundingSphere()
            ;(this.parent.userData.plants ??= []).push(obj)
          }
        }
      }
    this.batches.clear()
  }
}
