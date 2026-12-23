import * as T from 'three'
import { V, basic, box, glow, group, lit, mesh, texture } from './util.js'
import { SALOON, flip, saloonModel, widthAt, rail } from './body.js'
import { SALOON_METAL, bake, bodywork, glass, keep, lacquer, metalwork, shadow, tire } from './car.js'

const wheel = tire(true, SALOON.r, 0.115)
const dark = lit(0x0a0b0d, { roughness: 0.5, side: T.DoubleSide }),
  matt = lit(0x050506, { roughness: 0.92, side: T.DoubleSide })
let foil
// White doors and blue bands, like the cars of a real traffic division.
const livery = () =>
  (foil ??= texture(2048, 1024, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    const text = (s, x, y, size, color) => {
      c.font = `italic 900 ${size}px Arial`
      c.textAlign = 'center'
      c.fillStyle = color
      c.fillText(s, x, y)
    }
    // Flank: y runs from 0.2 m at the bottom to 1 m.
    c.fillStyle = '#e8edf4'
    c.beginPath()
    c.moveTo(560, 512)
    c.lineTo(1500, 512)
    c.lineTo(1420, 1024)
    c.lineTo(640, 1024)
    c.fill()
    c.fillStyle = '#1140a8'
    c.beginPath()
    c.moveTo(120, 640)
    c.lineTo(1930, 610)
    c.lineTo(1930, 655)
    c.lineTo(120, 690)
    c.fill()
    c.fillStyle = '#c8102e'
    c.fillRect(120, 700, 1810, 12)
    text('POLİS', 1010, 880, 178, '#0c2f86')
    text('POLİS', 512, 330, 210, '#e8edf4')
    text('POLİS', 1536, 340, 250, '#e8edf4')
  }))
