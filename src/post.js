import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// The camera behind the game. The scene is drawn in high dynamic range, then
// one pass adds what a real lens and film would: blur from movement, light that
// spills over bright edges, a filmic response, grain and a darker rim.

const MAX_CARS = 6
const plain = `varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}`
const pass = (fragmentShader, uniforms, defines = {}) =>
  new FullScreenQuad(
    new T.ShaderMaterial({
      vertexShader: plain,
      fragmentShader: 'varying vec2 at;\n' + fragmentShader,
      uniforms,
      defines,
      depthTest: false,
      depthWrite: false,
      blending: T.NoBlending,
    }),
  )
const target = (type = T.HalfFloatType) =>
  new T.WebGLRenderTarget(4, 4, { type, depthBuffer: false, minFilter: T.LinearFilter })

// pixels is the most the scene may use, taps the samples along the direction of
// movement, mirror the size of the picture seen in wet roads.
export const tiers = [
  { pixels: 0.45e6, samples: 0, shadow: 0, taps: 0, mirror: 0, bloom: 4, plants: 130 },
  { pixels: 0.95e6, samples: 4, shadow: 1024, taps: 6, mirror: 0.3, bloom: 5, plants: 240 },
  { pixels: 1.7e6, samples: 4, shadow: 2048, taps: 8, mirror: 0.4, bloom: 6, plants: 520 },
  { pixels: 3.2e6, samples: 4, shadow: 3072, taps: 12, mirror: 0.5, bloom: 6, plants: 1400 },
]

