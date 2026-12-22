import * as T from 'three'
import { V, geom, mesh, texture, random, box, group, lit, basic, glow, clamp } from './util.js'
export function asphalt() {
  const rng = random(428)
  const tex = texture(1024, 1024, (c, w, h) => {
    const pix = c.createImageData(w, h)
    for (let i = 0; i < w * h; i++) {
      const x = i % w
      const n = 100 + rng() * 61 + rng() ** 7 * 38 + Math.sin(x / 43) * 4 + Math.sin(x / 26) * 5
      pix.data.set([n, n, n, 255], i * 4)
    }
    c.putImageData(pix, 0, 0)
    for (let i = 0; i < 12000; i++) {
      c.fillStyle = rng() < 0.6 ? '#1109160c' : '#ffffff0b'
      c.fillRect(rng() * w, rng() * h, 1 + rng() ** 4 * 8, 1 + rng() * 74)
    }
    for (let i = 0; i < 20; i++) {
      const x = rng() * w,
        y = rng() * h
      c.lineWidth = 1.4
      c.strokeStyle = '#100a1570'
      c.beginPath()
      c.moveTo(x, y)
      for (let j = 1; j < 9; j++) c.lineTo(x + j * 5 + rng() * 8, y + j * 4 + rng() * 9)
      c.stroke()
    }
  })
  tex.wrapT = tex.wrapS = T.RepeatWrapping
  tex.anisotropy = 8
  return tex
}
// Loose ground with two worn wheel tracks per lane.
function loose(kind) {
  const sand = kind !== 'dirt',
    snow = kind === 'snow'
  const rng = random(sand ? 97 : 98)
  const tex = texture(1024, 1024, (c, w, h) => {
    const pix = c.createImageData(w, h)
    const base = snow ? [232, 240, 250] : sand ? [232, 199, 140] : [168, 116, 72]
    for (let i = 0; i < w * h; i++) {
      const x = i % w,
        y = Math.floor(i / w)
      const lane = Math.abs((((x / w) * 4) % 1) - 0.5)
      const rut = Math.exp(-(((lane - 0.24) / 0.09) ** 2))
      const ripple = sand ? Math.sin(y / 5 + Math.sin(x / 37) * 3) * 7 * (1 - rut) : 0
      const n = snow ? 0.93 + rng() * 0.09 - rut * 0.17 : 0.86 + rng() * 0.22 - rut * 0.16
      pix.data.set([base[0] * n + ripple, base[1] * n + ripple, base[2] * n + ripple, 255], i * 4)
    }
    c.putImageData(pix, 0, 0)
    for (let i = 0; i < (sand ? 900 : 5200); i++) {
      c.fillStyle = snow ? '#8fb0d626' : sand ? '#8a642f30' : rng() < 0.5 ? '#4a2d1a70' : '#e2bb8a58'
      c.beginPath()
      c.ellipse(rng() * w, rng() * h, 1 + rng() * 5, 1 + rng() * 3, rng() * 3, 0, 7)
      c.fill()
    }
  })
  return tex
}
function cobbles() {
  const rng = random(99)
  return texture(1024, 1024, (c, w, h) => {
    c.fillStyle = '#4b4344'
    c.fillRect(0, 0, w, h)
    const rows = 32,
      cols = 26
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const x = ((i + (j % 2) * 0.5) * w) / cols,
          y = (j * h) / rows
        const l = 118 + rng() * 74
        c.fillStyle = 'rgb(' + [l + 14, l + 2, l - 12].map(Math.round).join() + ')'
        for (const dx of [0, -w]) {
          c.beginPath()
          c.roundRect(x + dx + 2, y + 2, w / cols - 4, h / rows - 4, 7)
          c.fill()
          c.fillStyle = '#ffffff1c'
          c.fillRect(x + dx + 6, y + 4, w / cols - 13, 4)
          c.fillStyle = 'rgb(' + [l + 14, l + 2, l - 12].map(Math.round).join() + ')'
        }
      }
  })
}
function paving(surface) {
  if (!surface) return asphalt()
  const tex = surface === 'stone' ? cobbles() : loose(surface)
  tex.wrapT = tex.wrapS = T.RepeatWrapping
  tex.anisotropy = 8
  return tex
}
function tarmac(id, surface) {
  const m = basic(surface ? 0xd8d2cc : id === 1 ? 0x423865 : 0x555269, { map: paving(surface) })
  const source = { value: V() },
    direction = { value: V() },
    energy = { value: new T.Vector2() }
  m.update = (car, power, brake) => {
    source.value.copy(car.position)
    direction.value.set(0, 0, -1).applyQuaternion(car.quaternion)
    energy.value.set(power, brake)
  }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { source, direction, energy })
    s.vertexShader =
      'varying vec3 world;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nworld=position;')
    s.fragmentShader =
      'varying vec3 world; uniform vec3 source, direction; uniform vec2 energy;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
   #include <map_fragment>
   vec3 ray=normalize(world-cameraPosition);
   float sheen=pow(1.-min(abs(ray.y),1.),4.);
   float glare=pow(max(dot(normalize(ray.xz),vec2(.736,-.677)),0.),8.);
   float grain=texture2D(map,vMapUv*vec2(4.,2.)).r*1.9;
   diffuseColor.rgb+=${surface ? '.22*' : ''}sheen*(.28+grain)*(${id === 1 ? 'vec3(.034,.016,.089)' : 'vec3(.075,.05,.074)'}+glare*${id === 1 ? 'vec3(.23,.017,.121)' : 'vec3(.47,.17,.065)'});
   vec3 rel=world-source;
   float z=dot(direction,rel);
   float x=dot(direction.zx*vec2(-1.,1.),rel.xz);
   float laneX=abs(vMapUv.x-.5)*2.;
   float az=abs(z+3.15);
   float reach=max(0.,1.-abs(rel.y)*.26);
   float pool=exp(-1.3*az-1.7*abs(abs(x)-.67))*reach;
   diffuseColor.rgb+=pool*(vec3(.16,.001,.009)*(.4+energy.y*3.)+energy.x*vec3(.002,.41,1.15));
   diffuseColor.rgb*=1.-.53*pow(laneX,6.);
   float along=vMapUv.y*13.;
   float lamps=abs(mod(along+22.,44.)-22.);
   ${
     id === 1
       ? `
   float beam=exp(-.13*abs(z-9.)-.69*abs(x)) * smoothstep(1.,5.,z) * reach;
   diffuseColor.rgb+=vec3(.33,.43,.72)*beam+vec3(.008,.085,.19)*exp(-.16*lamps)*pow(laneX,2.);
   `
       : `
   float shade=abs(mod(along+vMapUv.x*12.+22.,44.)-22.);
   diffuseColor.rgb*=1.-.29*(1.-smoothstep(.09,.34,shade))*smoothstep(.42,.8,vMapUv.x);
   `
   }
  `,
      )
  }
  return m
}
// Open ground beside the natural tracks: a verge you can drive on, a low fence
// at its edge and banks running down to the water or the valley floor.
function shoulders(tr, strip, batch) {
  const sand = tr.surface !== 'dirt'
  const look = {
    sand: {
      base: '#e9cd94',
      dots: ['#fff0c955', '#b98f5140', '#d9b27855'],
      soil: 0xffffff,
      bank: 0xd8c39c,
      rail: 0xe8dcc4,
      post: 0xb58a5a,
    },
    snow: {
      base: '#eef4fb',
      dots: ['#ffffff88', '#bcd2ea50', '#d5e4f470'],
      soil: 0xffffff,
      bank: 0xdbe6f2,
      rail: 0x8c5b3c,
      post: 0x6b442e,
    },
    dirt: {
      base: '#77823f',
      dots: ['#a8a94f66', '#48592b70', '#c5b25d50', '#5d713470'],
      soil: 0xf2e6cf,
      bank: 0x9b9a66,
      rail: 0x7a5634,
      post: 0x5c3f28,
    },
  }[tr.surface]
  const ground = texture(512, 512, (c, w, h) => {
    const rng = random(33)
    c.fillStyle = look.base
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 16000; i++) {
      c.fillStyle = look.dots[i % look.dots.length]
      c.fillRect(rng() * w, rng() * h, 1 + rng() * 3, 2 + rng() * (sand ? 3 : 9))
    }
  })
  ground.wrapS = ground.wrapT = T.RepeatWrapping
  ground.repeat.set(1, 1)
  const soil = basic(look.soil, { map: ground }),
    bank = basic(look.bank, { map: ground }),
    rail = lit(look.rail),
    post = lit(look.post)
  for (const s of [-1, 1]) {
    // Keep the winding consistent on both sides of the road.
    const band = (x, y, x2, y2, m, ...rest) => strip(x * s, y, x2 * s, y2, m, ...rest)
    band(9.6, 0.012, 15.6, -0.02, soil)
    band(15.6, -0.02, 21.6, 0.02, soil)
    band(21.6, 0.02, 30, -5, bank)
    band(30, -5, 58, -34, bank)
    band(20.62, 0.62, 20.62, 0.84, rail, 3)
    band(20.62, 0.24, 20.62, 0.44, rail, 3)
    for (let d = 0; d < tr.length; d += 4)
      batch.box(post, tr.point(d, s * 20.74, 0.45), tr.at(d).q, 0.16, 1, 0.16)
  }
}
export function road(scene, tr, batch) {
  const len = tr.length,
    night = tr.id === 1
  const white = basic(0xffefe1),
    yellow = basic(0xffc332),
    edge = basic(night ? 0x2beaff : 0xfe5343),
    dark = lit(0x282538),
    wall = lit(night ? 0x352a55 : 0x938b9d),
    metal = lit(0x5c5569)
  function strip(x, y, x2, y2, mat, step = 3, run = step, offset = 0) {
    const coords = [],
      uv = [],
      idx = [],
      n = Math.ceil(len / step)
    for (let i = 0; i < n; i++) {
      const d = (i * len) / n + offset,
        next = d + ((len / n) * run) / step
      const j = coords.length / 3
      for (const u of [d, next]) {
        coords.push(...tr.point(u, x, y).toArray(), ...tr.point(u, x2, y2).toArray())
        uv.push(0, u / 13, 1, u / 13)
      }
      idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2)
    }
    mat.side = T.DoubleSide
    mesh(scene, geom(coords, uv, idx), mat)
  }
  const roadMat = tarmac(tr.id, tr.surface)
  strip(-10.6, 0, 10.6, 0, roadMat)
  strip(-10.6, -0.65, 10.6, -0.65, dark)
  if (!tr.surface)
    for (let i = -1; i <= 1; i++) strip(i * 4.65 - 0.086, 0.022, i * 4.65 + 0.086, 0.022, white, 12, 5)
  if (tr.verge) shoulders(tr, strip, batch)
  else
    for (let s of [-1, 1]) {
      const band = (x, y, x2, y2, m, ...rest) => strip(x * s, y, x2 * s, y2, m, ...rest)
      band(9.08, 0.024, 9.25, 0.024, white)
      band(9.33, 0.026, 9.97, 0.026, edge)
      band(9.33, 0.031, 9.97, 0.031, white, 5, 2.5)
      band(10, -0.67, 10, 0.69, wall)
      band(10, 0.69, 10.65, 0.69, metal)
      band(10.64, 0.69, 10.64, -0.66, dark)
      band(9.98, 0.096, 9.98, 0.346, dark)
      band(9.966, 0.38, 9.966, 0.43, night ? edge : yellow)
      band(9.99, 0.71, 9.99, 0.93, dark)
      band(9.96, 0.935, 10.34, 0.935, metal)
      band(9.98, 0.747, 9.98, 0.882, night ? edge : white, 12, 3)
      for (let d = 0; d < len; d += 6)
        batch.box(metal, tr.point(d, s * 10.24, 0.9), tr.at(d).q, 0.21, 0.62, 0.18)
    }
  // Bridges bring their own piers.
  const bridged = (d) => tr.bridges?.some(([from, to]) => d > from && d < to)
  if (!tr.verge)
    for (let d = 0; d < len; d += 30)
      if (!bridged(d)) batch.box(dark, tr.point(d, 0, -41), tr.at(d).q, 9, 81, 3)
  const check = texture(64, 64, (c) => {
    c.fillStyle = 'white'
    c.fillRect(0, 0, 64, 64)
    c.fillStyle = '#171324'
    c.fillRect(0, 0, 32, 32)
    c.fillRect(32, 32, 32, 32)
  })
  check.wrapS = T.RepeatWrapping
  check.repeat.x = 13
  const line = mesh(scene, new T.PlaneGeometry(19.41, 1.42), basic(0xffffff, { map: check }))
  tr.place(line, 0, 0, 0.034)
  line.rotateX(-Math.PI / 2)
  const gate = group(scene)
  tr.place(gate, 0)
  for (const s of [-1, 1]) {
    box(gate, dark, 10 * s, 3.91, 0, 0.96, 7.81, 1.16)
    box(gate, yellow, 9.69 * s, 3.91, 0.6, 0.19, 7.81, 0.04)
  }
  box(gate, dark, 0, 7.33, 0, 21.42, 2.15, 1.21)
  box(gate, yellow, 0, 6.26, 0.62, 21.42, 0.089, 0.06)
  const board = texture(2048, 192, (c, w, h) => {
    c.fillStyle = '#101021'
    c.fillRect(0, 0, w, h)
    c.fillStyle = 'white'
    c.textAlign = 'center'
    c.font = 'italic 1000 134px Arial'
    c.fillText('APEX', 785, 144)
    c.fillStyle = '#ffea18'
    c.fillText('RUSH', 1225, 144)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 10; j++) {
        if ((i + j) % 2) continue
        for (const x of [0, w - 480]) c.fillRect(x + j * 48, i * 48, 48, 48)
      }
  })
  mesh(gate, new T.PlaneGeometry(21.4, 2), basic(0xffffff, { map: board }), 0, 7.35, 0.615)
  const chev = texture(256, 128, (c) => {
    c.fillStyle = '#100f20'
    c.fillRect(0, 0, 256, 128)
    c.fillStyle = '#ffeb1c'
    for (let i of [10, 94, 178]) {
      c.beginPath()
      c.moveTo(i, 8)
      c.lineTo(i + 40, 8)
      c.lineTo(i + 72, 64)
      c.lineTo(i + 40, 120)
      c.lineTo(i, 120)
      c.lineTo(i + 32, 64)
      c.fill()
    }
  })
  const sign = basic(0xffffff, { map: chev, side: T.DoubleSide }),
    plane = new T.PlaneGeometry(1, 1)
  for (let d = 17; d < len; d += 12) {
    const a = tr.at(d)
    if (Math.abs(a.curve) < 0.0051) continue
    const s = Math.sign(a.curve)
    const q = a.q.clone().multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), s * 0.91))
    batch.add(plane, sign, tr.point(d, -s * (tr.edge + 0.92), 2.19), q, V(s * 4.25, 1.9, 1))
    batch.box(dark, tr.point(d, -s * (tr.edge + 0.92), 1), q, 0.12, 1.35, 0.12)
  }
  // Read distances from curvature peaks, including turns across the lap seam.
  const peaks = []
  for (let d = 0; d < len; d++) {
    const k = Math.abs(tr.sample(d).curve)
    if (k < 0.013 || k <= Math.abs(tr.sample(d - 1).curve) || k < Math.abs(tr.sample(d + 1).curve)) continue
    peaks.push({ d, k })
  }
  const turns = []
  for (const peak of peaks.sort((a, b) => b.k - a.k)) {
    if (turns.every((d) => Math.abs(tr.gap(d, peak.d)) > 125)) turns.push(peak.d)
  }
  for (const metres of [100, 50]) {
    const map = texture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#141224'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = metres === 100 ? '#ffffff' : '#ffca27'
      ctx.fillRect(6, 6, w - 12, h - 12)
      ctx.fillStyle = '#141224'
      ctx.textAlign = 'center'
      ctx.font = '900 118px Arial'
      ctx.fillText(String(metres), 128, 106)
    })
    const panel = basic(0xffffff, { map })
    for (const turn of turns) {
      const d = turn - metres
      const x = -Math.sign(tr.sample(turn).curve) * (tr.edge + 0.77)
      const { q } = tr.at(d)
      batch.add(plane, panel, tr.point(d, x, 4.16), q, V(3.6, 1.8, 1))
      batch.box(dark, tr.point(d, x, 1.78), q, 0.14, 3.42, 0.14)
    }
  }
  const rampSkin = texture(256, 512, (c) => {
    c.fillStyle = '#222139'
    c.fillRect(0, 0, 256, 512)
    c.fillStyle = '#ffde16'
    c.fillRect(3, 0, 10, 512)
    c.fillRect(243, 0, 10, 512)
    for (let i = 0; i < 6; i++) {
      c.beginPath()
      c.moveTo(34, 64 + i * 79)
      c.lineTo(128, 15 + i * 79)
      c.lineTo(222, 64 + i * 79)
      c.lineWidth = 23
      c.strokeStyle = i % 2 ? 'white' : '#ffec17'
      c.stroke()
    }
  })
  const rampMat = basic(0xffffff, { map: rampSkin, side: T.DoubleSide })
  for (const r of tr.ramps) {
    const points = [],
      uv = [],
      indices = []
    for (let i = 0; i <= 16; i++) {
      for (let s of [-1, 1])
        points.push(...tr.point(r.d - 16 + i, r.x + s * 2.68, 0.027 + 0.138 * i).toArray())
      uv.push(0, i / 16, 1, i / 16)
      let a = i * 2
      if (i) indices.push(a - 2, a - 1, a, a - 1, a + 1, a)
    }
    mesh(scene, geom(points, uv, indices), rampMat)
    for (let s of [-1, 1])
      for (let i = 0; i < 16; i++)
        batch.box(
          dark,
          tr.point(r.d - 15.5 + i, r.x + s * 2.63, 0.069 * i),
          tr.at(r.d - 15.5 + i).q,
          0.1,
          0.138 * i + 0.14,
          1.2,
        )
  }
  const cyan = basic(0x13eaff),
    core = basic(0xe5ffff)
  for (const p of tr.pickups) {
    const holder = group(scene)
    tr.place(holder, p.d, p.x, 1.42)
    p.obj = group(holder)
    const ring = mesh(p.obj, new T.TorusGeometry(0.83, 0.064, 6, 6), cyan)
    ring.rotation.z = Math.PI / 2
    const shape = new T.Shape(
      [
        [-0.05, 0.565],
        [0.28, 0.565],
        [0.034, 0.076],
        [0.294, 0.076],
        [-0.224, -0.599],
        [-0.057, -0.059],
        [-0.319, -0.059],
      ].map(([x, y]) => new T.Vector2(x, y)),
    )
    mesh(p.obj, new T.ExtrudeGeometry(shape, { depth: 0.065, bevelEnabled: false }), core)
    glow(holder, 0x00cfff, 0, 0, 0, 3.6, 3.6, 0.67)
    p.holder = holder
  }
  return roadMat.update
}
