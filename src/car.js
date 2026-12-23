import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, texture, mesh, group, box, lit, basic, glow, clamp, mix } from './util.js'
import { FRONT, FRONT_R, REAR, REAR_R, SALOON, coupeModel, flip, rail, widthAt } from './body.js'

// Bake the stationary trim and body panels into one draw per material.
export function bake(p, spare = []) {
  p.updateMatrixWorld()
  const buckets = new Map()
  for (const o of [...p.children]) {
    if (!o.isMesh || spare.includes(o)) continue
    const g = o.geometry.clone()
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()])
    for (const name of Object.keys(g.attributes)) if (!/position|normal/.test(name)) g.deleteAttribute(name)
    g.applyMatrix4(o.matrix)
    if (!buckets.has(o.material)) buckets.set(o.material, [])
    buckets.get(o.material).push(g)
    p.remove(o)
  }
  for (const [m, gs] of buckets) {
    const o = mesh(p, mergeGeometries(gs), m)
    o.castShadow = !m.userData.light
    o.receiveShadow = true
  }
}
// Press dents into a set of meshes. The folds depend on the place alone, so
// panels crumple without tearing and the light follows the bent metal. The
// original shape is kept for repairs.
const corner = (i, j, k) => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function folded(x, y, z, cell) {
  x /= cell
  y /= cell
  z /= cell
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z)
  const ease = (t) => t * t * (3 - 2 * t)
  const u = ease(x - i),
    v = ease(y - j),
    w = ease(z - k)
  const row = (b, c) => mix(corner(i, b, c), corner(i + 1, b, c), u)
  return mix(mix(row(j, k), row(j + 1, k), v), mix(row(j, k + 1), row(j + 1, k + 1), v), w)
}
// Large buckles with a sharper crease across them, between 0 and 1.
const buckle = (x, y, z) =>
  0.62 * folded(x, y * 1.3, z, 0.44) + 0.38 * (1 - Math.abs(2 * folded(x + 7, y, z + 3, 0.23) - 1))
const crumples = new WeakMap()
function crumple(base) {
  let c = crumples.get(base)
  if (c) return c
  c = new Float32Array((base.length / 3) * 4)
  const e = 0.012
  for (let i = 0; i < base.length / 3; i++) {
    const x = base[i * 3],
      y = base[i * 3 + 1],
      z = base[i * 3 + 2],
      n = buckle(x, y, z)
    c.set(
      [n, (buckle(x + e, y, z) - n) / e, (buckle(x, y + e, z) - n) / e, (buckle(x, y, z + e) - n) / e],
      i * 4,
    )
  }
  crumples.set(base, c)
  return c
}
export function press(geometry, base, { x, z, power }) {
  const pos = geometry.attributes.position,
    normal = geometry.attributes.normal,
    folds = crumple(base)
  const spread = (0.5 + 0.62 * power) ** 2
  // Dominant face: bumpers fold lengthways, doors fold inwards.
  let px = -((x / 1.05) ** 3),
    pz = -((z / 2.36) ** 3)
  const size = Math.hypot(px, pz) || 1
  px /= size
  pz /= size
  const most = (v, from, reach) => clamp(v, from - reach, from + reach)
  for (let i = 0; i < pos.count; i++) {
    const bx = base[i * 3],
      by = base[i * 3 + 1],
      bz = base[i * 3 + 2]
    const w = Math.exp(-((bx - x) ** 2 + (bz - z) ** 2) / spread)
    if (w < 0.03) continue
    const n = folds[i * 4],
      push = power * 0.5 * w,
      depth = push * (0.45 + n),
      lift = (n - 0.62) * 0.7
    pos.setXYZ(
      i,
      most(pos.getX(i) + px * depth, bx, 0.42),
      Math.max(0.12, most(pos.getY(i) + lift * depth, by, 0.2)),
      most(pos.getZ(i) + pz * depth, bz, 0.62),
    )
    if (!normal) continue
    // How the depth changes from here to the neighbouring metal tilts it.
    const slope = (-2 * depth) / spread
    const gx = slope * (bx - x) + push * folds[i * 4 + 1],
      gy = push * folds[i * 4 + 2],
      gz = slope * (bz - z) + push * folds[i * 4 + 3]
    const nx = normal.getX(i),
      ny = normal.getY(i),
      nz = normal.getZ(i)
    const k = (px * nx + lift * ny + pz * nz) / Math.max(0.45, 1 + px * gx + lift * gy + pz * gz)
    const ax = nx - gx * k,
      ay = ny - gy * k,
      az = nz - gz * k,
      l = Math.hypot(ax, ay, az) || 1
    normal.setXYZ(i, ax / l, ay / l, az / l)
  }
  pos.needsUpdate = true
  if (normal) normal.needsUpdate = true
}
// Follows the scars of one simulated car. A new list means a new or mended car.
export function bodywork(meshes, onChange = () => {}) {
  const parts = meshes.map((o) => ({
    g: o.geometry,
    base: o.geometry.attributes.position.array.slice(),
    normal: o.geometry.attributes.normal.array.slice(),
  }))
  let source = null,
    applied = 0
  return (c) => {
    if (c.dents !== source) {
      if (applied)
        for (const { g, base, normal } of parts) {
          g.attributes.position.array.set(base)
          g.attributes.normal.array.set(normal)
          g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true
        }
      source = c.dents
      applied = 0
      onChange(null)
    }
    while (applied < source.length) {
      const dent = source[applied++]
      for (const { g, base } of parts) press(g, base, dent)
      onChange(dent)
    }
  }
}
export const rubber = lit(0x0b0b0c, { roughness: 0.82 }),
  tread = lit(0x101011, { roughness: 0.95 }),
  carbon = lit(0x141619, { roughness: 0.36 }),
  matt = lit(0x050506, { roughness: 0.9 }),
  gloss = lit(0x040405, { roughness: 0.09 }),
  metal = lit(0x8a8d92, { metalness: 1, roughness: 0.28 }),
  rim = lit(0x77797d, { metalness: 0.95, roughness: 0.3 }),
  disc = lit(0x7d7f82, { metalness: 1, roughness: 0.42 }),
  caliper = lit(0xb01208, { roughness: 0.35 }),
  cloth = lit(0x121214, { roughness: 0.93 }),
  suit = lit(0x7d1d16, { roughness: 0.85 }),
  helmet = lit(0xd8d9da, { roughness: 0.16 }),
  visor = lit(0x07080a, { roughness: 0.05 })
