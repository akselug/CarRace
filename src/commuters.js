import * as T from 'three'
import { lit, basic } from './util.js'
import { SALOON, saloonModel } from './body.js'
import { SALOON_METAL, keep, lacquer, metalwork, press, shadow } from './car.js'
import { lift } from './contact.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Where the bodywork is folded on each damaged variant.
const folds = [
  [],
  [
    { x: 0.35, z: -2.3, power: 1 },
    { x: -0.6, z: -2.2, power: 0.6 },
  ],
  [
    { x: -0.3, z: 2.3, power: 1 },
    { x: 0.6, z: 2.2, power: 0.6 },
  ],
  [
    { x: 1.04, z: -0.3, power: 0.8 },
    { x: 1.04, z: 0.7, power: 0.6 },
  ],
  [
    { x: -1.04, z: -0.3, power: 0.8 },
    { x: -1.04, z: 0.7, power: 0.6 },
  ],
]
function variant(c) {
  if (c.wear < 0.05 || !c.dents.length) return 0
  const d = c.dents.reduce((a, b) => (b.power > a.power ? b : a))
  if (Math.abs(d.z) > 1.7) return d.z < 0 ? 1 : 2
  return d.x > 0 ? 3 : 4
}
// Static components are instanced across the active cars in the city, with one
// set for intact cars and one for each kind of crash damage.
export class Commuters {
  constructor(scene) {
    const model = saloonModel(false)
    const paint = lacquer(0xffffff, 0.35)
    metalwork(paint, SALOON_METAL)
    const materials = {
      paint,
      glass: lit(0x050607, { roughness: 0.04 }),
      dark: lit(0x08080a, { roughness: 0.75, side: T.DoubleSide }),
      rim: lit(0x808287, { metalness: 0.9, roughness: 0.34 }),
      head: basic(0xffffff),
      tail: basic(0xffffff),
      shadow,
    }
    const wheels = (make) => [-1, 1].flatMap((s) => [SALOON.front, SALOON.rear].map((z) => make(s, z)))
    const plain = (g) => {
      g.deleteAttribute('uv')
      return g
    }
    const R = SALOON.r
    const shapes = () => ({
      paint: model.paint.clone(),
      glass: model.glass.clone(),
      dark: mergeGeometries([
        model.dark,
        plain(new T.BoxGeometry(1.6, 0.06, 4.4).translate(0, 0.22, 0)),
        ...wheels((s, z) =>
          plain(new T.CylinderGeometry(R, R, 0.24, 18).rotateZ(Math.PI / 2).translate(0.84 * s, R, z)),
        ),
        ...wheels((s, z) =>
          plain(
            new T.CylinderGeometry(R + 0.045, R + 0.045, 0.02, 18)
              .rotateZ(Math.PI / 2)
              .translate(0.62 * s, R, z),
          ),
        ),
        ...[-1, 1].map((s) => plain(new T.BoxGeometry(0.2, 0.12, 0.09).translate(1.03 * s, 1, -0.62))),
      ]),
      rim: mergeGeometries(
        wheels((s, z) => {
          const spokes = Array.from({ length: 5 }, (_, i) =>
            plain(
              new T.BoxGeometry(0.02, 0.2, 0.05)
                .translate(0, 0.12, 0)
                .rotateX((i * 2 * Math.PI) / 5)
                .translate(0.965 * s, R, z),
            ),
          )
          return mergeGeometries([
            ...spokes,
            plain(
              new T.TorusGeometry(R * 0.68, 0.016, 5, 20).rotateY(Math.PI / 2).translate(0.962 * s, R, z),
            ),
          ])
        }),
      ),
      head: model.head.clone(),
      tail: model.tail.clone(),
      shadow: plain(new T.PlaneGeometry(2.7, 5.7).rotateX(-Math.PI / 2).translate(0, 0.012, 0)),
    })
    this.sets = folds.map((dents) => {
      const set = {}
      for (const [name, g] of Object.entries(shapes())) {
        if (name === 'paint') keep(g)
        if (name !== 'shadow') {
          const base = g.attributes.position.array.slice()
          for (const dent of dents) press(g, base, dent)
        }
        const o = (set[name] = new T.InstancedMesh(g, materials[name], 66))
        o.frustumCulled = false
        o.castShadow = name === 'paint' || name === 'glass' || name === 'dark'
        o.receiveShadow = name !== 'shadow'
        scene.add(o)
      }
      return set
    })
    this.colors = [0xb98a10, 0xc3c8cc, 0x1c3f7c, 0x2d5f5c, 0x24262b, 0x9c2a14].map((x) => new T.Color(x))
    this.red = new T.Color(1.6, 0.05, 0.03)
    this.brake = new T.Color(8, 0.35, 0.18)
    this.dead = new T.Color(0x0a0405)
    this.soot = new T.Color(0x0c0c0e)
    this.lamp = new T.Color(5, 4.8, 4.4)
    this.mixed = new T.Color()
    this.matrix = new T.Matrix4()
    this.turn = new T.Euler()
  }
  draw(race) {
    const p = race.foot || race.player
    // A stolen sedan is drawn with the rest of its kind.
    const own = race.player.kind === 'sedan' && !race.player.gone ? [race.player] : []
    const counts = this.sets.map(() => 0)
    for (const c of [...race.traffic.cars, ...own]) {
      if (c.gone) continue
      if (Math.hypot(c.x - p.x, c.z - p.z) > 440) continue
      const k = variant(c),
        set = this.sets[k],
        i = counts[k]++
      this.turn.set(c.nod, -c.a + c.yaw, c.tilt, 'YXZ')
      this.matrix.makeRotationFromEuler(this.turn).setPosition(c.x, lift(c), c.z)
      for (const o of Object.values(set)) o.setMatrixAt(i, this.matrix)
      set.paint.setColorAt(
        i,
        this.mixed.copy(this.colors[c.paint]).lerp(this.soot, Math.min(0.8, c.wear * 0.85)),
      )
      set.tail.setColorAt(i, k === 2 ? this.dead : c.brake ? this.brake : this.red)
      set.head.setColorAt(i, k === 1 ? this.dead : this.lamp)
    }
    for (const [k, set] of this.sets.entries())
      for (const o of Object.values(set)) {
        o.count = counts[k]
        o.instanceMatrix.needsUpdate = true
        if (o.instanceColor) o.instanceColor.needsUpdate = true
      }
  }
}
