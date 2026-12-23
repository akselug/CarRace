import * as T from 'three'
import { V, geom, mesh, texture, random, box, group, lit, basic, glow } from './util.js'
import { asphalt, cobbles, concrete, grain, loose, solidStone } from './matter.js'
import { soil } from './land.js'

const SKINS = {
  asphalt: { make: asphalt, color: 0xd6d4d1, rough: 0.86, metres: 3, bump: 0.8 },
  stone: { make: cobbles, color: 0xb9aea2, rough: 0.72, metres: 3.4, bump: 1.3 },
  dirt: { make: loose, color: 0xa9784f, rough: 0.96, metres: 3.6, bump: 1 },
  sand: { make: loose, color: 0xe3c492, rough: 0.95, metres: 4, bump: 0.7 },
  snow: { make: loose, color: 0xe9eef4, rough: 0.6, metres: 4, bump: 0.55 },
}
// What age and traffic do to each surface. m is the place on the road in metres:
// m.x across from the middle, m.y along the lap.
const WEAR = {
  asphalt: `
    float lane=mod(ax,4.65)-2.32;
    float worn=exp(-pow((abs(lane)-.82)/.38,2.));
    skin*=.80+.42*g1.r;
    skin*=1.-worn*.17;
    // Repairs: darker rectangles with a line of tar round them.
    float cell=floor(m.y/23.);
    vec4 r=fract(sin(cell*vec4(12.9,78.2,37.7,91.1))*43758.5);
    vec2 mid=vec2((r.x-.5)*13.,(cell+.5)*23.+(r.y-.5)*8.),half_=vec2(1.2+r.z*2.2,1.6+r.w*5.);
    vec2 away=abs(m-mid)-half_;
    float edge=max(away.x,away.y);
    float patch_=step(.42,r.w)*smoothstep(.02,-.02,edge);
    skin*=1.-patch_*.26;
    float tar=step(.42,r.w)*smoothstep(.045,.02,abs(edge+.01));
    float crack=smoothstep(.035,.008,abs(g2.g-.5))*smoothstep(.52,.7,g1.b)*smoothstep(.45,.6,g3.r);
    // Rubber left by braking cars.
    float rubber=smoothstep(.62,.86,texture2D(grain,vec2(m.x*.62,m.y/190.)).g)*smoothstep(.4,.62,texture2D(grain,vec2(.3,m.y/260.)).r);
    skin*=1.-.42*rubber;
    skin=mix(skin,vec3(.012),max(tar*.85,crack*.8));
    skin=mix(skin,dust*(.7+.5*g3.b),smoothstep(8.6,10.4,ax+(g2.r-.5)*1.7)*.62);
    polish=worn*.13+rubber*.14+tar*.35;
    // Road paint, chipped where tyres cross it.
    float along=mod(m.y,12.);
    float near_=min(ax,abs(ax-4.65));
    float line=smoothstep(.078+px.x,.078-px.x,near_)*smoothstep(5.+px.y,5.-px.y,abs(along-3.)*2.);
    line=max(line,smoothstep(.09+px.x,.09-px.x,abs(ax-9.12)));
    line*=clamp(.16/max(px.x,.08)+.35,0.,1.);
    line*=smoothstep(.2,.46,g3.b*.55+g2.b*.45)*.92;
    skin=mix(skin,vec3(.62,.61,.58)*(.8+.3*g3.r),line);
    polish+=line*.2;`,
  stone: `
    skin*=.72+.5*g1.r;
    float worn=exp(-pow((mod(ax,4.65)-2.32)/1.3,2.));
    skin*=1.+worn*.12;
    skin=mix(skin,dust*.6,smoothstep(.55,.8,g2.g)*.3+smoothstep(8.8,10.4,ax+(g2.r-.5)*1.6)*.5);
    polish=worn*.16;`,
  dirt: `
    float lane=mod(ax,4.65)-2.32;
    float worn=exp(-pow((abs(lane+(g1.r-.5)*.7)-.85)/.42,2.));
    skin*=.62+.6*g1.r;
    skin=mix(skin,skin*vec3(.66,.62,.6),worn*.75);
    skin=mix(skin,vec3(.13,.16,.05)*(.6+.8*g3.b),smoothstep(.62,.74,g2.r*.5+g3.g*.5)*(1.-worn)*smoothstep(1.5,.4,abs(ax-2.32)-1.2)*.55);
    polish=worn*.1;`,
  sand: `
    float lane=mod(ax,4.65)-2.32;
    float worn=exp(-pow((abs(lane+(g1.r-.5)*.9)-.85)/.45,2.));
    float wave=sin(m.y*5.2+sin(m.x*1.1)*1.8+g2.r*7.);
    skin*=.78+.36*g1.r+wave*.045*(1.-worn);
    skin*=1.-worn*.24;
    polish=worn*.12;`,
  snow: `
    float lane=mod(ax,4.65)-2.32;
    float worn=exp(-pow((abs(lane+(g1.r-.5)*.8)-.85)/.5,2.));
    skin*=.88+.16*g1.r;
    float ice=worn*smoothstep(.3,.65,g2.r);
    skin=mix(skin,vec3(.44,.51,.58)*(.7+.5*g3.b),ice*.72);
    skin=mix(skin,vec3(.1,.1,.11)*(.8+.5*g3.r),worn*smoothstep(.62,.72,g2.g)*.6);
    polish=ice*.4;`,
}
function tarmac(tr) {
  const kind = tr.surface || 'asphalt',
    skin = SKINS[kind],
    { map, normalMap } = skin.make()
  const wet = tr.wet || 0,
    natural = !!tr.verge
  const m = new T.MeshStandardMaterial({ color: skin.color, map, normalMap, roughness: skin.rough })
  m.normalScale.setScalar(skin.bump)
  const source = { value: V() },
    direction = { value: V() },
    energy = { value: new T.Vector2() },
    mirror = { value: null },
    mirrorView = { value: new T.Matrix4() }
  m.update = (car, power, brake) => {
    source.value.copy(car.position)
    direction.value.set(0, 0, -1).applyQuaternion(car.quaternion)
    energy.value.set(power, brake)
  }
  // A wet road shows the picture taken from below.
  if (wet)
    m.reflect = (picture) => {
      mirror.value = picture?.texture ?? null
      if (picture) mirrorView.value = picture.matrix
      if (!!m.defines.MIRROR !== !!picture) {
        if (picture) m.defines.MIRROR = 1
        else delete m.defines.MIRROR
        m.needsUpdate = true
      }
    }
  m.customProgramCacheKey = () => `road ${kind} ${wet} ${natural} ${tr.light.night}`
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      source,
      direction,
      energy,
      mirror,
      mirrorView,
      grain: { value: grain() },
      dust: { value: new T.Color(tr.dust ?? 0x6f675b) },
    })
    s.vertexShader =
      'varying vec3 world;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nworld=position;')
    s.fragmentShader =
      `varying vec3 world;uniform vec3 source,direction,dust;uniform vec2 energy;uniform sampler2D grain,mirror;uniform mat4 mirrorView;
      float polish,puddle;\n` +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `vec2 m=vMapUv*${skin.metres.toFixed(2)};
          vec2 px=fwidth(m);
          float ax=abs(m.x);
          vec3 g1=texture2D(grain,m/vec2(41.,97.)).rgb,g2=texture2D(grain,m/vec2(9.,21.)).rgb,g3=texture2D(grain,m/2.3).rgb;
          polish=0.;puddle=0.;
          ${natural ? 'if(ax+(g2.r-.5)*2.2+(g3.g-.5)*.5>9.95)discard;' : ''}
          vec3 skin=diffuseColor.rgb*texture2D(map,vMapUv).rgb;
          ${WEAR[kind]}
          ${
            wet
              ? `puddle=smoothstep(.40,.62,g1.g*.62+g2.r*.38+(${wet.toFixed(2)}-.5)*.5)*smoothstep(10.6,8.,ax);
          skin*=mix(.62,.36,puddle);`
              : ''
          }
          diffuseColor.rgb=skin;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor=clamp(roughness-polish${wet ? '-.36' : ''},.05,1.);
          roughnessFactor=mix(roughnessFactor,.07,puddle);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          'vec3 even=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,even,puddle*.94));',
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          vec3 rel=world-source;
          float z=dot(direction,rel);
          float x=dot(direction.zx*vec2(-1.,1.),rel.xz);
          float reach=max(0.,1.-abs(rel.y)*.26);
          float pool=exp(-1.1*abs(z+3.3)-1.3*max(0.,abs(x)-.6))*reach;
          totalEmissiveRadiance+=diffuseColor.rgb*pool*(vec3(1.9,.03,.02)*(${tr.light.night ? '.5' : '.06'}+energy.y*1.6)+energy.x*vec3(.25,.6,3.4));
          ${
            tr.light.night
              ? `// Street lamps on both sides, every 44 metres.
          float lamp=abs(mod(m.y+22.,44.)-22.);
          totalEmissiveRadiance+=diffuseColor.rgb*(vec3(1.,.70,.44)*2.4*exp(-lamp*lamp*.008-pow(abs(ax-7.6)*.13,2.))+vec3(.12,.09,.13));`
              : ''
          }`,
        )
        .replace(
          '#include <opaque_fragment>',
          `#ifdef MIRROR
          vec4 mv=mirrorView*vec4(world,1.);
          vec2 mu=mv.xy/mv.w;
          vec3 bent=normalize((vec4(normal-even,0.)*viewMatrix).xyz+vec3(0.,1.,0.));
          mu+=bent.xz*.05;
          float fade=1./(1.+length(world-cameraPosition)*.02);
          vec3 seen=vec3(0.);
          for(int i=0;i<5;i++){
            float k=float(i)-2.;
            seen+=min(texture2D(mirror,mu+vec2(k*.0014,k*mix(.017,.004,puddle)*fade)).rgb,vec3(6.));
          }
          float shallow=pow(1.-max(0.,dot(normalize(vViewPosition),even)),5.);
          outgoingLight+=seen/5.*(.035+.62*shallow)*mix(.38,1.,puddle);
          #endif
          #include <opaque_fragment>`,
        )
  }
  return m
}
// Names on the barriers. All of them are made up.
const BRANDS = [
  ['APEX RUSH', '#101216', '#f2f2ee', '#ffd21f'],
  ['TORKA YAĞ', '#b3170f', '#ffffff', '#ffffff'],
  ['ZENİT LASTİK', '#f1c40f', '#15161a', '#15161a'],
  ['MAVİ HAT', '#0d3f8f', '#ffffff', '#7fc4ff'],
  ['VOLTİK ENERJİ', '#e9ebe8', '#0f7a4a', '#0f7a4a'],
  ['KUZEY FREN', '#1b1d22', '#e8e8e4', '#e2461c'],
  ['ORSA MOTOR', '#ececE8', '#a01515', '#1b1d22'],
  ['LİMAN KAHVE', '#5a2f1c', '#f0dfc0', '#f0dfc0'],
]
let banners
const bannerSheet = () =>
  (banners ??= texture(1024, 1024, (c) => {
    BRANDS.forEach(([name, back, ink, mark], i) => {
      const y = i * 128
      c.fillStyle = back
      c.fillRect(0, y, 1024, 128)
      c.fillStyle = mark
      if (i % 3 === 0) for (let k = 0; k < 4; k++) c.fillRect(26 + k * 24, y + 26, 13, 76)
      else if (i % 3 === 1) {
        c.beginPath()
        c.arc(82, y + 64, 38, 0, 7)
        c.fill()
      } else {
        c.beginPath()
        c.moveTo(40, y + 102)
        c.lineTo(84, y + 24)
        c.lineTo(128, y + 102)
        c.fill()
      }
      c.fillStyle = ink
      c.font = 'italic 900 88px Arial'
      c.textAlign = 'center'
      c.fillText(name, 580, y + 96, 800)
    })
  }))