// Tinted glass: dark to look through, a mirror at shallow angles.
export const glass = lit(0x07090a, { roughness: 0.02, transparent: true, opacity: 0.44, side: T.DoubleSide })
glass.userData.light = true
glass.onBeforeCompile = (s) => {
  s.fragmentShader = s.fragmentShader.replace(
    '#include <opaque_fragment>',
    `float rimmed=pow(1.-abs(dot(normalize(vViewPosition),normal)),4.);
     diffuseColor.a=clamp(max(diffuseColor.a+rimmed*.6,max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b))),0.,1.);
     outgoingLight/=max(diffuseColor.a,.2);
     #include <opaque_fragment>`,
  )
}
// Darkness where the car meets the ground, which no shadow map resolves.
export const shadow = basic(0x020203, {
  map: texture(128, 256, (ctx) => {
    const pixels = ctx.createImageData(128, 256)
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 128; x++) {
        const dx = Math.max(0, Math.abs(x - 63.5) - 34)
        const dy = Math.max(0, Math.abs(y - 127.5) - 86)
        const a = clamp(1 - Math.hypot(dx / 30, dy / 42), 0, 1)
        pixels.data.set([255, 255, 255, 255 * a * a * (3 - 2 * a)], (128 * y + x) * 4)
      }
    ctx.putImageData(pixels, 0, 0)
  }),
  transparent: true,
  opacity: 0.86,
  depthWrite: false,
})
const lathe = (points, n) =>
  new T.LatheGeometry(
    points.map(([r, y]) => new T.Vector2(r, y)),
    n,
  ).rotateZ(-Math.PI / 2)
