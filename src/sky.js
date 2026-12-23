import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { mesh, random, V } from './util.js'

// Haze needs to know where the sun is. These values are shared by every
// material: a typed array is handed on by reference when three.js copies the
// uniforms of its built-in shaders.
const hazeSun = new Float32Array(3),
  hazeGlow = new Float32Array(3)
for (const kind of ['basic', 'standard', 'physical', 'sprite', 'points', 'lambert'])
  Object.assign(T.ShaderLib[kind].uniforms, { hazeSun: { value: hazeSun }, hazeGlow: { value: hazeGlow } })
T.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying vec3 vHaze;
#endif`
T.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vHaze=mvPosition.xyz;
#endif`
T.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor,hazeSun,hazeGlow;
  varying vec3 vHaze;
  uniform float fogDensity;
#endif`
// Air is brighter and warmer towards the sun.
T.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float hazeFar=length(vHaze);
  float haze=1.-exp(-pow(hazeFar*fogDensity,1.35));
  float toSun=max(0.,dot(vHaze/hazeFar,hazeSun));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor+hazeGlow*(pow(toSun,5.)*.6+pow(toSun,40.)*.5),haze);
#endif`

const noiseTexture = (() => {
  let tex
  return () => {
    if (tex) return tex
    const rng = random(91),
      n = 256,
      data = new Uint8Array(n * n * 4),
      base = Uint8Array.from({ length: n * n }, () => rng() * 256)
    // Green holds the same noise one layer up, so 3D noise needs a single look-up.
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4
        data[i] = base[y * n + x]
        data[i + 1] = base[((y + 17) % n) * n + ((x + 37) % n)]
        data[i + 3] = 255
      }
    tex = new T.DataTexture(data, n, n)
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.magFilter = tex.minFilter = T.LinearFilter
    tex.needsUpdate = true
    return tex
  }
})()