export function cruiser() {
  const car = new T.Group(),
    wheels = []
  const under = mesh(car, new T.PlaneGeometry(2.7, 5.7), shadow, 0, 0.012, 0)
  under.rotation.x = -Math.PI / 2
  const paint = lacquer(0x07080b, 0.1),
    soot = { value: 0 }
  metalwork(paint, SALOON_METAL, { soot, livery: { value: livery() } })
  const model = saloonModel(true)
  const head = basic(0xfff6e6),
    tail = basic(0xff140a)
  head.color.multiplyScalar(5)
  for (const m of [head, tail]) m.userData.light = true
  const shell = group(car)
  const add = (g, m) => {
    mesh(shell, g, m)
    mesh(shell, flip(g), m)
  }
  mesh(shell, model.paint, paint)
  mesh(shell, model.glass, glass)
  mesh(shell, model.dark, dark)
  mesh(shell, model.tail, tail)
  mesh(shell, model.head, dark)
  // Lamp units: two bright lenses behind dark covers.
  for (const s of [-1, 1])
    for (const [x, z] of [
      [0.6, -2.31],
      [0.74, -2.23],
    ]) {
      const lens = mesh(shell, new T.SphereGeometry(0.045, 14, 10), head, s * x, 0.672, z)
      lens.scale.set(1.25, 0.8, 0.8)
    }
  for (const z of [SALOON.front, SALOON.rear]) {
    const r = SALOON.r + 0.046
    add(
      new T.CylinderGeometry(r, r, 0.4, 24, 1, true).rotateZ(Math.PI / 2).translate(0.72, SALOON.r, z),
      matt,
    )
    add(new T.CircleGeometry(r, 24).rotateY(Math.PI / 2).translate(0.53, SALOON.r, z), matt)
    const lip = []
    for (let i = 0; i <= 24; i++) {
      const a = -0.4 + (i / 24) * (Math.PI + 0.8),
        y = SALOON.r + Math.sin(a) * (r - 0.005),
        at = z - Math.cos(a) * (r - 0.005)
      if (y > 0.21) lip.push([widthAt(model.skin, at, y), y, at, [1, 0, 0]])
    }
    add(
      rail(lip, [
        [-0.05, 0.004],
        [0.004, 0.005],
        [0.007, 0],
        [0.004, -0.007],
        [-0.05, -0.007],
      ]),
      paint,
    )
  }
  box(shell, matt, 0, 0.22, 0, 1.6, 0.06, 4.4)
  // Seats and a dashboard behind the glass.
  for (const s of [-1, 1]) {
    box(shell, matt, s * 0.36, 0.86, 0.2, 0.46, 0.56, 0.12, 0.2)
    box(shell, matt, s * 0.36, 1.18, 0.28, 0.24, 0.16, 0.08, 0.16)
  }
  box(shell, matt, 0, 0.8, 1.05, 1.4, 0.5, 0.14, 0.2)
  box(shell, matt, 0, 0.88, -0.72, 1.4, 0.16, 0.4)
  box(shell, matt, 0, 0.7, 0.1, 1.5, 0.05, 2.3)
  bake(shell)
  const panels = [...shell.children]
  for (const o of panels) if (o.material === paint) keep(o.geometry)
  for (const s of [-1, 1]) {
    const mirror = box(car, dark, s * 1.03, 1.0, -0.62, 0.2, 0.125, 0.09)
    mirror.castShadow = true
    box(car, dark, s * 0.37, 0.5, -2.53, 0.07, 0.5, 0.09)
    for (const z of [SALOON.front, SALOON.rear]) {
      const w = wheel.clone()
      w.position.set(s * 0.85, SALOON.r, z)
      if (s < 0) w.rotation.y = Math.PI
      w.rotation.order = 'YXZ'
      wheels.push(w)
      car.add(w)
    }
    glow(car, 0xd7e6ff, s * 0.67, 0.672, -2.4, 0.9, 0.62, 0.8)
  }
  box(car, dark, 0, 0.66, -2.54, 0.9, 0.05, 0.05)
  box(car, dark, 0, 0.42, -2.54, 0.9, 0.05, 0.05)
  const plate = basic(0xffffff, {
    map: texture(256, 56, (c) => {
      c.fillStyle = '#dfe3e8'
      c.fillRect(0, 0, 256, 56)
      c.fillStyle = '#1b3f9c'
      c.fillRect(0, 0, 26, 56)
      c.fillStyle = '#14161a'
      c.font = '700 44px Arial'
      c.textAlign = 'center'
      c.fillText('34 A 1550', 142, 44)
    }),
  })
  plate.color.setScalar(0.4)
  mesh(car, new T.PlaneGeometry(0.5, 0.11), plate, 0, 0.8, 2.475)
  // Light bar across the roof.
  box(car, dark, 0, 1.462, 0.32, 1.16, 0.03, 0.3)
  const lights = [0xff1024, 0x1458ff].map((color, i) => {
    const x = i ? 0.31 : -0.31
    const lamp = box(car, basic(color), x, 1.512, 0.32, 0.52, 0.075, 0.24)
    const aura = glow(car, color, x, 1.55, 0.32, 3.4, 2.2)
    return { lamp, aura, full: new T.Color(color) }
  })
  box(car, dark, 0, 1.512, 0.32, 0.08, 0.08, 0.25)
  // Loose trim near a dent is knocked out of line and finally torn off.
  const trim = car.children
    .filter(
      (o) =>
        o.isMesh &&
        o !== under &&
        Math.abs(o.position.x) + Math.abs(o.position.z) > 0.6 &&
        o.position.y < 1.4,
    )
    .map((o) => ({ o, p: o.position.clone(), r: o.rotation.clone(), harm: 0 }))
  const dents = bodywork(panels, (dent) => {
    for (const part of trim) {
      const { o, p, r } = part
      if (!dent) {
        o.position.copy(p)
        o.rotation.copy(r)
        o.visible = true
        part.harm = 0
        continue
      }
      const w = dent.power * Math.exp(-((p.x - dent.x) ** 2 + (p.z - dent.z) ** 2) / 1.1)
      if (w < 0.08) continue
      part.harm += w
      o.position.x -= Math.sign(p.x) * w * 0.12
      o.position.z -= Math.sign(p.z) * w * (Math.abs(p.z) > 2 ? 0.34 : 0.05)
      o.position.y -= w * 0.12
      o.rotation.z += w * 0.7 * (dent.x > 0 ? 1 : -1)
      o.visible = part.harm < 1.15
    }
  })
  const back = tail.color.clone()
  car.worn = (c) => {
    dents(c)
    soot.value = c.wreck ? 1 : Math.min(0.75, c.wear * 0.8)
    tail.color.copy(back).multiplyScalar(c.wreck ? 0.05 : c.brake ? 7 : 1.8)
  }
  const gun = glow(car, 0xffc35a, 1.25, 1.2, -0.7, 1.5, 1.5)
  gun.visible = false
  car.fire = (c) => {
    gun.visible = c.flash > 0.03
  }
  car.flash = (f, dist, dead = false) => {
    for (const w of wheels) w.rotation.x -= (Math.sign(w.position.x) * dist) / SALOON.r
    lights.forEach(({ lamp, aura, full }, j) => {
      const k = dead ? 0 : j ? 1 - f : f
      lamp.material.color.copy(full).multiplyScalar(0.04 + 9 * k * k)
      aura.material.opacity = k * k * 0.75
    })
  }
  return car
}