// Outside of the wheel is +x. R is the rolling radius, W half the width.
export function tire(detail, R = 0.389, W = 0.15) {
  const t = new T.Group(),
    n = detail ? 56 : 24
  const r = R * 0.735
  const add = (g, m) => mesh(t, g, m)
  // Sidewalls bulge, the shoulder is round, grooves run round the tread.
  const wall = [
    [r, -W * 0.86],
    [r + 0.012, -W * 0.97],
    [R * 0.88, -W * 1.05],
    [R * 0.965, -W],
    [R * 0.992, -W * 0.86],
    [R, -W * 0.74],
  ]
  add(lathe(wall, n), rubber)
  add(lathe(wall.map(([a, b]) => [a, -b]).reverse(), n), rubber)
  const grooves = [[R, -W * 0.74]]
  for (const k of [-0.42, 0, 0.42])
    grooves.push(
      [R, W * (k - 0.07)],
      [R - 0.009, W * (k - 0.05)],
      [R - 0.009, W * (k + 0.05)],
      [R, W * (k + 0.07)],
    )
  grooves.push([R, W * 0.74])
  add(lathe(grooves, n), tread)
  // Rim: outer lip, a deep barrel and the spokes.
  add(
    lathe(
      [
        [r - 0.03, -W * 0.8],
        [r - 0.03, W * 0.55],
        [r - 0.012, W * 0.8],
        [r - 0.012, W * 0.93],
        [r + 0.006, W * 0.95],
        [r + 0.008, W * 0.84],
      ],
      n,
    ),
    rim,
  )
  add(
    new T.CylinderGeometry(r - 0.03, r - 0.03, 0.01, n).rotateZ(Math.PI / 2).translate(-W * 0.6, 0, 0),
    matt,
  )
  add(new T.CylinderGeometry(R * 0.5, R * 0.5, 0.022, n).rotateZ(Math.PI / 2).translate(W * 0.02, 0, 0), disc)
  add(
    new T.CylinderGeometry(R * 0.24, R * 0.24, 0.06, 24).rotateZ(Math.PI / 2).translate(W * 0.08, 0, 0),
    matt,
  )
  const five = detail ? 10 : 7
  // One spoke: wide and deep at the hub, thin at the rim, curved inwards.
  const spoke = (a, twist) => {
    const pos = [],
      idx = [],
      steps = 5
    for (let i = 0; i <= steps; i++) {
      const u = i / steps,
        rad = R * 0.1 + (r - 0.022 - R * 0.1) * u,
        half = 0.021 - 0.009 * u,
        x = W * (0.55 + 0.33 * u * u),
        deep = 0.045 - 0.02 * u,
        turn = twist * u
      for (const [dx, k] of [
        [0, 0.55],
        [0, -0.55],
        [-deep * 0.35, -1],
        [-deep, -0.8],
        [-deep, 0.8],
        [-deep * 0.35, 1],
      ])
        pos.push(x + dx, rad * Math.cos(turn) - half * k * Math.sin(turn), rad * Math.sin(turn) + half * k)
      if (i)
        for (let k = 0; k < 6; k++) {
          const c = (i - 1) * 6 + k,
            d = (i - 1) * 6 + ((k + 1) % 6)
          idx.push(c, c + 6, d, d, c + 6, d + 6)
        }
    }
    let g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g = g.toNonIndexed()
    g.computeVertexNormals()
    add(g.rotateX(a), rim)
  }
  for (let i = 0; i < five; i++) {
    const a = (i * 2 * Math.PI) / five
    if (detail) {
      spoke(a - 0.07, -0.11)
      spoke(a + 0.07, 0.11)
    } else spoke(a, 0)
  }
  add(
    new T.CylinderGeometry(R * 0.15, R * 0.17, 0.05, 20).rotateZ(-Math.PI / 2).translate(W * 0.62, 0, 0),
    rim,
  )
  if (detail) {
    add(
      new T.CylinderGeometry(R * 0.07, R * 0.07, 0.03, 16).rotateZ(-Math.PI / 2).translate(W * 0.82, 0, 0),
      metal,
    )
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5
      add(
        new T.CylinderGeometry(0.009, 0.009, 0.02, 6)
          .rotateZ(-Math.PI / 2)
          .translate(W * 0.8, Math.cos(a) * R * 0.115, Math.sin(a) * R * 0.115),
        metal,
      )
    }
  }
  for (const m of [rim, matt]) m.side = T.DoubleSide
  bake(t)
  return t
}
export const tires = [tire(false), tire(true)]
const wheelSets = {
  true: [tire(true, FRONT_R, 0.132), tire(true, REAR_R, 0.165)],
  false: [tire(false, FRONT_R, 0.132), tire(false, REAR_R, 0.165)],
}
// Everything painted on or cut into the metal: shut lines, vents, lamps. It is
// worked out per pixel from the undamaged shape, so it stays sharp close up.
const shapes = `
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,e=b-a;return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.));}
float poly4(vec2 p,vec2 a,vec2 b,vec2 c,vec2 d){
  // Distance inside a convex outline, negative outside.
  vec2 e;float r=1e9;
  e=normalize(b-a);r=min(r,dot(p-a,vec2(-e.y,e.x)));
  e=normalize(c-b);r=min(r,dot(p-b,vec2(-e.y,e.x)));
  e=normalize(d-c);r=min(r,dot(p-c,vec2(-e.y,e.x)));
  e=normalize(a-d);r=min(r,dot(p-d,vec2(-e.y,e.x)));
  return r;
}`
const COUPE_CUTS = `
float gapLine(vec3 p,vec3 n){
  float d=1.;
  float w=abs(p.x);
  if(n.y<.72&&w>.6){
    vec2 q=p.zy;
    d=min(d,seg(q,vec2(-.80,.80),vec2(-.90,.50)));
    d=min(d,seg(q,vec2(-.90,.50),vec2(-.84,.285)));
    d=min(d,seg(q,vec2(-.84,.285),vec2(.36,.295)));
    d=min(d,seg(q,vec2(.36,.295),vec2(.47,.60)));
    d=min(d,seg(q,vec2(.47,.60),vec2(.40,.84)));
    d=min(d,seg(q,vec2(-1.86,.12),vec2(-1.96,.70)));
    d=min(d,seg(q,vec2(1.93,.12),vec2(2.02,.70)));
  }
  if(n.y>.4){
    vec2 q=vec2(w,p.z);
    d=min(d,seg(q,vec2(.545,-2.02),vec2(.60,-1.10)));
    d=min(d,seg(q,vec2(0.,-2.12),vec2(.545,-2.02)));
    d=min(d,seg(q,vec2(.70,.95),vec2(.735,2.24)));
    d=min(d,seg(q,vec2(.735,2.24),vec2(0.,2.30)));
  }
  return d;
}`
const COUPE_PAINT = `
  vec3 q=rest;
  float w=abs(q.x);
  vec3 nq=normalize(cross(dFdx(rest),dFdy(rest)));nq.y=abs(nq.y);
  // Wheel arches are cut out of the metal.
  float arch=min(length(q.zy-vec2(${FRONT.toFixed(3)},${FRONT_R}))-${(FRONT_R + 0.047).toFixed(3)},length(q.zy-vec2(${REAR.toFixed(3)},${REAR_R}))-${(REAR_R + 0.047).toFixed(3)});
  if(arch<0.&&w>.74&&q.y<.84)discard;
  float px=length(fwidth(rest))*.6;
  float gd=gapLine(q,nq);
  float gap=(1.-smoothstep(.0022,.0022+px,gd))*clamp(.0044/px,.12,1.);
  // Vents: side intake, bonnet outlets, front grilles.
  float vent=-1.;
  if(nq.y<.72&&w>.6)vent=max(vent,poly4(vec2(q.z,q.y),vec2(.56,.37),vec2(.93,.40),vec2(1.0,.72),vec2(.62,.66)));
  if(nq.y>.5){
    vent=max(vent,poly4(vec2(w,q.z),vec2(.16,-1.62),vec2(.44,-1.56),vec2(.47,-1.36),vec2(.13,-1.40)));
  }
  if(q.z<-2.2&&nq.y<.8)vent=max(vent,min(poly4(vec2(w,q.y),vec2(.13,.17),vec2(.71,.17),vec2(.77,.30),vec2(.17,.30)),1.));
  float hole=smoothstep(-px,px,vent);
  float slat=.5+.5*sin((nq.y>.5?q.z:q.y)*190.);
  // Headlamps: a dark lens with a thin light guide.
  float lens=-1.;
  if(q.z<-1.75&&nq.y>.22)lens=poly4(vec2(w,q.z),vec2(.47,-2.27),vec2(.80,-2.13),vec2(.90,-1.86),vec2(.60,-2.13));
  float lamp=smoothstep(-px,px,lens);
  float guide=smoothstep(.012+px,.012,abs(lens-.021))*step(q.z,-1.87);
  float sill=1.-smoothstep(.163-px,.163+px,q.y);
  if(q.z>2.3)sill=max(sill,smoothstep(px,-px,max(q.y-.338,w-.86+(q.y-.19)*.4)));
  float inside=step(w,.70)*step(-1.06,q.z)*step(q.z,.66)*step(q.y,.90)*step(.7,q.y);
  float black=clamp(hole+sill+inside,0.,1.);`