export class Picture {
  constructor(renderer, tier) {
    this.renderer = renderer
    this.scale = 1
    // MAX_SAMPLES alone does not guarantee multisampling for HDR colour
    // plus a 24-bit depth attachment. Only use a count supported by both.
    const gl = renderer.getContext()
    const counts = (format) => gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) ?? []
    const color = counts(gl.RGBA16F),
      depth = counts(gl.DEPTH_COMPONENT24)
    this.samples = [4, 2].find((n) => color.includes(n) && depth.includes(n)) ?? 0
    this.sampleBudget = matchMedia('(pointer: coarse)').matches ? 0.75e6 : 1.75e6
    this.maxSize = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), renderer.capabilities.maxTextureSize)
    this.size = new T.Vector2()
    this.look = { exposure: 1, warmth: new T.Vector3(1, 1, 1), saturation: 1, contrast: 1, bloom: 0.09 }
    this.before = new T.Matrix4()
    this.now = new T.Matrix4()
    this.fresh = true
    this.cars = Array.from({ length: MAX_CARS }, () => ({
      last: new T.Matrix4(),
      inverse: new T.Matrix4(),
      move: new T.Matrix4(),
      from: null,
    }))
    const texel = { value: new T.Vector2() }
    this.bright = pass(
      `uniform sampler2D map;uniform vec2 texel;
      vec3 tap(vec2 o){vec3 c=min(texture2D(map,at+o*texel).rgb,vec3(24.));return c;}
      void main(){
        vec3 a=tap(vec2(-1.,-1.)),b=tap(vec2(1.,-1.)),c=tap(vec2(-1.,1.)),d=tap(vec2(1.,1.));
        // Weigh by brightness so that single hot pixels do not flicker.
        vec4 w=1./(1.+vec4(max(a.r,max(a.g,a.b)),max(b.r,max(b.g,b.b)),max(c.r,max(c.g,c.b)),max(d.r,max(d.g,d.b))));
        vec3 s=(a*w.x+b*w.y+c*w.z+d*w.w)/(w.x+w.y+w.z+w.w);
        float l=max(s.r,max(s.g,s.b));
        gl_FragColor=vec4(s*smoothstep(.55,2.2,l),1.);
      }`,
      { map: { value: null }, texel },
    )
    this.down = pass(
      `uniform sampler2D map;uniform vec2 texel;
      void main(){
        vec3 s=texture2D(map,at).rgb*4.;
        for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,i%2==0?-1.:1.);s+=texture2D(map,at+o*texel).rgb;}
        gl_FragColor=vec4(s/8.,1.);
      }`,
      { map: { value: null }, texel },
    )
    this.up = pass(
      `uniform sampler2D map,finer;uniform vec2 texel;
      void main(){
        vec3 s=vec3(0.);
        for(int i=0;i<4;i++){
          vec2 o=vec2(i<2?-1.:1.,i%2==0?-1.:1.);
          s+=texture2D(map,at+o*texel*.5).rgb*2.;
          s+=texture2D(map,at+(i<2?vec2(o.y,0.):vec2(0.,o.y))*texel).rgb;
        }
        gl_FragColor=vec4(texture2D(finer,at).rgb+s/12.*.86,1.);
      }`,
      { map: { value: null }, finer: { value: null }, texel },
    )
    this.levels = Array.from({ length: 6 }, () => target())
    this.sums = Array.from({ length: 5 }, () => target())
    this.setTier(tier)
  }
  release() {
    for (const target of [this.shot, ...this.levels, ...this.sums]) target.dispose()
    for (const quad of [this.bright, this.down, this.up, this.final]) {
      quad.material.dispose()
      quad.dispose()
    }
  }
  setTier(tier) {
    this.tier = tier
    const { taps } = tiers[tier]
    this.shot?.dispose()
    this.shot = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType })
    this.shot.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType)
    this.final?.material.dispose()
    this.final?.dispose()
    this.final = pass(
      `uniform sampler2D map,depth,glow;
      uniform mat4 unproject,before,inverse[${MAX_CARS}],move[${MAX_CARS}];
      uniform vec3 warmth;
      uniform vec2 size;
      uniform float shutter,time,exposure,saturation,contrast,bloom;
      uniform int cars;
      float noise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      vec3 film(vec3 c){
        // ACES reference and output transform, fitted by Stephen Hill.
        c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;
        c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);
      }
      void main(){
        float z=texture2D(depth,at).r;
        vec4 p=unproject*vec4(vec3(at,z)*2.-1.,1.);
        vec4 q=p;
        // Cars move by themselves. The player's stays sharp because the camera follows it.
        for(int i=0;i<${MAX_CARS};i++){
          if(i>=cars)break;
          vec3 l=abs((inverse[i]*p).xyz/p.w-vec3(0.,.72,0.));
          if(l.x<1.3&&l.y<.74&&l.z<2.75){q=move[i]*p;break;}
        }
        vec4 o=before*q;
        vec2 v=o.w>0.?(at-(o.xy/o.w*.5+.5))*shutter:vec2(0.);
        float fast=length(v*vec2(size.x/size.y,1.));
        v*=min(1.,.05/max(fast,1e-5));
        vec3 c=texture2D(map,at).rgb;
        if(TAPS>0&&fast*size.y>.75){
          float jitter=noise(gl_FragCoord.xy)-.5;
          vec3 own=c;
          // w of a clip position is the distance: 1/p.w after unprojecting.
          float here=1./p.w;
          for(int i=0;i<max(1,TAPS);i++){
            vec2 u=at+v*((float(i)+.5+jitter)/float(TAPS)-.5);
            float zi=texture2D(depth,u).r;
            vec4 pi=unproject*vec4(vec3(u,zi)*2.-1.,1.);
            // Something close must not smear over what lies behind it.
            float w=smoothstep(.55,.9,(1./abs(pi.w))/max(1e-4,abs(here)));
            c+=mix(own,min(texture2D(map,u).rgb,vec3(30.)),w);
          }
          c/=float(TAPS)+1.;
        }
        c+=texture2D(glow,at).rgb*bloom;
        vec2 r=at-.5;
        c*=1.-dot(r,r)*.62;
        c=film(c*exposure*warmth*1.55);
        float l=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(l),c,saturation);
        c=clamp(mix(vec3(.18),c,contrast),0.,1.);
        c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
        c+=(noise(gl_FragCoord.xy+fract(time)*vec2(731.,419.))-.5)*.022;
        gl_FragColor=vec4(c,1.);
      }`,
      {
        map: { value: null },
        depth: { value: null },
        glow: { value: null },
        unproject: { value: new T.Matrix4() },
        before: { value: this.before },
        inverse: { value: this.cars.map((c) => c.inverse) },
        move: { value: this.cars.map((c) => c.move) },
        cars: { value: 0 },
        size: { value: this.size },
        warmth: { value: null },
        shutter: { value: 1 },
        time: { value: 0 },
        exposure: { value: 1 },
        saturation: { value: 1 },
        contrast: { value: 1 },
        bloom: { value: 0 },
      },
      { TAPS: taps },
    )
    this.fit()
  }
  fit(w = this.w, h = this.h) {
    if (!w || !h) return
    this.w = w
    this.h = h
    const { pixels, samples } = tiers[this.tier]
    const ratio =
      Math.min(devicePixelRatio, 2, Math.sqrt(pixels / (w * h)), this.maxSize / Math.max(w, h)) * this.scale
    // A separate 4x HDR colour/depth buffer at 3.2 MP costs about 150 MB.
    // Keep native resolution and skip that buffer for larger pictures.
    const displayPixels = w * h * Math.min(devicePixelRatio, 2) ** 2
    const count = displayPixels > this.sampleBudget ? 0 : Math.min(samples, this.samples)
    if (this.shot.samples !== count) {
      this.shot.dispose()
      this.shot.samples = count
    }
    this.renderer.setDrawingBufferSize(w, h, ratio)
    this.renderer.getDrawingBufferSize(this.size)
    this.shot.setSize(this.size.x, this.size.y)
    this.levels.forEach((t, i) =>
      t.setSize(Math.max(2, this.size.x >> (i + 1)), Math.max(2, this.size.y >> (i + 1))),
    )
    this.sums.forEach((t, i) => t.setSize(this.levels[i].width, this.levels[i].height))
    this.fresh = true
  }
  // Forget the last picture: the camera has jumped.
  cut() {
    this.fresh = true
  }
  blur(from, to, quad) {
    quad.material.uniforms.map.value = from.texture
    quad.material.uniforms.texel.value.set(1 / from.width, 1 / from.height)
    this.renderer.setRenderTarget(to)
    quad.render(this.renderer)
  }
  // cars are the objects near the camera, the player's first.
  render(scene, camera, dt, cars = []) {
    const { renderer, shot, levels, sums, look } = this,
      u = this.final.material.uniforms
    camera.updateMatrixWorld()
    renderer.setRenderTarget(shot)
    renderer.render(scene, camera)
    const deep = tiers[this.tier].bloom
    this.blur(shot, levels[0], this.bright)
    for (let i = 1; i < deep; i++) this.blur(levels[i - 1], levels[i], this.down)
    for (let i = deep - 2; i >= 0; i--) {
      this.up.material.uniforms.finer.value = levels[i].texture
      this.blur(i === deep - 2 ? levels[deep - 1] : sums[i + 1], sums[i], this.up)
    }
    this.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    u.unproject.value.copy(this.now).invert()
    if (this.fresh) this.before.copy(this.now)
    let n = 0
    for (const o of cars) {
      if (n === MAX_CARS) break
      const c = this.cars[n++]
      o.updateMatrixWorld()
      if (this.fresh || c.from !== o) c.last.copy(o.matrixWorld)
      c.from = o
      c.inverse.copy(o.matrixWorld).invert()
      c.move.multiplyMatrices(c.last, c.inverse)
    }
    u.cars.value = n
    u.map.value = shot.texture
    u.depth.value = shot.depthTexture
    u.glow.value = sums[0].texture
    u.shutter.value = dt > 0 ? Math.min(1.6, 0.0165 / dt) : 0
    u.time.value = (u.time.value + 0.137) % 1
    u.exposure.value = look.exposure
    u.warmth.value = look.warmth
    u.saturation.value = look.saturation
    u.contrast.value = look.contrast
    u.bloom.value = look.bloom
    renderer.setRenderTarget(null)
    this.final.render(renderer)
    this.before.copy(this.now)
    for (let i = 0; i < n; i++) this.cars[i].last.copy(this.cars[i].from.matrixWorld)
    this.fresh = false
  }
}