// The upper half of the sky is worked out once and stored. u is the compass
// direction, v the height with more detail near the horizon.
const bake = `
varying vec2 at;
uniform vec3 sun,tint;
uniform sampler2D noise3;
uniform float mist,cover,night,wisps;
uniform vec3 city;
float n3(vec3 x){
  vec3 p=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  vec2 uv=p.xy+vec2(37.,17.)*p.z+f.xy;
  vec2 r=texture2D(noise3,(uv+.5)/256.).xy;
  return mix(r.x,r.y,f.z);
}
float fbm(vec3 p){return n3(p)*.5+n3(p*2.03+7.1)*.25+n3(p*4.1+3.7)*.125+n3(p*8.3+1.3)*.0625+n3(p*16.7)*.032;}
vec2 shell(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
// Light scattered once by air and haze on its way to the eye.
vec3 air(vec3 d){
  const float R=6371e3,A=6471e3;
  const vec3 ray=vec3(5.5e-6,13e-6,22.4e-6);
  float mie=21e-6*mist;
  vec3 o=vec3(0.,R+60.,0.);
  float end=shell(o,d,A).y,step=end/18.;
  float mu=dot(d,sun),g=.76;
  float pr=.0597*(1.+mu*mu);
  float pm=.1194*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(1.+g*g-2.*mu*g,1.5));
  vec3 sr=vec3(0.),sm=vec3(0.);
  float dr=0.,dm=0.,t=0.;
  for(int i=0;i<18;i++){
    vec3 p=o+d*(t+step*.5);
    float h=length(p)-R;
    float r=exp(-h/8000.)*step,m=exp(-h/1200.)*step;
    dr+=r;dm+=m;
    float js=shell(p,sun,A).y/8.,jt=0.,jr=0.,jm=0.;
    for(int j=0;j<8;j++){
      float jh=max(0.,length(p+sun*(jt+js*.5))-R);
      jr+=exp(-jh/8000.)*js;jm+=exp(-jh/1200.)*js;jt+=js;
    }
    vec3 k=exp(-(mie*(dm+jm)+ray*(dr+jr)));
    sr+=r*k;sm+=m*k;
    t+=step;
  }
  vec3 c=22.*(pr*ray*sr+pm*mie*sm);
  // What single scattering misses: light that bounced more than once.
  vec3 more=22.*.0597*ray*sr*1.1+vec3(.012,.016,.022)*smoothstep(-.05,.2,sun.y);
  return c+more;
}
float density(vec3 p,float wide){
  float h=(p.y-1500.)/1100.;
  float shape=n3(p*.00034*wide+11.)*.6+n3(p*.0009*wide)*.4;
  float d=shape-(1.-cover)*.62-.16;
  d-=.26*fbm(p*.0031);
  d*=smoothstep(0.,.12,h)*smoothstep(1.,.45,h);
  return clamp(d*5.5,0.,1.);
}
void main(){
  float az=at.x*6.2831853,y=at.y*at.y;
  vec3 d=normalize(vec3(sin(az)*sqrt(1.-y*y),max(y,.0012),cos(az)*sqrt(1.-y*y)));
  vec3 c;
  if(night>.5){
    float h=pow(1.-d.y,7.);
    c=mix(vec3(.0035,.006,.017),vec3(.013,.017,.04),pow(1.-d.y,3.))+city*h;
    vec3 s=d*180.;
    float star=n3(s*1.7);
    c+=vec3(.7,.8,1.)*smoothstep(.93,1.,star)*n3(s*.3)*smoothstep(.1,.5,d.y)*.4;
    float cl=smoothstep(.42,.75,fbm(vec3(d.xz/(d.y+.12)*1.6,3.)));
    c=mix(c,city*.24+vec3(.008,.009,.016),cl*.75*smoothstep(.0,.2,d.y));
  }else{
    c=air(d);
    float mu=dot(d,sun);
    vec3 light=vec3(1.,.93,.82)*exp(-vec3(.12,.27,.62)*(.32/(max(sun.y,.02)+.08)));
    vec3 above=air(normalize(vec3(d.x*.2,1.,d.z*.2)));
    // High ice clouds, combed by the wind.
    vec2 w=d.xz/(d.y+.09);
    float veil=smoothstep(.46,.86,fbm(vec3(w.x*.9+w.y*.4,w.y*3.1-w.x*1.2,1.7)))*wisps*smoothstep(.02,.2,d.y);
    c=mix(c,light*(.62+.9*pow(max(mu,0.),6.))+above*.5,veil*.55);
    if(cover>.01){
      float a=1500./d.y,b=2600./d.y;
      if(a<42000.){
        float step=min(b-a,6000.)/26.,t=a+step*.5,through=1.;
        vec3 sum=vec3(0.);
        float hg=mix(.55,2.6,pow(max(mu,0.),9.));
        for(int i=0;i<26;i++){
          vec3 p=d*t;
          float k=density(p,1.);
          if(k>.01){
            float s=0.;
            for(int j=1;j<4;j++)s+=density(p+sun*float(j*j)*70.,1.)*float(j);
            float lit=(exp(-s*.8)*.8+exp(-s*.2)*.2)*(1.-exp(-k*6.))*1.3;
            vec3 col=light*lit*hg*1.35+(above*1.9+light*.16)*(.55+.45*(p.y-1500.)/1100.);
            float o=1.-exp(-k*step*.0055);
            sum+=through*o*col;
            through*=1.-o;
            if(through<.02)break;
          }
          t+=step;
        }
        float fade=exp(-a*.00006);
        c=mix(c,sum+c*through,fade);
      }
    }
    c*=tint;
  }
  gl_FragColor=vec4(max(c,0.),1.);
}`

const look = `
uniform sampler2D sky;
vec3 heaven(vec3 d){
  return texture2D(sky,vec2(atan(d.x,d.z)*.15915494+(d.x<0.?1.:0.),sqrt(max(d.y,0.)))).rgb;
}`

// Far ridges close the horizon where no ground is drawn any more.
const horizon = `
float ridge(float a,float k,float o){
  float r=0.,s=.56;
  for(int i=0;i<4;i++){
    float p=a*k,f=floor(p);p-=f;p=p*p*(3.-2.*p);
    r+=s*mix(texture2D(noise3,vec2((f+.5)/256.,o)).r,texture2D(noise3,vec2((f+1.5)/256.,o)).r,p);
    k*=2.17;s*=.42;o+=.11;
  }
  return r;
}`