// The saloon: doors, bonnet, boot, grille, bumper vents and window line.
const SALOON_CUTS = `
float gapLine(vec3 p,vec3 n){
  float d=1.,w=abs(p.x);
  if(n.y<.72&&w>.6){
    vec2 q=p.zy;
    d=min(d,seg(q,vec2(-.90,.93),vec2(-.95,.52)));d=min(d,seg(q,vec2(-.95,.52),vec2(-.88,.30)));
    d=min(d,seg(q,vec2(-.88,.30),vec2(.92,.31)));
    d=min(d,seg(q,vec2(.12,.31),vec2(.16,.95)));
    d=min(d,seg(q,vec2(.92,.31),vec2(1.02,.62)));d=min(d,seg(q,vec2(1.02,.62),vec2(1.12,.95)));
    d=min(d,seg(q,vec2(-1.86,.16),vec2(-1.9,.72)));d=min(d,seg(q,vec2(1.88,.16),vec2(1.95,.74)));
    // Handles
    for(int i=0;i<2;i++){vec2 h=vec2(i==0?-.02:.92,.80);d=min(d,abs(seg(q,h,h+vec2(.13,.004))-.011)+.0015);}
  }
  if(n.y>.4){
    vec2 q=vec2(w,p.z);
    d=min(d,seg(q,vec2(.70,-2.12),vec2(.76,-1.02)));d=min(d,seg(q,vec2(0.,-2.32),vec2(.70,-2.12)));
    d=min(d,seg(q,vec2(.68,1.94),vec2(.66,2.40)));
  }
  if(p.z>2.35)d=min(d,seg(vec2(w,p.y),vec2(0.,.62),vec2(.80,.63)));
  return d;
}`
const wheelHole = (front, rear, r1, r2, gap) =>
  `min(length(q.zy-vec2(${front.toFixed(3)},${r1}))-${(r1 + gap).toFixed(3)},length(q.zy-vec2(${rear.toFixed(3)},${r2}))-${(r2 + gap).toFixed(3)})`
