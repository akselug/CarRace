import * as T from 'three'
import { lit, basic } from './util.js'
import { press, shadow } from './car.js'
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
    const block = (x, y, z, w, h, d, rx = 0) =>
      new T.BoxGeometry(w, h, d, w > 1 ? 6 : 1, 2, d > 1.6 ? 14 : 1).rotateX(rx).translate(x, y, z)
    const sides = (make) => [-1, 1].flatMap(make)
    const materials = {
      paint: lit(0xffffff, { roughness: 0.31, metalness: 0.28, side: T.DoubleSide }),
      glass: lit(0x101830, { metalness: 0.6, roughness: 0.18 }),
      dark: lit(0x121223),
      head: basic(0xfff4cf),
      tail: basic(0xffffff),
      shadow,
    }
    const shapes = () => ({
      paint: [
        block(0, 0.67, 0, 2.06, 0.69, 4.74),
        block(0, 1.57, 0.19, 1.72, 0.09, 2.12),
        ...sides((s) => block(s * 0.892, 1.27, 0.22, 0.11, 0.59, 0.087)),
      ],
      glass: [
        block(0, 1.25, 0.18, 1.79, 0.55, 2.13),
        block(0, 1.25, -1.13, 1.72, 0.1, 0.8, -0.74),
        block(0, 1.25, 1.5, 1.72, 0.1, 0.8, 0.74),
      ],
      dark: [
        block(0, 0.36, 0, 2.085, 0.26, 4.81),
        block(0, 0.71, -2.38, 1.12, 0.28, 0.04),
        ...sides((s) =>
          [-1.51, 1.49].map((z) =>
            new T.CylinderGeometry(0.418, 0.418, 0.28, 12).rotateZ(Math.PI / 2).translate(0.928 * s, 0.42, z),
          ),
        ),
      ],
      head: sides((s) => block(s * 0.73, 0.81, -2.39, 0.5, 0.17, 0.055)),
      tail: sides((s) => block(s * 0.737, 0.83, 2.39, 0.58, 0.15, 0.054)),
      shadow: [new T.PlaneGeometry(3.4, 6.42).rotateX(-Math.PI / 2).translate(0, 0.041, 0)],
    })
    this.sets = folds.map((dents) => {
      const set = {}
      for (const [name, parts] of Object.entries(shapes())) {
        const g = mergeGeometries(parts)
        if (name !== 'shadow') {
          const base = g.attributes.position.array.slice()
          for (const dent of dents) press(g, base, dent)
        }
        const o = (set[name] = new T.InstancedMesh(g, materials[name], 66))
        o.frustumCulled = false
        scene.add(o)
      }
      return set
    })
    this.colors = [0xecd035, 0xbed0dc, 0x4574ce, 0x43aca9, 0x8954af, 0xff7730].map((x) => new T.Color(x))
    this.red = new T.Color(0xcf1930)
    this.brake = new T.Color(0xff7652)
    this.dead = new T.Color(0x220a12)
    this.soot = new T.Color(0x1b1a20)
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
      set.head.setColorAt(i, k === 1 ? this.dead : this.mixed.setHex(0xffffff))
    }
    for (const [k, set] of this.sets.entries())
      for (const o of Object.values(set)) {
        o.count = counts[k]
        o.instanceMatrix.needsUpdate = true
        if (o.instanceColor) o.instanceColor.needsUpdate = true
      }
  }
}
