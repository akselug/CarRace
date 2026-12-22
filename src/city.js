import { lift } from './contact.js'
import { Recoil, course } from './recoil.js'
import { People } from './people.js'
import { Commuters } from './commuters.js'
import * as T from 'three'
import { V, texture, geom, mesh, lit, basic, group, box, glow, Batch, clamp, damp, random } from './util.js'
import { tires, shadow, bodywork } from './car.js'
import { sky } from './sky.js'
import { asphalt } from './road.js'
import { facade, leaves } from './scenery.js'
import { Effects } from './effects.js'
import { city, STEP, N, LIMIT, clear, district } from './chase.js'

function streetSurface(scene) {
  const map = asphalt()
  map.repeat.set(66, 66)
  const m = basic(0x514761, { map })
  const flash = Array.from({ length: 5 }, () => new T.Vector3(9000, 9000, 0))
  const car = new T.Vector4(),
    power = new T.Vector2()
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { flash: { value: flash }, car: { value: car }, power: { value: power } })
    s.vertexShader =
      'varying vec3 roadPos;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nroadPos=(modelMatrix*vec4(position,1.)).xyz;',
      )
    s.fragmentShader =
      'varying vec3 roadPos;uniform vec3 flash[5];uniform vec4 car;uniform vec2 power;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
  #include <map_fragment>
  vec2 p=roadPos.xz;
  vec2 block=abs(mod(p+71.,142.)-71.);
  float edge=min(block.x,block.y);
  float grain=texture2D(map,vMapUv*vec2(2.,4.)).r;
  float shine=pow(1.-abs(normalize(roadPos-cameraPosition).y),4.);
  float lamps=abs(mod(max(block.x,block.y)-27.+22.,44.)-22.);
  float wet=.24+grain*1.6;
  vec3 tint=mix(vec3(.17,.016,.13),vec3(.012,.129,.25),.5+.5*sin((p.x+p.y)*.056));
  diffuseColor.rgb+=wet*(shine*vec3(.036,.026,.082)+tint*exp(-.105*abs(edge-16.)-.084*lamps));
  vec2 rel=p-car.xy;
  float fwd=dot(rel,car.zw);
  float side=abs(dot(rel,vec2(-car.w,car.z)));
  float beam=exp(-.14*abs(fwd-10.)-.53*abs(side-1.31))*smoothstep(1.,5.,fwd);
  diffuseColor.rgb+=vec3(.23,.31,.49)*beam*wet;
  diffuseColor.rgb+=exp(-abs(fwd+3.1)-abs(side-.7)*1.5)*(vec3(.12,.002,.006)*(.51+power.y*3.)+vec3(.01,.39,.94)*power.x);
  for(int i=0;i<5;i++){
   float d=distance(p,flash[i].xy);
   diffuseColor.rgb+=mix(vec3(.007,.12,1.),vec3(1.,.012,.026),flash[i].z)*wet*exp(-.37*d);
  }
  `,
      )
  }
  mesh(scene, new T.PlaneGeometry(LIMIT * 2 + 1, LIMIT * 2 + 1), m).rotation.x = -Math.PI / 2
  return (p, h, cops, t) => {
    car.set(p.x, p.z, Math.sin(p.a + p.yaw * -1), -Math.cos(p.a - p.yaw))
    power.set(h.power, p.brake ? 1 : 0)
    const near = cops.map((b, i) => ({ b, i, d: Math.hypot(p.x - b.x, p.z - b.z) })).sort((a, b) => a.d - b.d)
    flash.forEach((v, i) => {
      const n = near[i]
      if (n) v.set(n.b.x, n.b.z, blink(t, n.i))
      else v.set(9000, 9000, 0)
    })
  }
}
const blink = (t, i) => 0.5 + 0.5 * Math.sin(t * 12 + i * 2.1)
function label(text, color = '#fff', bg = '#101435') {
  return basic(0xffffff, {
    map: texture(512, 128, (c, w, h) => {
      c.fillStyle = bg
      c.fillRect(0, 0, w, h)
      c.font = 'italic 900 86px Arial'
      c.textAlign = 'center'
      c.fillStyle = color
      c.fillText(text, 256, 94, 475)
      c.fillRect(0, 0, w, 5)
      c.fillRect(0, h - 5, w, 5)
    }),
  })
}
function layout(scene) {
  const batch = new Batch(scene),
    rng = random(805)
  const white = basic(0xcdc4d3),
    yellow = basic(0xffbb38),
    turq = basic(0x31faff),
    pink = basic(0xff318e),
    black = lit(0x171627),
    slate = lit(0x625973)
  const pale = basic(0xfff7e4),
    blue = basic(0x1642af)
  const no = [0, 0, 0]
  const walls = [0, 1, 2, 3].map((i) => facade(true, rng, i))
  const windows = ['#59f3ff', '#ff699d', '#ffd294'].map((color) =>
    basic(0xffffff, {
      map: texture(256, 128, (c) => {
        const g = c.createLinearGradient(0, 0, 0, 128)
        g.addColorStop(0, '#141527')
        g.addColorStop(0.5, '#393261')
        g.addColorStop(1, '#14152e')
        c.fillStyle = g
        c.fillRect(0, 0, 256, 128)
        c.fillStyle = color
        c.fillRect(7, 14, 242, 3)
        c.fillRect(8, 108, 240, 2)
        c.fillStyle = '#ffffff16'
        for (let i = 0; i < 5; i++) {
          c.beginPath()
          c.moveTo(24 + i * 49, 0)
          c.lineTo(43 + i * 49, 0)
          c.lineTo(i * 49 - 5, 128)
          c.lineTo(i * 49 - 24, 128)
          c.fill()
        }
        c.fillStyle = '#101320'
        for (let i = 0; i <= 4; i++) c.fillRect(i * 63, 0, 5, 128)
        c.fillRect(0, 23, 256, 5)
        c.fillRect(0, 116, 256, 10)
      }),
    }),
  )
  const signs = ['ZENİT', 'VOLT', 'KUZEY', 'PİT 24', 'AURORA', 'APEX', 'KÖRFEZ', 'RUSH'].map((s, i) =>
    label(s, i % 2 ? '#62ffff' : '#fff', i % 2 ? '#152563' : '#c21664'),
  )
  const plane = new T.PlaneGeometry(1, 1)
  const [leaf, leafMat] = leaves(rng)
  const trunk = new T.CylinderGeometry(0.16, 0.32, 1, 8)
  function palm(x, z) {
    const h = 6 + rng() * 5
    batch.add(trunk, black, V(x, h * 0.5, z), no, V(1, h, 1))
    for (let j = 0; j < 13; j++)
      batch.add(leaf, leafMat, V(x, h, z), [rng() * 0.4, j * 2.4, rng() * 0.98 - 0.36], V(3.6, 3.6, 3.6))
  }
  const post = (o) => {
    if (o.kind === 'tree') {
      palm(o.x, o.z)
      if (o.plaza) batch.box(slate, V(o.x, 0.14, o.z), no, 1.5, 0.28, 1.5)
      return
    }
    const rot = [0, (o.horiz ? 0 : Math.PI / 2) + (o.side < 0 ? Math.PI : 0), 0]
    const at = (out, h) => (o.horiz ? V(o.x, h, o.z + o.side * out) : V(o.x + o.side * out, h, o.z))
    batch.box(black, at(0, 4.2), no, 0.17, 8.4, 0.17)
    batch.box(black, at(1.31, 8.38), rot, 0.22, 0.18, 3)
    batch.box(pale, at(2.16, 8.26), rot, 0.23, 0.083, 1.24)
    batch.box(turq, at(0.1, 4.25), rot, 0.08, 7, 0.084)
  }
  city.posts.forEach(post)
  for (const o of city.blocks) {
    const { x, z, w, d } = o
    const zone = district(o).name
    const low = zone === 'LİMAN' || zone === 'SANAYİ'
    const accent = rng() < 0.5 ? pink : turq
    batch.box(slate, V(x, 0.045, z), no, w + 5.2, 0.09, d + 5.2)
    batch.box(black, V(x, 2.65, z), no, w, 5.3, d)
    batch.box(accent, V(x, 4.56, z), no, w + 0.1, 0.14, d + 0.1)
    batch.box(slate, V(x, 5.2, z), no, w + 0.22, 0.44, d + 0.22)
    for (const side of [-1, 1]) {
      for (const horiz of [true, false]) {
        const y = horiz ? 0 : Math.PI / 2,
          l = horiz ? w : d
        const place = (a, b, h) =>
          horiz ? V(x + a, h, z + side * (d / 2 + b)) : V(x + side * (w / 2 + b), h, z + a)
        const rot = [0, y + (side < 0 ? Math.PI : 0), 0]
        batch.box(accent, place(0, 2.31, 0.106), rot, l + 4.4, 0.027, 0.13)
        for (let k = -l / 2 + 4; k < l / 2 - 1; k += 7.6) {
          batch.box(windows[low ? 2 : accent === pink ? 1 : 0], place(k, 0.03, 2.25), rot, 6.64, 3.5, 0.07)
        }
        if (l > 31) {
          const sign = signs[Math.floor(rng() * signs.length)]
          batch.add(plane, sign, place(0, 0.28, 3.41), rot, V(11, 2.61, 1))
        }
      }
    }
    if (o.type === 'park') {
      for (let i = 0; i < 4; i++) palm(x + (i % 2 ? 10 : -10), z + (i < 2 ? 13 : -13))
      batch.box(blue, V(x, 6, z), no, 25, 1.6, 25)
      for (let i = 0; i < 3; i++)
        batch.add(
          new T.TorusGeometry(5, 0.17, 6, 36),
          i % 2 ? pink : turq,
          V(x, 13, z),
          [i * 0.53, 0, i * 0.65],
          V(1, 1, 1),
        )
      continue
    }
    const cols = Math.ceil(w / 40),
      rows = Math.ceil(d / 40)
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const px = x + w * ((i + 0.5) / cols - 0.5),
          pz = z + d * ((j + 0.5) / rows - 0.5)
        const h = (low ? 6 : 17) + rng() ** 1.74 * (low ? 25 : zone === 'MARİNA' ? 60 : 121)
        const sx = (w / cols) * (0.72 + 0.24 * rng()),
          sz = (d / rows) * (0.72 + 0.24 * rng())
        batch.box(walls[Math.floor(rng() * 4)], V(px, h / 2 + 5, pz), no, sx, h, sz)
        batch.box(black, V(px, h + 5, pz), no, sx + 0.32, 0.87, sz + 0.32)
        batch.box(accent, V(px, h + 4, pz), no, sx + 0.17, 0.15, sz + 0.17)
        if (h > 77) {
          batch.box(black, V(px, h + 11, pz), no, 0.48, 12, 0.48)
          batch.box(pink, V(px, h + 17, pz), no, 0.74, 0.85, 0.74)
        }
      }
  }
  // Continuous two-way lanes with crossings and stop lines at each boulevard.
  for (let i = -N; i <= N; i++)
    for (const cross of [false, true]) {
      const rot = [0, cross ? Math.PI / 2 : 0, 0]
      const loc = (x, z, h) => (cross ? V(z, h, i * STEP + x) : V(i * STEP + x, h, z))
      for (let j = -N; j < N; j++) {
        const z = (j + 0.5) * STEP
        for (const side of [-1, 1]) {
          batch.box(yellow, loc(0.15 * side, z, 0.01), rot, 0.13, 0.014, STEP - 38)
          batch.box(white, loc(15.6 * side, z, 0.009), rot, 0.17, 0.014, STEP - 38)
          for (let k = -4; k <= 4; k++)
            batch.box(white, loc(side * 7.8, z + k * 11, 0.009), rot, 0.16, 0.014, 5.4)
          batch.box(white, loc(0, z + side * 47, 0.016), rot, 30, 0.014, 0.29)
          for (let k = -9; k <= 9; k++)
            batch.box(white, loc(k * 1.61, z + side * 50.5, 0.009), rot, 0.73, 0.014, 3.56)
        }
      }
    }
  for (const s of [-1, 1])
    for (const hor of [false, true]) {
      const pos = (u, h) => (hor ? V(u, h, s * LIMIT) : V(s * LIMIT, h, u))
      const rot = [0, hor ? 0 : Math.PI / 2, 0]
      batch.box(black, pos(0, 0.65), rot, 2 * LIMIT, 1.35, 0.55)
      batch.box(turq, pos(0, 1.34), rot, 2 * LIMIT, 0.1, 0.62)
      for (let i = -N; i <= N; i++) {
        for (let j = -3; j <= 3; j++) batch.box(yellow, pos(i * STEP + j * 4, 0.7), rot, 2.1, 0.92, 0.61)
        batch.box(black, pos(i * STEP, 2.16), rot, 0.2, 3.1, 0.12)
        batch.add(
          plane,
          labelEdge(),
          pos(i * STEP, 3.5),
          [0, rot[1] + (s > 0 ? Math.PI : 0), 0],
          V(9, 2.25, 1),
        )
      }
    }
  batch.finish()
  const bay = basic(0x25365c)
  mesh(scene, new T.PlaneGeometry(3100, 3100), bay, 0, -2, 0).rotation.x = -Math.PI / 2
  const wheel = group(scene)
  wheel.position.set(636, 37, 351)
  wheel.rotation.y = -Math.PI / 2
  for (const radius of [34, 32, 4])
    mesh(wheel, new T.TorusGeometry(radius, 0.37, 8, 90), radius === 32 ? pink : turq)
  for (let j = 0; j < 18; j++) {
    const a = (j * Math.PI) / 9
    box(wheel, pale, 0, 0, 0, 0.092, 66, 0.12, 0, 0, a)
    box(wheel, j % 2 ? pink : turq, Math.cos(a) * 34, Math.sin(a) * 34, 0, 3.5, 2.31, 2.2)
  }
  return wheel
}
let edgeSign
function labelEdge() {
  return (edgeSign ??= label('←  RIHTIM  →', '#fff', '#225ab1'))
}

function cruiser() {
  const car = new T.Group()
  const wheels = []
  mesh(car, new T.PlaneGeometry(3.58, 6.35), shadow, 0, 0.047, 0).rotation.x = -Math.PI / 2
  const dark = lit(0x101729, { roughness: 0.28, metalness: 0.42 }),
    glass = lit(0x091529, { metalness: 0.69, roughness: 0.19 }),
    white = lit(0xe9f0ff),
    blue = basic(0x1244bd)
  const light = basic(0xfffbdc),
    red = basic(0xff183b)
  // Tapered sill, hood, trunk and black greenhouse.
  const panels = []
  const shell = (rows, m) => {
    const pts = [],
      idx = [],
      wide = 6,
      long = 14
    for (const [y, w, front, back] of rows) {
      const corners = [
        [-w, front, wide],
        [w, front, long],
        [w, back, wide],
        [-w, back, long],
      ]
      corners.forEach(([x, z, n], i) => {
        const [x2, z2] = corners[(i + 1) % 4]
        for (let k = 0; k < n; k++) pts.push(x + ((x2 - x) * k) / n, y, z + ((z2 - z) * k) / n)
      })
    }
    const n = (wide + long) * 2
    for (let i = n; i < pts.length / 3; i++) {
      const j = i % n === n - 1 ? i - n + 1 : i + 1
      idx.push(i - n, i, j, j, j - n, i - n)
    }
    // Close the top with strips running across the car.
    const a = pts.length / 3 - n
    const leftSide = (k) => a + (k === 0 ? 0 : n - k),
      rightSide = (k) => a + wide + k
    for (let k = 0; k < long; k++)
      idx.push(leftSide(k), leftSide(k + 1), rightSide(k), rightSide(k), leftSide(k + 1), rightSide(k + 1))
    m.side = T.DoubleSide
    panels.push(mesh(car, geom(pts, null, idx), m))
  }
  shell(
    [
      [0.19, 0.93, -2.4, 2.4],
      [0.42, 1.07, -2.57, 2.54],
      [0.92, 1.05, -2.48, 2.44],
      [1, 0.95, -2.03, 2.21],
    ],
    dark,
  )
  shell(
    [
      [0.96, 0.982, -1.38, 1.88],
      [1.51, 0.77, -0.53, 1.03],
    ],
    glass,
  )
  box(car, white, 0, 1.536, 0.23, 1.565, 0.066, 1.61)
  const badge = label('POLİS', '#112e84', '#e9f1ff')
  const rear = label('POLİS', '#fff', '#0d276b')
  mesh(car, new T.PlaneGeometry(1.03, 0.29), rear, 0, 0.741, 2.508)
  const hood = mesh(car, new T.PlaneGeometry(1.36, 0.4), rear, 0, 1.009, -1.74)
  hood.rotation.x = -Math.PI / 2
  hood.rotation.z = Math.PI
  for (const s of [-1, 1]) {
    box(car, white, 1.06 * s, 0.716, 0.14, 0.057, 0.527, 2.59)
    box(car, blue, 1.09 * s, 0.521, 0.14, 0.025, 0.089, 2.61)
    const sign = mesh(car, new T.PlaneGeometry(1.43, 0.366), badge, 1.107 * s, 0.777, 0.066)
    sign.rotation.y = (s * Math.PI) / 2
    box(car, dark, 0.9 * s, 1.22, 0.15, 0.104, 0.62, 0.133, 0, 0, 0.3 * s)
    box(car, red, 0.772 * s, 0.745, 2.514, 0.48, 0.166, 0.077)
    box(car, light, 0.747 * s, 0.72, -2.554, 0.54, 0.19, 0.05)
    glow(car, 0xd7efff, 0.74 * s, 0.72, -2.61, 1.7, 1.1, 0.82)
    box(car, dark, 0.56 * s, 0.495, -2.62, 0.102, 0.699, 0.13)
    for (const z of [-1.594, 1.57]) {
      const tire = tires[1].clone()
      tire.position.set(s * 0.964, 0.414, z)
      tire.scale.setScalar(1.058)
      if (s < 0) tire.rotation.y = Math.PI
      tire.rotation.order = 'YXZ'
      wheels.push(tire)
      car.add(tire)
    }
  }
  box(car, dark, 0, 1.613, 0.029, 1.57, 0.11, 0.34)
  const lights = [0xff1638, 0x167fff].map((color, i) => {
    const x = i ? 0.387 : -0.387
    const lamp = box(car, basic(color), x, 1.737, 0.034, 0.74, 0.154, 0.338)
    const aura = glow(car, color, x, 1.82, 0, 3.94, 2.75)
    return { lamp, aura }
  })
  // Loose trim near a dent is knocked out of line and finally torn off.
  const trim = car.children
    .filter(
      (o) =>
        o.isMesh &&
        !panels.includes(o) &&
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
  const tint = dark.color.clone(),
    paper = white.color.clone(),
    ash = new T.Color(0x0b0a0e)
  car.worn = (c) => {
    dents(c)
    const k = c.wreck ? 0.9 : Math.min(0.7, c.wear * 0.8)
    dark.color.copy(tint).lerp(ash, k)
    white.color.copy(paper).lerp(ash, k * 0.85)
  }
  const gun = glow(car, 0xffc35a, 1.25, 1.2, -0.7, 1.5, 1.5)
  gun.visible = false
  car.fire = (c) => {
    gun.visible = c.flash > 0.03
  }
  car.flash = (f, dist, dead = false) => {
    for (const wheel of wheels) wheel.rotation.x -= (Math.sign(wheel.position.x) * dist) / 0.415
    lights.forEach(({ lamp, aura }, j) => {
      const k = dead ? -0.08 : j ? 1 - f : f
      lamp.material.color.setHex(j ? 0x157aff : 0xff1032).multiplyScalar(0.19 + 1.84 * k)
      aura.material.opacity = Math.max(0, 0.13 + k * 1.56)
    })
  }
  return car
}
export class CityView {
  constructor() {
    this.scene = new T.Scene()
    this.sky = sky(this.scene, {
      id: 1,
      sky: ['#181453', '#603dac', '#ff879e', '#8a528a'],
      fog: 0x634786,
      light: 0xffb8a2,
    })
    this.scene.fog.density = 0.0031
    this.road = streetSurface(this.scene)
    this.wheel = layout(this.scene)
    this.fx = new Effects(this.scene)
    this.recoil = new Recoil()
    this.people = new People(this.scene)
    this.commuters = new Commuters(this.scene)
    this.cops = Array.from({ length: 9 }, () => cruiser())
    this.scene.add(...this.cops)
    // The player's own cruiser, once they have taken one.
    this.mine = cruiser()
    this.scene.add(this.mine)
    this.muzzle = glow(this.scene, 0xffc35a, 0, 0, 0, 1.5, 1.5)
    const gold = basic(0xffdf22)
    this.items = Array.from({ length: 5 }, () => {
      const o = group(this.scene)
      mesh(o, new T.OctahedronGeometry(1.51), gold)
      mesh(o, new T.OctahedronGeometry(2), basic(0xfff3a8, { wireframe: true }))
      glow(o, 0xffad23, 0, 0, 0, 7, 7, 0.94)
      return o
    })
  }
  reset() {
    this.fx.reset()
    this.heading = 0
    this.zoom = 0
    this.recoil.reset()
  }
  draw(view, race, t, dt, mode, look) {
    const { player: p, handling: h } = race,
      car = view.car,
      cam = view.camera
    if (car.parent !== this.scene) this.scene.add(car)
    car.position.set(p.x, 0.026 + lift(p), p.z)
    car.rotation.set(p.nod, -p.a + p.yaw, p.tilt, 'YXZ')
    car.update(p.v * dt, p.boost, p.brake, 0, p.roll, h)
    car.worn(p, race.wrecked ? 1 : (1 - h.shape) * 0.85)
    car.visible = p.kind === 'apex' && !p.gone
    this.mine.visible = p.kind === 'cruiser' && !p.gone
    if (this.mine.visible) {
      this.mine.position.copy(car.position)
      this.mine.rotation.copy(car.rotation)
      this.mine.worn({ dents: p.dents, wear: p.wear, wreck: race.wrecked || p.dead })
      this.mine.flash(blink(t, 0), p.v * dt, race.wrecked || p.dead)
    }
    const nose = p.a - p.yaw
    this.muzzle.visible = p.flash > 0.03
    this.muzzle.position.set(
      p.x - Math.cos(nose) * 1.2 + Math.sin(nose) * 0.35,
      1.18,
      p.z - Math.sin(nose) * 1.2 - Math.cos(nose) * 0.35,
    )
    const focus = race.foot || p
    this.cops.forEach((o, i) => {
      const c = race.bots[i]
      o.visible = !!c && Math.hypot(c.x - focus.x, c.z - focus.z) < 315
      if (!o.visible) return
      o.position.set(c.x, lift(c), c.z)
      o.rotation.set(c.nod, -c.a + c.yaw, c.tilt, 'YXZ')
      o.worn(c)
      o.fire(c)
      o.flash(blink(t, i), c.v * dt, !!c.wreck)
    })
    this.items.forEach((o, i) => {
      const item = race.packages[i]
      o.visible = !item.taken
      o.position.set(item.x, 2 + 0.38 * Math.sin(t * 3), item.z)
      o.rotation.y = t * 2
    })
    this.road(p, h, race.bots, t)
    this.fx.step(race, dt)
    this.commuters.draw(race)
    this.wheel.rotation.z = t * 0.082
    this.people.draw(race, t)
    if (race.foot) {
      this.people.follow(cam, race, mode === 1)
      this.heading = p.a
      this.sky.position.copy(cam.position)
      view.renderer.render(this.scene, cam)
      return
    }
    const facing = course(p) - this.heading
    this.heading += Math.atan2(Math.sin(facing), Math.cos(facing)) * (1 - Math.exp(-(p.adrift ? 5 : 10) * dt))
    const jolt = this.recoil
    jolt.step(race, dt)
    const a = this.heading + (look ? Math.PI : 0),
      dx = Math.sin(a),
      dz = -Math.cos(a)
    const near = mode === 1
    this.zoom = damp(this.zoom, Math.abs(p.v) / 70 + h.power * 0.51, 6, dt)
    const behind = (near ? 6.12 : 8.51) + Math.max(0, 0.79 - cam.aspect) * 5
    // Raise the camera slightly when a cruiser is directly under the chase view.
    const crowd = race.bots.some((c) => {
      const gap = (c.x - p.x) * dx + (c.z - p.z) * dz
      return gap > -10 && gap < -2 && Math.abs((c.x - p.x) * dz - (c.z - p.z) * dx) < 2.9
    })
    this.extra = damp(this.extra || 0, crowd ? 1.3 : 0, 6, dt)
    const height = (near ? 2.61 : 4.06) + this.extra
    const at = (d) => ({ x: p.x - dx * d, z: p.z - dz * d })
    let d = behind
    while (d > 1.5 && !clear(p, at(d), 0.45)) d -= 0.5
    const closer = Math.max(0, behind - d)
    const aside = jolt.across + jolt.rattle,
      along = closer > 0 ? jolt.along * 0.3 : jolt.along
    cam.position.set(
      at(d).x + dx * along - dz * aside,
      height + closer * 0.58 + race.shake * 0.3 * Math.sin(t * 61) - Math.abs(along) * 0.18,
      at(d).z + dz * along + dx * aside,
    )
    const ahead = closer > 0 ? Math.max(0, 11 - closer * 3) : 11
    cam.lookAt(p.x + dx * ahead, 1.12, p.z + dz * ahead)
    cam.rotateZ(-p.roll * 0.034 - jolt.roll + jolt.rattle * 0.12)
    cam.fov = 57 - jolt.punch * 7 + this.zoom * 12 + Math.max(0, 1.15 - cam.aspect) * 24
    cam.updateProjectionMatrix()
    this.sky.position.copy(cam.position)
    view.renderer.render(this.scene, cam)
  }
}