const SALOON_PAINT = `
  vec3 q=rest;
  float w=abs(q.x);
  vec3 nq=normalize(cross(dFdx(rest),dFdy(rest)));nq.y=abs(nq.y);
  float arch=${wheelHole(SALOON.front, SALOON.rear, SALOON.r, SALOON.r, 0.042)};
  if(arch<0.&&w>.7&&q.y<.84)discard;
  float px=length(fwidth(rest))*.6;
  float gap=(1.-smoothstep(.0024,.0024+px,gapLine(q,nq)))*clamp(.0048/px,.1,1.);
  float vent=-1.;
  if(q.z<-2.05&&nq.y<.85){
    vent=max(vent,poly4(vec2(w,q.y),vec2(-.1,.57),vec2(.42,.57),vec2(.46,.685),vec2(-.1,.69)));
    vent=max(vent,poly4(vec2(w,q.y),vec2(-.1,.25),vec2(.62,.25),vec2(.56,.40),vec2(-.1,.42)));
  }
  float hole=smoothstep(-px,px,vent);
  float slat=.5+.5*sin(q.y*330.);
  float lamp=0.,guide=0.;
  float black=clamp(hole+(1.-smoothstep(.215-px,.215+px,q.y)),0.,1.);`
// A foil wrap: the lower half of the picture goes on both flanks, the upper
// left on the bonnet, the upper right on the boot lid.
const DECAL = `
  vec4 foil=vec4(0.);
  float side=sign(q.x);
  if(nq.y<.72&&q.y<.97&&abs(q.z)<2.3)foil=texture2D(livery,vec2(.5-side*q.z/5.,clamp((q.y-.2)/.8,0.,1.)*.5));
  else if(nq.y>.6&&q.z<-1.2&&q.z>-2.&&w<.7)foil=texture2D(livery,vec2(.25-q.x*.34,.75+(q.z+1.6)*.6));
  else if(q.z>2.3&&q.y>.42&&q.y<.60&&w<.5)foil=texture2D(livery,vec2(.75+q.x*.48,.5+(q.y-.42)*2.7));
  diffuseColor.rgb=mix(diffuseColor.rgb,foil.rgb,foil.a);`