// Precast concrete with joints, grime at the foot and sponsor boards.
function barrier(side, night) {
  const { map, normalMap } = concrete()
  const m = new T.MeshStandardMaterial({ color: 0xc9c5bc, map, normalMap, roughness: 0.88 })
  m.customProgramCacheKey = () => 'barrier ' + side
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { sheet: { value: bannerSheet() }, grain: { value: grain() } })
    s.fragmentShader =
      'uniform sampler2D sheet,grain;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `vec2 m=vMapUv*3.;
          vec3 g1=texture2D(grain,vec2(m.y/31.,m.x/6.)).rgb,g2=texture2D(grain,vec2(m.y/5.,m.x/3.)).rgb;
          vec3 skin=diffuseColor.rgb*texture2D(map,vMapUv).rgb*(.72+.5*g1.r);
          skin*=1.-.5*smoothstep(.34,.02,m.x+(g2.r-.5)*.3);
          skin*=1.-.3*smoothstep(.5,.75,texture2D(grain,vec2(m.y/1.7,m.x/19.)).g);
          float joint=abs(mod(m.y+2.,4.)-2.);
          skin*=1.-.8*smoothstep(.022,.008,joint);
          float seg=floor(m.y/6.);
          float pick=fract(sin(seg*91.7+${side > 0 ? '3.1' : '7.7'})*437.5);
          float run=fract(sin(floor(seg/7.)*37.3+${side > 0 ? '1.3' : '5.9'})*911.7);
          float u=fract(m.y/6.);
          vec2 b=vec2(${side > 0 ? '1.-u' : 'u'},(m.x-.335)/.55);
          float board=step(.38,run)*step(0.,b.y)*step(b.y,1.)*step(.006,u)*step(u,.994);
          float brand=floor((run>.72?run:pick)*7.99);
          vec3 paint_=texture2D(sheet,vec2(b.x,1.-(brand+1.-clamp(b.y,.02,.98))/8.)).rgb*(.72+.36*g1.g);
          skin=mix(skin,paint_*.8,board);
          diffuseColor.rgb=skin;`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.48,board);')
        .replace(
          '#include <normal_fragment_maps>',
          'vec3 even=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,even,board*.8));',
        )
  }
  if (night) {
    m.emissive.setHex(0x2b1a10)
    m.emissiveIntensity = 0.35
  }
  return m
}
function kerbstone() {
  const { map, normalMap } = concrete()
  const m = new T.MeshStandardMaterial({ map, normalMap, roughness: 0.6 })
  m.onBeforeCompile = (s) => {
    s.uniforms.grain = { value: grain() }
    s.fragmentShader =
      'uniform sampler2D grain;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `vec2 m=vMapUv*3.;
        vec3 g=texture2D(grain,m/vec2(2.,6.)).rgb,g1=texture2D(grain,m/17.).rgb;
        float w=fwidth(m.y),k=abs(mod(m.y,3.)-1.5);
        vec3 skin=mix(vec3(.50,.035,.025),vec3(.66,.65,.62),smoothstep(.75-w,.75+w,k));
        skin=mix(skin,vec3(.09,.088,.085),smoothstep(.56,.78,g.g*.6+g1.r*.4)*.8);
        diffuseColor.rgb=skin*(.7+.5*g.b)*texture2D(map,vMapUv).rgb*1.6;`,
      )
  }
  return m
}
// Stretches between the bridges, where the road has land beside it.
function gaps(tr, len) {
  const out = []
  let at = 0
  for (const [a, b] of tr.bridges || []) {
    out.push([at, a])
    at = b
  }
  out.push([at, len])
  return out
}
export function road(scene, tr, batch) {
  const len = tr.length,
    { night } = tr.light
  const yellow = basic(0xffc332),
    dark = lit(0x26272b, { roughness: 0.6 }),
    metal = lit(0x8a8d92, { metalness: 0.8, roughness: 0.45 }),
    pier = solidStone(0xb8b2a6, concrete(), 4)
  // Pull an outline along the course. Each side of it keeps its own edge.
  function sweep(outline, m, { step = 3, scale = 3, from = 0, to = len, side = 1, across = null } = {}) {
    const coords = [],
      uv = [],
      idx = [],
      n = Math.max(1, Math.ceil((to - from) / step))
    let run = 0
    for (let k = 0; k < outline.length - 1; k++) {
      const [x, y] = outline[k],
        [x2, y2] = outline[k + 1],
        size = Math.hypot(x2 - x, y2 - y),
        first = coords.length / 3
      for (let i = 0; i <= n; i++) {
        const d = from + ((to - from) * i) / n
        coords.push(...tr.point(d, x * side, y).toArray(), ...tr.point(d, x2 * side, y2).toArray())
        // Across: metres from the middle, height, or length along the outline.
        const [a, b] = across === 'x' ? [x * side, x2 * side] : across === 'y' ? [y, y2] : [run, run + size]
        uv.push(a / scale, d / scale, b / scale, d / scale)
        if (i) {
          const c = first + i * 2 - 2
          if (side > 0) idx.push(c, c + 1, c + 2, c + 1, c + 3, c + 2)
          else idx.push(c, c + 2, c + 1, c + 1, c + 2, c + 3)
        }
      }
      run += size
    }
    const o = mesh(scene, geom(coords, uv, idx), m)
    o.receiveShadow = true
    return o
  }
  const roadMat = tarmac(tr)
  const { metres } = SKINS[tr.surface || 'asphalt']
  sweep(
    [
      [-10.6, 0],
      [-5.3, 0],
      [0, 0],
      [5.3, 0],
      [10.6, 0],
    ],
    roadMat,
    { scale: metres, across: 'x', step: 2 },
  )
  const bridged = (d) => tr.bridges?.some(([from, to]) => d > from && d < to)
  if (tr.verge) {
    // Open ground beside the natural tracks, with a fence at the edge.
    const ground = soil(tr.land),
      wood = solidStone(tr.surface === 'sand' ? 0xd9c7a6 : 0x7a5f45, concrete(), 1.4)
    for (const side of [-1, 1]) {
      sweep(
        [
          [8.2, -0.02],
          [12, -0.01],
          [16, -0.03],
          [21.6, 0.01],
          [24, -0.35],
          [30, -1.7],
          [38, -4.5],
        ],
        ground,
        { side },
      )
      for (const y of [0.42, 0.78])
        sweep(
          [
            [20.6, y - 0.055],
            [20.6, y + 0.055],
            [20.66, y + 0.055],
            [20.66, y - 0.055],
            [20.6, y - 0.055],
          ],
          wood,
          { side, scale: 1.4 },
        ).castShadow = true
      for (let d = 0; d < len; d += 4)
        batch.box(wood, tr.point(d, side * 20.74, 0.42), tr.at(d).q, 0.13, 1.02, 0.13)
    }
  } else {
    const kerb = kerbstone(),
      verge = tr.land ? soil(tr.land) : pier
    // Kerbs only where cars cut the corner.
    const bends = []
    let open = null
    for (let d = 0; d <= len; d += 4) {
      let k = 0
      for (let j = -16; j <= 16; j += 8) k = Math.max(k, Math.abs(tr.sample(d + j).curve))
      if (k > 0.0056 && d < len) open ??= d
      else if (open !== null) {
        bends.push([open, d])
        open = null
      }
    }
    for (const side of [-1, 1]) {
      for (const [from, to] of bends)
        sweep(
          [
            [9.22, 0.004],
            [9.3, 0.035],
            [9.66, 0.075],
            [9.97, 0.08],
          ],
          kerb,
          { side, from, to },
        )
      const wall = sweep(
        [
          [9.97, -0.05],
          [9.985, 0.1],
          [10.1, 0.32],
          [10.16, 0.9],
          [10.2, 0.94],
          [10.4, 0.94],
          [10.44, 0.9],
          [10.5, 0.32],
          [10.66, 0.05],
          [10.66, -0.75],
        ],
        barrier(side, night),
        { side, across: 'y', step: 2.5 },
      )
      wall.castShadow = true
      if (night) {
        const strip = basic(side > 0 ? 0x18c8ff : 0xff2a78)
        strip.color.multiplyScalar(2.6)
        sweep(
          [
            [10.19, 0.955],
            [10.23, 0.985],
            [10.27, 0.955],
          ],
          strip,
          { side },
        )
      } else if (tr.land)
        for (const [from, to] of gaps(tr, len))
          sweep(
            [
              [10.5, -0.28],
              [13, -0.4],
              [17, -0.62],
              [25, -2.1],
            ],
            verge,
            { side, from, to },
          )
      // Steel rail on posts above the concrete.
      sweep(
        [
          [10.24, 1.2],
          [10.22, 1.24],
          [10.24, 1.3],
          [10.22, 1.36],
          [10.24, 1.4],
          [10.28, 1.4],
          [10.28, 1.2],
        ],
        metal,
        { side },
      ).castShadow = true
      for (let d = 0; d < len; d += 4)
        batch.box(metal, tr.point(d, side * 10.31, 1.16), tr.at(d).q, 0.07, 0.5, 0.1)
    }
    metal.side = T.DoubleSide
    // A solid deck wherever the road leaves the ground.
    if (!tr.land || tr.bridges) {
      const deck = [
        [10.66, -0.7],
        [10.2, -1.15],
        [6, -1.5],
        [0, -1.6],
        [-6, -1.5],
        [-10.2, -1.15],
        [-10.66, -0.7],
      ]
      for (const [from, to] of tr.land ? tr.bridges : [[0, len]])
        sweep(deck, pier, { from, to }).castShadow = true
      if (!tr.land)
        for (let d = 0; d < len; d += 36) {
          if (bridged(d)) continue
          const p = tr.point(d, 0, -1.5),
            h = p.y + 4.2
          batch.box(pier, p.clone().add(V(0, -h / 2, 0)), tr.at(d).q, 5.4, h, 2)
          batch.box(pier, p.clone().add(V(0, -0.7, 0)), tr.at(d).q, 13, 1.5, 2.4)
        }
    }
  }
  const check = texture(64, 64, (c) => {
    c.fillStyle = 'white'
    c.fillRect(0, 0, 64, 64)
    c.fillStyle = '#171324'
    c.fillRect(0, 0, 32, 32)
    c.fillRect(32, 32, 32, 32)
  })
  check.wrapS = T.RepeatWrapping
  check.repeat.x = 13
  const line = mesh(scene, new T.PlaneGeometry(18.1, 1.2), lit(0xb8b8b4, { map: check, roughness: 0.7 }))
  line.receiveShadow = true
  tr.place(line, 0, 0, 0.034)
  line.rotateX(-Math.PI / 2)
  // Start gantry: four-boom lattice with a lit board.
  const gate = group(scene)
  tr.place(gate, 0)
  const steel = lit(0x3b3e44, { metalness: 0.7, roughness: 0.4 })
  const part = (...a) => {
    const o = box(gate, steel, ...a)
    o.castShadow = o.receiveShadow = true
  }
  for (const s of [-1, 1]) {
    for (const x of [-0.4, 0.4]) for (const z of [-0.4, 0.4]) part(11.35 * s + x, 4, z, 0.1, 9, 0.1)
    for (let i = 0; i < 9; i++) {
      for (const z of [-0.4, 0.4])
        part(11.35 * s, 0.3 + i * 0.98, z, 0.05, 1.2, 0.05, 0, 0, i % 2 ? 0.72 : -0.72)
      part(11.35 * s, i * 0.98, 0.4, 0.85, 0.06, 0.06)
    }
  }
  for (const y of [6.35, 8.5]) for (const z of [-0.4, 0.4]) part(0, y, z, 23.4, 0.1, 0.1)
  for (let i = -11; i <= 11; i++) part(i, 7.42, -0.4, 0.05, 2.3, 0.05, 0, 0, i % 2 ? 0.42 : -0.42)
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
  const lit_ = basic(0xffffff, { map: board })
  lit_.color.setScalar(night ? 1.5 : 0.85)
  mesh(gate, new T.PlaneGeometry(21.4, 2), lit_, 0, 7.42, 0.47)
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
  const sign = lit(0xd8d8d2, { map: chev, side: T.DoubleSide, roughness: 0.45 }),
    plane = new T.PlaneGeometry(1, 1)
  for (let d = 17; d < len; d += 12) {
    const a = tr.at(d)
    if (Math.abs(a.curve) < 0.0051) continue
    const s = Math.sign(a.curve)
    const q = a.q.clone().multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), s * 0.91))
    batch.add(plane, sign, tr.point(d, -s * (tr.edge + 1.05), 2.15), q, V(s * 3.1, 1.35, 1))
    for (const k of [-1.1, 1.1])
      batch.box(
        metal,
        tr.point(d, -s * (tr.edge + 1.05), 1.05).add(V(k, 0, 0).applyQuaternion(q)),
        q,
        0.07,
        2.4,
        0.05,
      )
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
    const panel = lit(0xd8d8d2, { map, roughness: 0.45 })
    for (const turn of turns) {
      const d = turn - metres
      const x = -Math.sign(tr.sample(turn).curve) * (tr.edge + 0.77)
      const { q } = tr.at(d)
      batch.add(plane, panel, tr.point(d, x, 3.3), q, V(2.1, 1.05, 1))
      batch.box(metal, tr.point(d, x, 1.5), q, 0.09, 3, 0.07)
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
  const rampMat = lit(0xb4b4b0, { map: rampSkin, side: T.DoubleSide, roughness: 0.55, metalness: 0.2 })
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
    const deck = mesh(scene, geom(points, uv, indices), rampMat)
    deck.receiveShadow = deck.castShadow = true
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
  cyan.color.multiplyScalar(2.2)
  core.color.multiplyScalar(2.6)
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
  return roadMat
}
