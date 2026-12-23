import { lift } from './contact.js'
import { Recoil, course } from './recoil.js'
import { People } from './people.js'
import { Commuters } from './commuters.js'
import * as T from 'three'
import { V, texture, mesh, lit, basic, group, box, glow, Batch, clamp, damp, random } from './util.js'
import { cruiser } from './patrol.js'
import { headlights, overhead } from './view.js'
import { sky } from './sky.js'
import { asphalt, concrete, grain, solidStone } from './matter.js'
import { flats, office, shops } from './walls.js'
import { neonSigns, quat } from './scenery.js'
import { palm } from './flora.js'
import { Effects } from './effects.js'
import { city, STEP, N, LIMIT, clear, district } from './chase.js'

const GAP = STEP / 4,
  HANG = 8.7
const blink = (t, i) => 0.5 + 0.5 * Math.sin(t * 12 + i * 2.1)
// Rain has just stopped: dark asphalt, painted lines and puddles that hold the
// lights of the street.
function streetSurface(scene) {
  const { map, normalMap } = asphalt()
  const m = new T.MeshStandardMaterial({ color: 0xc4c4c6, map, normalMap, roughness: 0.62 })
  m.normalScale.setScalar(0.8)
  const flash = Array.from({ length: 5 }, () => new T.Vector3(9000, 9000, 0)),
    car = new T.Vector4(),
    power = new T.Vector2(),
    mirror = { value: null },
    mirrorView = { value: new T.Matrix4() }
  m.reflect = (picture) => {
    mirror.value = picture?.texture ?? null
    if (picture) mirrorView.value = picture.matrix
    if (!!m.defines.MIRROR !== !!picture) {
      if (picture) m.defines.MIRROR = 1
      else delete m.defines.MIRROR
      m.needsUpdate = true
    }
  }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      flash: { value: flash },
      car: { value: car },
      power: { value: power },
      grain: { value: grain() },
      mirror,
      mirrorView,
    })
    s.vertexShader =
      'varying vec3 world;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nworld=(modelMatrix*vec4(position,1.)).xyz;',
      )
    s.fragmentShader =
      `varying vec3 world;uniform vec3 flash[5];uniform vec4 car;uniform vec2 power;uniform sampler2D grain,mirror;uniform mat4 mirrorView;
      float puddle,polish;
      float bar(float d,float w,float px){return smoothstep(w+px,w-px,abs(d))*clamp(w/max(px,.001)+.3,0.,1.);}\n` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `vec2 p=world.xz;
          vec2 px=fwidth(p);
          float fine=max(px.x,px.y);
          vec3 g1=texture2D(grain,p/47.).rgb,g2=texture2D(grain,p/11.).rgb,g3=texture2D(grain,p/2.3).rgb;
          vec3 skin=diffuseColor.rgb*texture2D(map,p/3.).rgb*(.72+.5*g1.g);
          // Place within the block: a runs along the street, c across it.
          vec2 c2=mod(p+71.,142.)-71.;
          bool vert=abs(c2.x)<abs(c2.y);
          float c=vert?c2.x:c2.y,a=vert?c2.y:c2.x,ac=abs(c),aa=abs(a);
          float street=smoothstep(19.5,18.5,ac);
          float mid=step(aa,72.)*step(19.,aa);
          float worn=exp(-pow((abs(mod(ac,7.8)-3.9)-.85)/.45,2.))*street;
          skin*=1.-worn*.16;
          float crack=smoothstep(.03,.008,abs(g2.g-.5))*smoothstep(.55,.7,g1.b);
          skin*=1.-crack*.7;
          float chip=smoothstep(.2,.48,g3.b*.55+g2.b*.45);
          float from=aa-19.;
          float white=bar(ac-15.6,.085,fine)*step(3.,from);
          white=max(white,bar(ac-7.8,.08,fine)*step(3.,from)*step(abs(mod(a,11.)-5.5),2.7));
          white=max(white,bar(aa-24.,.15,fine)*step(ac,15.6));
          white=max(white,step(abs(aa-20.8),1.78)*step(ac,15.7)*smoothstep(.37+fine,.37-fine,abs(mod(c,1.61)-.805)));
          float amber=bar(ac-.15,.065,fine)*step(5.,from);
          vec3 paint_=mix(vec3(.6,.6,.58),vec3(.62,.36,.05),amber);
          skin=mix(skin,paint_*(.75+.3*g3.r),clamp(white+amber,0.,1.)*chip*mid*.92);
          puddle=smoothstep(.44,.63,g1.r*.6+g2.r*.4+.07*smoothstep(12.,18.,ac));
          polish=.16+worn*.1;
          skin*=mix(.66,.36,puddle);
          diffuseColor.rgb=skin;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor=mix(clamp(roughness-polish,.05,1.),.07,puddle);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          'vec3 even=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,even,puddle*.95));',
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          vec2 rel=p-car.xy;
          float fwd=dot(rel,car.zw);
          float side=dot(rel,vec2(-car.w,car.z));
          vec3 light=vec3(0.);
          // Lamps hang over the middle of every street, 35.5 metres apart.
          vec2 at=vec2(abs(mod(a,35.5)-17.75),c);
          light+=vec3(1.,.70,.44)*2.3*exp(-at.x*at.x*.007-at.y*at.y*.006)+vec3(.11,.09,.11);
          vec3 tint=mix(vec3(1.,.12,.42),vec3(.08,.62,1.),.5+.5*sin(floor((p.x+p.y)/37.)*2.4));
          light+=tint*.8*exp(-pow(abs(ac-19.)*.16,2.))*step(19.,aa);
          float pool=exp(-1.1*abs(fwd+3.3)-1.3*max(0.,abs(side)-.6));
          light+=pool*(vec3(1.9,.03,.02)*(.4+power.y*1.6)+power.x*vec3(.25,.6,3.4));
          for(int i=0;i<5;i++){
            vec2 d=p-flash[i].xy;
            float f=exp(-dot(d,d)*.011);
            light+=f*mix(vec3(.05,.16,1.5),vec3(1.7,.04,.07),flash[i].z)*.62;
          }
          totalEmissiveRadiance+=diffuseColor.rgb*light;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `#ifdef MIRROR
          vec4 mv=mirrorView*vec4(world,1.);
          vec2 mu=mv.xy/mv.w;
          vec3 bent=normalize((vec4(normal-even,0.)*viewMatrix).xyz+vec3(0.,1.,0.));
          mu+=bent.xz*.045;
          float fade=1./(1.+length(world-cameraPosition)*.02);
          vec3 seen=vec3(0.);
          for(int i=0;i<5;i++){
            float k=float(i)-2.;
            seen+=min(texture2D(mirror,mu+vec2(k*.0014,k*mix(.019,.004,puddle)*fade)).rgb,vec3(6.));
          }
          float shallow=pow(1.-max(0.,dot(normalize(vViewPosition),even)),5.);
          outgoingLight+=seen/5.*(.04+.66*shallow)*mix(.42,1.,puddle);
          #endif
          #include <opaque_fragment>`,
        )
  }
  const o = mesh(scene, new T.PlaneGeometry(1500, 1500).rotateX(-Math.PI / 2), m, 0, 0, 0)
  o.receiveShadow = true
  m.update = (p, h, cops, t) => {
    const a = p.a - p.yaw
    car.set(p.x, p.z, Math.sin(a), -Math.cos(a))
    power.set(h.power, p.brake ? 1 : 0)
    const near = cops.map((b, i) => ({ b, i, d: Math.hypot(p.x - b.x, p.z - b.z) })).sort((a, b) => a.d - b.d)
    flash.forEach((v, i) => {
      const n = near[i]
      if (n && !n.b.wreck) v.set(n.b.x, n.b.z, blink(t, n.i))
      else v.set(9000, 9000, 0)
    })
    return near
  }
  return m
}
let edgeSign
const labelEdge = () =>
  (edgeSign ??= basic(0xffffff, {
    map: texture(512, 128, (c, w, h) => {
      c.fillStyle = '#173f8a'
      c.fillRect(0, 0, w, h)
      c.strokeStyle = '#dfe6ef'
      c.lineWidth = 5
      c.strokeRect(6, 6, w - 12, h - 12)
      c.font = '700 74px Arial'
      c.textAlign = 'center'
      c.fillStyle = '#fff'
      c.fillText('←  RIHTIM  →', 256, 90, 475)
    }),
  }))