// rest0 keeps the undamaged shape for everything drawn by position.
export function metalwork(paint, [lines, marks], { soot = { value: 0 }, beams = { value: 0 }, livery } = {}) {
  paint.customProgramCacheKey = () => lines + marks + !!livery
  paint.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { soot, beams, livery })
    if (!livery) delete shader.uniforms.livery
    shader.vertexShader =
      'attribute vec3 rest0;varying vec3 rest;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrest=rest0;')
    shader.fragmentShader =
      'varying vec3 rest;uniform float soot,beams;uniform sampler2D livery;\n' +
      shapes +
      lines +
      '\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        ${marks}
        ${livery ? DECAL : ''}
        float grime=sin(q.x*9.+sin(q.z*7.))*sin(q.z*11.+q.y*13.)*.5+.5;
        vec2 rub=vec2(q.z*5.,(q.y+q.x*.35)*24.),rubAt=fract(rub)-.5;
        float rubbed=fract(sin(dot(floor(rub),vec2(12.9,78.2)))*43758.5);
        float scratch=step(.8,rubbed)*smoothstep(.13,.02,abs(rubAt.y+(rubbed-.9)*4.+rubAt.x*(fract(rubbed*37.)-.5)*.7))*smoothstep(.5,.2,abs(rubAt.x));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03),clamp(soot*(.3+grime*.85),0.,.93));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5),scratch*min(1.,soot*2.2)*.6);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.004+.02*slat*hole),max(black,gap));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012),lamp);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.8,max(black,gap));
        roughnessFactor=mix(roughnessFactor,.7,clamp(soot*.8,0.,1.));`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
        metalnessFactor*=1.-max(max(black,gap),max(lamp,min(1.,soot*.8)));`,
        )
        .replace(
          '#include <clearcoat_normal_fragment_maps>',
          `#include <clearcoat_normal_fragment_maps>
        // Metal flakes, faded before they get smaller than a pixel.
        vec3 cell=floor(q*520.);
        vec3 flake=fract(sin(vec3(dot(cell,vec3(12.9,78.2,37.7)),dot(cell,vec3(39.3,11.1,83.1)),dot(cell,vec3(73.1,52.2,9.1))))*43758.5)-.5;
        normal=normalize(normal+flake*.22*(1.-smoothstep(.15,1.1,px*520.)));`,
        )
        .replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
        material.clearcoat*=(1.-max(black,gap)*.96)*(1.-clamp(soot,0.,1.)*.75);
        #endif`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
        totalEmissiveRadiance+=vec3(1.,.97,.9)*guide*beams*4.;`,
        )
  }
}
export const lacquer = (color, metalness = 0.62) =>
  new T.MeshPhysicalMaterial({
    color,
    metalness,
    roughness: 0.36,
    clearcoat: 1,
    clearcoatRoughness: 0.025,
    side: T.DoubleSide,
  })
export const SALOON_METAL = [SALOON_CUTS, SALOON_PAINT]
export const keep = (g) => g.setAttribute('rest0', g.attributes.position.clone())
export function makeCar(color, hero = false) {
  const car = new T.Group(),
    body = group(car)
  const paint = lacquer(color)
  const led = basic(0xff1008),
    lampMat = basic(0xffffff)
  for (const m of [led, lampMat]) m.userData.light = true
  const wheels = [],
    jets = []
  const model = coupeModel()
  const both = (g, m) => {
    mesh(body, g, m)
    mesh(body, flip(g), m)
  }
  for (const [name, g] of Object.entries(model.shell)) mesh(body, g, { paint }[name])
  const canopy = { paint, pillar: gloss, window: glass, dark: gloss, deck: matt }
  for (const [name, g] of Object.entries(model.top)) mesh(body, g, canopy[name])
  mesh(body, model.tail.paint, paint)
  mesh(body, model.tail.panel, gloss)
  // Splitter and side skirts follow the lower edge of the body.
  const lower = []
  for (let i = 0; i < model.skin.length; i += 2) {
    const a = model.skin[i][0],
      b = model.skin[Math.min(i + 2, model.skin.length - 1)][0],
      c = model.skin[Math.max(i - 2, 0)][0]
    if (a[2] > 1.98) break
    const out = V(b[2] - c[2], 0, c[0] - b[0]).normalize()
    lower.push([a[0], a[1], a[2], [out.x, out.y, out.z]])
  }
  both(
    rail(lower, [
      [-0.12, 0.012],
      [0.022, 0.006],
      [0.034, -0.006],
      [0.03, -0.024],
      [-0.12, -0.028],
    ]),
    carbon,
  )
  // Lips round the wheel openings, following the flank.
  for (const [z0, r0] of [
    [FRONT, FRONT_R],
    [REAR, REAR_R],
  ]) {
    const path = []
    for (let i = 0; i <= 30; i++) {
      const a = -0.5 + (i / 30) * (Math.PI + 1)
      const z = z0 - Math.cos(a) * (r0 + 0.045),
        y = r0 + Math.sin(a) * (r0 + 0.045)
      if (y < 0.17) continue
      path.push([widthAt(model.skin, z, y), y, z, [1, 0, 0]])
    }
    both(
      rail(path, [
        [-0.05, 0.005],
        [0.005, 0.006],
        [0.009, 0],
        [0.005, -0.009],
        [-0.05, -0.008],
      ]),
      paint,
    )
    both(
      new T.CylinderGeometry(r0 + 0.052, r0 + 0.052, 0.4, 28, 1, true)
        .rotateZ(Math.PI / 2)
        .translate(0.76, r0, z0),
      matt,
    )
    both(new T.CircleGeometry(r0 + 0.052, 28).rotateY(Math.PI / 2).translate(0.57, r0, z0), matt)
  }
  matt.side = carbon.side = gloss.side = T.DoubleSide
  // Louvres over the engine between the buttresses.
  const slats = lit(0x060607, { roughness: 0.68 })
  for (let i = 0; i < 8; i++) {
    const z = 0.93 + i * 0.158,
      y = model.deck(z)
    box(body, slats, 0, y + 0.028, z, 0.98 + i * 0.024, 0.011, 0.125, 0.3)
    box(body, matt, 0, y + 0.004, z + 0.05, 0.98 + i * 0.024, 0.03, 0.012)
  }
  const foil = (y, z, chord, half, thick) => {
    const path = []
    for (let i = 0; i <= 14; i++) {
      const x = -half + (2 * half * i) / 14
      path.push([x, y + 0.01 * (1 - (x / half) ** 2), z, [0, 0, 1]])
    }
    const c = chord / 2,
      t = thick
    mesh(
      body,
      rail(path, [
        [-c, t],
        [-c * 0.92, t * 0.2],
        [-c * 0.4, -t * 0.7],
        [c * 0.4, -t * 1.2],
        [c * 0.98, -t * 2.2],
        [c, -t * 1.9],
        [c * 0.4, -t * 0.2],
        [-c * 0.4, t * 0.9],
        [-c * 0.85, t * 1.7],
      ]),
      carbon,
    )
  }
  foil(1.115, 2.34, 0.25, 0.97, 0.011)
  for (const s of [-1, 1]) {
    box(body, carbon, s * 0.56, 0.99, 2.27, 0.014, 0.25, 0.15, -0.25)
    box(body, carbon, s * 0.972, 1.105, 2.345, 0.01, 0.066, 0.27)
  }
  // Tail: four thin light bars across the whole width, name, exhausts, diffuser.
  const { width, z: panelZ } = model.tail
  const bars = [
    [0.79, 0.011, 0],
    [0.752, 0.006, 0.36],
    [0.72, 0.006, 0.4],
    [0.688, 0.006, 0.44],
    [0.656, 0.006, 0.48],
  ]
  for (const [y, h, from] of bars) {
    const x1 = width(y).x * 0.925
    const n = 8
    for (const s of [-1, 1])
      for (let i = 0; i < n; i++) {
        const a = from + ((x1 - from) * i) / n,
          b = from + ((x1 - from) * (i + 1)) / n,
          m = (a + b) / 2
        const zAt = (x) => width(y).z + 0.035 * (1 - (x / width(y).x) ** 4) - 0.055
        box(
          body,
          led,
          s * m,
          y,
          zAt(m),
          b - a + 0.002,
          h,
          0.02,
          0,
          -s * Math.atan2(zAt(a) - zAt(b), b - a) * -1,
        )
      }
  }
  const back = (g, m, x, y, z) => mesh(body, g.rotateX(Math.PI / 2), m, x, y, z)
  for (const s of [-1, 1]) {
    back(new T.CylinderGeometry(0.066, 0.062, 0.2, 28, 1, true), metal, s * 0.088, 0.385, 2.47)
    back(new T.CylinderGeometry(0.056, 0.052, 0.21, 28, 1, true), metal, s * 0.088, 0.385, 2.47)
    back(new T.RingGeometry(0.056, 0.066, 28).rotateX(-Math.PI / 2), metal, s * 0.088, 0.385, 2.57)
    back(new T.CircleGeometry(0.056, 24).rotateX(-Math.PI / 2), matt, s * 0.088, 0.385, 2.5)
  }
  metal.side = T.DoubleSide
  box(body, gloss, 0, 0.385, 2.475, 0.4, 0.16, 0.09)
  box(body, carbon, 0, 0.17, 2.35, 1.7, 0.016, 0.36, -0.2)
  for (let i = -4; i <= 4; i++) box(body, carbon, i * 0.17, 0.245, 2.42, 0.012, 0.15, 0.2, -0.1)
  // Floor and the space under the bonnet, so that no light shines through.
  box(body, matt, 0, 0.15, 0, 1.62, 0.05, 4.3)
  box(body, matt, 0, 0.45, -1.05, 1.1, 0.5, 0.06)
  box(body, matt, 0, 0.62, 0.7, 1.24, 0.7, 0.05)
  for (const s of [-1, 1]) {
    // Mirrors on thin arms.
    const arm = V(s * 0.98, 0.86, -0.62)
    box(body, gloss, arm.x, arm.y, arm.z, 0.22, 0.018, 0.05, 0, s * 0.2, s * 0.35)
    const shell = new T.SphereGeometry(1, 20, 14)
    const m = mesh(body, shell, paint, s * 1.1, 0.925, -0.6)
    m.scale.set(0.115, 0.062, 0.075)
    m.rotation.y = -s * 0.18
    const face = mesh(body, new T.CircleGeometry(1, 24), metal, s * 1.1, 0.925, -0.548)
    face.scale.set(0.098, 0.048, 1)
    face.rotation.y = -s * 0.18
  }
  cockpit(body)
  // Rear plate in the panel.
  bake(body)
  for (const o of body.children) if (o.material === paint) keep(o.geometry)
  const dents = bodywork([...body.children])
  const soot = { value: 0 },
    beams = { value: 0.6 }
  metalwork(paint, [COUPE_CUTS, COUPE_PAINT], { soot, beams })
  for (const s of [-1, 1])
    for (const z of [FRONT, REAR]) {
      const w = wheelSets[hero][z > 0 ? 1 : 0].clone()
      w.position.set(s * (z < 0 ? 0.885 : 0.9), z < 0 ? FRONT_R : REAR_R, z)
      w.rotation.order = 'YXZ'
      if (s < 0) w.rotation.y = Math.PI
      car.add(w)
      wheels.push(w)
    }
  car.worn = (c, level) => {
    dents(c)
    soot.value = level
  }
  const plate = basic(0xffffff, {
    map: texture(256, 64, (c) => {
      c.fillStyle = '#0c0d10'
      c.fillRect(0, 0, 256, 64)
      c.fillStyle = '#c9ccd2'
      c.font = 'italic 900 46px Arial'
      c.textAlign = 'center'
      c.letterSpacing = '9px'
      c.fillText('APEX', 131, 49)
    }),
  })
  mesh(body, new T.PlaneGeometry(0.33, 0.082), plate, 0, 0.57, panelZ + 0.008)
  for (const s of [-1, 1]) {
    const jet = group(body)
    jet.position.set(s * 0.088, 0.385, 2.5)
    const flame = basic(0x7fb8ff, {
      transparent: true,
      opacity: 0.75,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
    flame.color.multiplyScalar(2.4)
    mesh(jet, new T.ConeGeometry(0.05, 0.62, 12, 1, true), flame, 0, 0, 0.33).rotation.x = 1.571
    const heart = basic(0xffffff, { transparent: true, blending: T.AdditiveBlending, depthWrite: false })
    heart.color.multiplyScalar(3)
    mesh(jet, new T.ConeGeometry(0.026, 0.3, 10, 1, true), heart, 0, 0, 0.17).rotation.x = 1.571
    glow(jet, 0x3d7dff, 0, 0, 0.2, 0.75, 0.75)
    glow(jet, 0x2450ff, 0, 0, 0.55, 0.9, 0.6, 0.6)
    jet.visible = false
    jets.push(jet)
  }
  const shade = mesh(car, new T.PlaneGeometry(2.72, 5.7), shadow, 0, 0.012, 0)
  shade.rotation.x = -Math.PI / 2
  car.paint = paint
  car.model = model
  car.beams = beams
  car.update = (dist, boost, braking, air, lean, handling = null) => {
    for (const w of wheels) {
      const sign = Math.sign(w.position.x),
        front = w.position.z < 0
      w.rotation.x -= (sign * dist) / (front ? FRONT_R : REAR_R)
      w.rotation.y =
        (sign < 0 ? Math.PI : 0) + (front && handling ? handling.slide * 0.3 - handling.steering * 0.16 : 0)
    }
    body.position.y = handling?.spring || 0
    body.rotation.x = handling ? clamp(handling.acceleration * 0.00092, -0.029, 0.022) : 0
    for (const j of jets) {
      j.visible = boost
      j.scale.z = (0.88 + Math.random() * 0.55) * (handling?.turbo ? 1.6 : 1)
    }
    led.color.setRGB(1, 0.035, 0.015).multiplyScalar(braking ? 9 : 2.1)
    shade.visible = air < 0.15
    body.rotation.z = clamp(lean, -1, 1) * 0.031
  }
  car.update(0, false, false, 0, 0)
  return car
}
// Two bucket seats, the dashboard and the driver, seen through the glass.
function cockpit(body) {
  const seat = (x) => {
    box(body, cloth, x, 0.36, -0.02, 0.5, 0.13, 0.52, 0.1)
    box(body, cloth, x, 0.62, 0.3, 0.48, 0.56, 0.11, 0.28)
    for (const s of [-1, 1]) {
      box(body, cloth, x + s * 0.225, 0.62, 0.24, 0.07, 0.5, 0.17, 0.28)
      box(body, cloth, x + s * 0.235, 0.42, -0.02, 0.06, 0.14, 0.48, 0.1)
    }
    box(body, cloth, x, 0.945, 0.4, 0.25, 0.17, 0.09, 0.2)
  }
  seat(-0.36)
  seat(0.36)
  box(body, cloth, 0, 0.4, 0, 0.16, 0.24, 1.3)
  const dash = box(body, cloth, 0, 0.7, -0.78, 1.36, 0.16, 0.42, 0.1)
  dash.name = 'dash'
  box(body, cloth, -0.36, 0.8, -0.68, 0.36, 0.05, 0.22, 0.12)
  const ball = new T.SphereGeometry(1, 20, 14)
  const lump = (m, x, y, z, w, h, d, rx = 0) => {
    const o = mesh(body, ball, m, x, y, z)
    o.scale.set(w, h, d)
    o.rotation.x = rx
  }
  // Driver
  lump(helmet, -0.36, 0.965, 0.1, 0.125, 0.14, 0.15)
  lump(visor, -0.36, 0.97, 0.052, 0.115, 0.062, 0.115)
  lump(suit, -0.36, 0.66, 0.16, 0.21, 0.24, 0.13, 0.25)
  for (const s of [-1, 1]) lump(suit, -0.36 + s * 0.2, 0.68, -0.08, 0.055, 0.06, 0.24, -0.1)
  mesh(body, new T.TorusGeometry(0.165, 0.016, 8, 28), carbon, -0.36, 0.72, -0.42).rotation.x = -0.35
}