// Everything about the light of a place. sun is [compass degrees, height in
// degrees], light its colour and strength.
export function sky(scene, track, renderer, fine = true) {
  const L = track.light
  const a = (L.sun[0] * Math.PI) / 180,
    h = (L.sun[1] * Math.PI) / 180
  const sun = V(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h))
  const city = new T.Color(L.city ?? 0).multiplyScalar(L.cityGlow ?? 0.12)
  const tint = new T.Color(L.tint ?? 0xffffff)
  // Render targets belong to the scene that uses them. A cached course
  // must never evict the sky still being used by the open world.
  const held = {}
  function bakeSky(fine) {
    const target = new T.WebGLRenderTarget(fine ? 3072 : 2048, fine ? 768 : 512, {
      type: T.HalfFloatType,
      depthBuffer: false,
      wrapS: T.RepeatWrapping,
    })
    const quad = new FullScreenQuad(
      new T.ShaderMaterial({
        vertexShader: 'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: bake,
        uniforms: {
          sun: { value: sun },
          noise3: { value: noiseTexture() },
          mist: { value: L.mist ?? 1 },
          cover: { value: L.cover ?? 0.4 },
          wisps: { value: L.wisps ?? 0.6 },
          night: { value: L.night ? 1 : 0 },
          city: { value: city },
          tint: { value: tint },
        },
        depthTest: false,
        depthWrite: false,
      }),
    )
    renderer.setRenderTarget(target)
    quad.render(renderer)
    renderer.setRenderTarget(null)
    quad.material.dispose()
    quad.dispose()
    held.target = target
  }
  bakeSky(fine)
  // The colour of the air at the horizon, read back from the finished sky.
  {
    const px = new Uint16Array(4),
      w = held.target.width,
      half = T.DataUtils.fromHalfFloat
    const read = (angle, v) => {
      const u = ((((Math.atan2(Math.sin(angle), -Math.cos(angle)) / (2 * Math.PI)) % 1) + 1) % 1) * w
      renderer.readRenderTargetPixels(
        held.target,
        Math.min(w - 1, Math.floor(u)),
        Math.floor(v * held.target.height),
        1,
        1,
        px,
      )
      return new T.Color(half(px[0]), half(px[1]), half(px[2]))
    }
    const sides = [2.2, 2.9, -2.2, -2.9, 1.6, -1.6].map((k) => read(a + k, 0.19))
    held.fog = sides.reduce((sum, c) => sum.add(c), new T.Color(0, 0, 0)).multiplyScalar(1 / sides.length)
    held.glow = read(a, 0.2).sub(held.fog)
    for (const k of ['r', 'g', 'b']) held.glow[k] = T.MathUtils.clamp(held.glow[k], 0, 1.6)
  }
  const air = held.fog.clone()
  const ridgeTone = new T.Color(L.ridge ?? 0x55606a)
  const material = (bare) =>
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        sky: { value: held.target.texture },
        noise3: { value: noiseTexture() },
        sun: { value: sun },
        air: { value: air },
        ridgeTone: { value: ridgeTone },
        hills: { value: L.hills ?? 1 },
        ground: { value: new T.Color(L.ground ?? 0x5a564f) },
        sunlit: { value: new T.Color(L.color).multiplyScalar(L.night ? 0.02 : (L.power * sun.y) / Math.PI) },
        disk: { value: new T.Color(L.night ? 0 : L.color).multiplyScalar(L.night ? 0 : 38) },
      },
      vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        'varying vec3 dir;uniform vec3 sun,air,ridgeTone,ground,disk,sunlit;uniform float hills;uniform sampler2D noise3;' +
        look +
        horizon +
        `void main(){
          vec3 d=normalize(dir);
          vec3 c=heaven(d);
          ${
            bare
              ? 'c=min(c,vec3(9.));c=mix(ground*(air*.55+heaven(vec3(0.,1.,0.))*.9+sunlit),c,smoothstep(-.03,.01,d.y));'
              : `
          float mu=dot(d,sun);
          c+=disk*smoothstep(.99996,.99999,mu)+disk*.012*exp((mu-1.)*2600.);
          float a=atan(d.x,d.z);
          for(int i=0;i<3;i++){
            float k=float(i);
            float top=(ridge(a+4.+k*1.7,3.1+k*1.9,.13+k*.21)*(.13-k*.03)-.03-k*.004)*hills;
            vec3 tone=mix(c,ridgeTone*(air*.8+.02),.2+k*.15);
            c=mix(c,mix(air*(1.+.1*k),tone,.45+k*.12),1.-smoothstep(top-.0012,top+.0004,d.y));
          }
          c=mix(air,c,smoothstep(-.012,.004,d.y));`
          }
          gl_FragColor=vec4(c,1.);
        }`,
    })
  const dome = mesh(scene, new T.SphereGeometry(1900, 48, 32), material(false))
  dome.renderOrder = -99
  dome.frustumCulled = false
  function environment() {
    const room = new T.Scene()
    mesh(room, new T.SphereGeometry(100, 32, 24), material(true))
    const maker = new T.PMREMGenerator(renderer)
    held.env = maker.fromScene(room, 0, 1, 300)
    room.children[0].geometry.dispose()
    room.children[0].material.dispose()
    maker.dispose()
    scene.environment = held.env.texture
    scene.environmentIntensity = L.ambient ?? 1
  }
  environment()
  scene.fog = new T.FogExp2(0, (L.haze ?? 1) * 0.00125)
  scene.fog.color.copy(air)
  const lamp = new T.DirectionalLight(L.color, L.power)
  lamp.castShadow = true
  const s = lamp.shadow
  s.camera.near = 20
  s.camera.far = 420
  s.bias = -0.0004
  s.normalBias = 0.045
  s.radius = L.soft ?? 2.2
  scene.add(lamp, lamp.target)
  const eye = V(),
    right = V(),
    upward = V(),
    seen = V()
  let reach = 0
  // Follow the camera. The shadow map moves in whole pixels, otherwise the edges
  // of shadows would crawl.
  dome.follow = (camera, focus, size, wide = 46) => {
    dome.position.copy(camera.position)
    if (s.mapSize.x !== size) {
      s.mapSize.set(size, size)
      dome.releaseShadow()
    }
    if (reach !== wide) {
      reach = wide
      Object.assign(s.camera, { left: -wide, right: wide, top: wide, bottom: -wide })
      s.camera.updateProjectionMatrix()
    }
    const pixel = (2 * wide) / size
    right.set(0, 1, 0).cross(sun).normalize()
    upward.copy(sun).cross(right)
    eye.copy(focus)
    const x = Math.round(eye.dot(right) / pixel) * pixel,
      y = Math.round(eye.dot(upward) / pixel) * pixel,
      z = eye.dot(sun)
    lamp.target.position
      .set(0, 0, 0)
      .addScaledVector(right, x)
      .addScaledVector(upward, y)
      .addScaledVector(sun, z)
    lamp.position.copy(lamp.target.position).addScaledVector(sun, 210)
    lamp.target.updateMatrixWorld()
    seen.copy(sun).transformDirection(camera.matrixWorldInverse)
    hazeSun.set([seen.x, seen.y, seen.z])
    const g = L.night ? new T.Color(0) : held.glow
    hazeGlow.set([g.r, g.g, g.b])
  }
  // At night the city itself lights the cars: photograph it from one spot.
  let probeAt
  dome.probe = (place, at) => {
    probeAt = at
    const maker = new T.PMREMGenerator(renderer)
    const shot = maker.fromScene(place, 0.008, 0.4, 900, { size: 256, position: at })
    maker.dispose()
    held.env.dispose()
    held.env = shot
    scene.environment = shot.texture
    scene.environmentIntensity = L.probe ?? 1.3
  }
  dome.releaseShadow = () => {
    s.map?.dispose()
    s.map = null
  }
  dome.release = () => {
    dome.releaseShadow()
    held.target.dispose()
    held.env.dispose()
    scene.environment = null
  }
  // Three can upload ordinary textures again, but images rendered on
  // the GPU have to be drawn again after losing the context.
  dome.restore = () => {
    bakeSky(false)
    dome.material.uniforms.sky.value = held.target.texture
    environment()
    if (probeAt) dome.probe(scene, probeAt)
  }
  dome.sun = sun
  dome.lamp = lamp
  dome.air = air
  dome.look = {
    exposure: L.exposure ?? 1,
    warmth: new T.Vector3(...(L.warmth ?? [1, 1, 1])),
    saturation: L.saturation ?? 1.07,
    contrast: L.contrast ?? 1.05,
    bloom: L.bloom ?? 0.05,
  }
  return dome
}