function layout(scene) {
  const batch = new Batch(scene),
    rng = random(805)
  const night = [0, 1, 2, 3].map((i) => office(i, true)),
    homes = [flats(0, true), flats(1, true), flats(3, true)],
    fronts = [0, 1, 2].map(shops),
    signs = neonSigns()
  const paving = solidStone(0x77767a, concrete(), 2.4, { roughness: 0.55 }),
    curb = solidStone(0xa09e9a, concrete(), 2),
    dark = lit(0x26272b, { roughness: 0.55 }),
    steel = lit(0x4b4e54, { metalness: 0.75, roughness: 0.4 }),
    lampHead = basic(0xffd3a0),
    red = basic(0xff2418),
    amber = lit(0xc98412, { roughness: 0.5 })
  lampHead.color.multiplyScalar(10)
  red.color.multiplyScalar(5)
  const tubes = [0xff2a78, 0x18c8ff].map((c) => {
    const m = basic(c)
    m.color.multiplyScalar(2.6)
    return m
  })
  const no = [0, 0, 0],
    plane = new T.PlaneGeometry(1, 1),
    pole = new T.CylinderGeometry(0.7, 1, 1, 10)
  for (const o of city.posts) {
    if (o.kind === 'tree') {
      palm(batch, rng, V(o.x, 0, o.z), 6.4 + rng() * 2.6)
      batch.box(curb, V(o.x, 0.12, o.z), no, 1.3, 0.24, 1.3)
      continue
    }
    const at = (out, h) => (o.horiz ? V(o.x, h, o.z + o.side * out) : V(o.x + o.side * out, h, o.z))
    const rot = [0, o.horiz ? 0 : Math.PI / 2, 0]
    batch.add(pole, steel, at(0, 4.3), no, V(0.11, 8.6, 0.11))
    batch.box(steel, at(1.3, 8.55), rot, 0.09, 0.08, 2.8)
    batch.box(steel, at(2.4, 8.55), rot, 0.28, 0.1, 0.9)
    batch.box(lampHead, at(2.4, 8.48), rot, 0.2, 0.03, 0.7)
  }
  for (const o of city.blocks) {
    const { x, z, w, d } = o
    const zone = district(o).name
    const low = zone === 'LİMAN' || zone === 'SANAYİ'
    const tube = tubes[rng() < 0.5 ? 0 : 1]
    batch.box(curb, V(x, 0.06, z), no, w + 5.3, 0.14, d + 5.3)
    batch.box(paving, V(x, 0.075, z), no, w + 4.9, 0.14, d + 4.9)
    if (o.type === 'park') {
      batch.box(dark, V(x, 0.7, z), no, w, 1.4, d)
      batch.box(tube, V(x, 1.42, z), no, w + 0.05, 0.05, d + 0.05)
      batch.box(lit(0x26331d, { roughness: 1 }), V(x, 1.4, z), no, w - 0.8, 0.12, d - 0.8)
      for (let i = 0; i < 4; i++)
        palm(batch, rng, V(x + (i % 2 ? 8 : -8), 1.4, z + (i < 2 ? 8 : -8)), 7 + rng() * 3)
      for (let i = 0; i < 3; i++)
        batch.add(
          new T.TorusGeometry(4, 0.09, 8, 48),
          tubes[i % 2],
          V(x, 6.4, z),
          [i * 0.53, 0, i * 0.65],
          V(1, 1, 1),
        )
      continue
    }
    // Shops at street level under a canopy.
    batch.box(fronts[Math.floor(rng() * 3)], V(x, 2.55, z), no, w, 5.1, d)
    batch.box(steel, V(x, 5.2, z), no, w + 1.1, 0.24, d + 1.1)
    if (rng() < 0.5) batch.box(tube, V(x, 5.03, z), no, w + 1.14, 0.05, d + 1.14)
    for (const side of [-1, 1])
      for (const horiz of [true, false]) {
        const l = horiz ? w : d
        if (l <= 31) continue
        const a = (horiz ? 0 : Math.PI / 2) + (side < 0 ? Math.PI : 0)
        const place = (u, out, h) =>
          horiz ? V(x + u, h, z + side * (d / 2 + out)) : V(x + side * (w / 2 + out), h, z + u)
        for (let u = -l / 2 + 9; u < l / 2 - 6; u += 15 + rng() * 9) {
          if (rng() < 0.3) continue
          const { m, tall } = signs[Math.floor(rng() * signs.length)]
          if (tall) {
            batch.add(plane, m, place(u, 1.15, 9.5 + rng() * 4), quat(a + Math.PI / 2), V(1.5, 6, 1))
            batch.box(steel, place(u, 0.4, 8.4), quat(a), 0.08, 0.08, 1.4)
          } else batch.add(plane, m, place(u, 0.62, 5.75), quat(a), V(5.2, 1.3, 1))
        }
      }
    const cols = Math.ceil(w / 40),
      rows = Math.ceil(d / 40)
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const px = x + w * ((i + 0.5) / cols - 0.5),
          pz = z + d * ((j + 0.5) / rows - 0.5)
        const h = (low ? 8 : 20) + rng() ** 1.74 * (low ? 25 : zone === 'MARİNA' ? 60 : 121)
        const sx = (w / cols) * (0.78 + 0.2 * rng()),
          sz = (d / rows) * (0.78 + 0.2 * rng())
        const wall = h > 38 ? night[Math.floor(rng() * 4)] : homes[Math.floor(rng() * 3)]
        batch.box(wall, V(px, h / 2 + 5.2, pz), no, sx, h, sz)
        batch.box(steel, V(px, h + 5.4, pz), no, sx + 0.3, 0.7, sz + 0.3)
        batch.box(dark, V(px + sx * 0.1, h + 6.8, pz), no, sx * 0.4, 2.6, sz * 0.34)
        if (h > 50 && rng() < 0.4) batch.box(tube, V(px, h + 5.8, pz), no, sx + 0.34, 0.1, sz + 0.34)
        if (h > 77) {
          batch.box(steel, V(px, h + 14, pz), no, 0.3, 17, 0.3)
          batch.box(red, V(px, h + 22.6, pz), no, 0.5, 0.5, 0.5)
        }
      }
  }
  // Street lamps on wires from house to house.
  for (let i = -N; i <= N; i++)
    for (let k = -4 * N; k < 4 * N; k++)
      for (const cross of [false, true]) {
        const at = (u, h) =>
            cross ? V((k + 0.5) * GAP, h, i * STEP + u) : V(i * STEP + u, h, (k + 0.5) * GAP),
          rot = [0, cross ? Math.PI / 2 : 0, 0]
        batch.box(dark, at(0, HANG + 0.35), rot, 44, 0.025, 0.025)
        batch.box(steel, at(0, HANG + 0.14), rot, 0.34, 0.2, 0.62)
        batch.box(lampHead, at(0, HANG + 0.02), rot, 0.26, 0.04, 0.5)
      }
  for (const s of [-1, 1])
    for (const hor of [false, true]) {
      const pos = (u, h) => (hor ? V(u, h, s * LIMIT) : V(s * LIMIT, h, u))
      const rot = [0, hor ? 0 : Math.PI / 2, 0]
      batch.box(curb, pos(0, 0.55), rot, 2 * LIMIT, 1.1, 0.5)
      batch.box(tubes[1], pos(0, 1.13), rot, 2 * LIMIT, 0.05, 0.12)
      for (let i = -N; i <= N; i++) {
        for (let j = -3; j <= 3; j++) batch.box(amber, pos(i * STEP + j * 4, 0.6), rot, 2.1, 0.92, 0.61)
        batch.box(steel, pos(i * STEP, 2.16), rot, 0.2, 3.1, 0.12)
        batch.add(
          plane,
          labelEdge(),
          pos(i * STEP, 3.5),
          [0, rot[1] + (s > 0 ? Math.PI : 0), 0],
          V(7, 1.75, 1),
        )
      }
    }
  batch.finish(230)
  const bay = lit(0x05080d, { roughness: 0.16 })
  mesh(scene, new T.PlaneGeometry(3100, 3100).rotateX(-Math.PI / 2), bay, 0, -2, 0)
  // Far shore: lit windows across the water.
  const far = new Batch(scene)
  for (let i = 0; i < 260; i++) {
    const a = rng() * 7,
      r = 900 + rng() * 260,
      h = 20 + rng() ** 2 * 130
    far.box(night[i % 4], V(Math.sin(a) * r, h / 2 - 4, Math.cos(a) * r), [0, a, 0], 30 + rng() * 30, h, 26)
  }
  far.finish(700)
  const wheel = group(scene)
  wheel.position.set(636, 37, 351)
  wheel.rotation.y = -Math.PI / 2
  for (const radius of [34, 32, 4])
    mesh(wheel, new T.TorusGeometry(radius, 0.22, 8, 90), radius === 32 ? tubes[0] : tubes[1])
  for (let j = 0; j < 18; j++) {
    const a = (j * Math.PI) / 9
    box(wheel, steel, 0, 0, 0, 0.12, 66, 0.12, 0, 0, a)
    box(wheel, j % 2 ? dark : steel, Math.cos(a) * 34, Math.sin(a) * 34, 0, 3, 2.3, 2.2)
  }
  return wheel
}
export class CityView {
  constructor(renderer, fine) {
    this.scene = new T.Scene()
    this.sky = sky(
      this.scene,
      {
        id: 'city',
        light: {
          night: true,
          sun: [35, 48],
          color: 0x9fb2ee,
          power: 0.24,
          city: 0xff7d52,
          cityGlow: 0.13,
          haze: 2,
          exposure: 1.35,
          ambient: 1.2,
          probe: 3.2,
          bloom: 0.12,
          saturation: 1.02,
          contrast: 1.06,
          hills: 0,
        },
      },
      renderer,
      fine,
    )
    this.road = streetSurface(this.scene)
    this.wheel = layout(this.scene)
    this.sky.probe(this.scene, V(3.8, 2.2, 190))
    this.above = overhead(this.scene)
    // Two moving lamps carry the red and blue of the nearest police car.
    this.beacons = [0xff1a2e, 0x2a5cff].map((c) => {
      const o = new T.PointLight(c, 0, 26, 1.6)
      this.scene.add(o)
      return o
    })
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
    const gold = basic(0xffc21f)
    gold.color.multiplyScalar(1.8)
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
    this.cut = true
  }
  draw(view, race, t, dt, mode, look) {
    const { player: p, handling: h } = race,
      car = view.car,
      cam = view.camera
    if (car.parent !== this.scene) this.scene.add(car)
    if (!car.beam) headlights(this.scene, car)
    car.beam.visible = true
    if (this.cut) view.picture.cut()
    this.cut = false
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
    const units = this.road.update(p, h, race.bots, t)
    this.beacons.forEach((o, i) => {
      const n = units.find((n) => !n.b.wreck && n.d < 60)
      o.intensity = n ? 60 * (i ? 1 - blink(t, n.i) : blink(t, n.i)) ** 2 : 0
      if (n) o.position.set(n.b.x + (i ? 0.4 : -0.4), 2, n.b.z)
    })
    const bodies = [p.kind === 'cruiser' ? this.mine : car, ...units.map((n) => this.cops[n.i])].filter(
      (o) => o?.visible && o.position.distanceTo(cam.position) < 45,
    )
    const from = race.foot || p
    // The three street lamps nearest to the player.
    const row = (v) => Math.round(v / STEP) * STEP,
      lengthwise = Math.abs(from.x - row(from.x)) < Math.abs(from.z - row(from.z)),
      k = Math.round((lengthwise ? from.z : from.x) / GAP - 0.5)
    this.above(
      [k - 1, k, k + 1].map((i) =>
        lengthwise ? V(row(from.x), HANG, (i + 0.5) * GAP) : V((i + 0.5) * GAP, HANG, row(from.z)),
      ),
      250,
    )
    const spot = () => V(0, 0, -17).applyQuaternion(cam.quaternion).setY(0).add(cam.position).setY(0)
    this.fx.step(race, dt)
    this.commuters.draw(race)
    this.wheel.rotation.z = t * 0.082
    this.people.draw(race, t)
    if (race.foot) {
      this.people.follow(cam, race, mode === 1)
      this.heading = p.a
      view.mirror.lay(V(0, 0, 0), V(0, 1, 0))
      view.show(this.scene, this.sky, dt, spot(), bodies, this.road, 34)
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
    view.mirror.lay(V(0, 0, 0), V(0, 1, 0))
    view.show(this.scene, this.sky, dt, spot(), bodies, this.road, 38)
  }
}
