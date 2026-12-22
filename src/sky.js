import * as T from 'three'
import { texture, mesh, random, V } from './util.js'
export function sky(scene, track) {
  const rng = random()
  const noise = texture(256, 256, (ctx) => {
    const pixels = ctx.createImageData(256, 256)
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] = Math.floor(rng() * 256)
      pixels.data[i + 3] = 255
    }
    ctx.putImageData(pixels, 0, 0)
  })
  noise.colorSpace = T.NoColorSpace
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  const night = track.id === 1
  const sun = V(0.773, night ? 0.245 : 0.211, -0.633).normalize()
  const colors = track.sky.map((c) => new T.Color(c).convertLinearToSRGB())
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      sun: { value: sun },
      cols: { value: colors },
      tex: { value: noise },
      night: { value: night ? 1 : 0 },
    },
    vertexShader: `varying vec3 dir;
  void main(){
    dir=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
    fragmentShader: `varying vec3 dir;
  uniform vec3 sun,cols[4];
  uniform sampler2D tex;
  uniform float night;
  float noise(vec2 p){return texture2D(tex,p/256.).r;}
  float fbm(vec2 p){return noise(p)*.5+noise(p*2.27)*.25+noise(p*5.37)*.135+noise(p*11.1)*.07+noise(p*22.5)*.045;}
  void main(){
    vec3 d=normalize(dir);
    float h=d.y;
    float dist=distance(d,sun);
    vec3 col=mix(cols[2],cols[1],smoothstep(-.02,.192,h));
    col=mix(col,cols[0],smoothstep(.12,.54,h));
    col=mix(col,cols[3],1.-smoothstep(-.12,.02,h));
    vec2 uv=d.xz/max(.045,h+.052)*vec2(1.,2.9);
    float clouds=fbm(uv*2.4+fbm(uv*1.3)*2.);
    float edge=smoothstep(.02,.19,h)*(1.-smoothstep(.38,.93,h));
    col=mix(col,mix(cols[2],cols[1],smoothstep(.49,.73,clouds)),smoothstep(.5,.69,clouds)*edge*.78);
    if(night>.5)col+=smoothstep(.977,1.,noise(uv*43.))*edge;
    col+=vec3(1.,.52,.17)*(.53*exp(-dist*4.)+.44*exp(-dist*14.))*(1.-night*.36);
    col=mix(col,mix(vec3(1.,1.,.815),vec3(1.,.8,.95),night),1.-smoothstep(.070,.072,dist));
    float x=atan(d.x,d.z)*29.;
    float hills=fbm(vec2(x*.51,5.))*.23-.056;
    col=mix(col,cols[3]*.83+cols[2]*.08,1.-smoothstep(hills-.002,hills,h));
    hills=fbm(vec2(x*.95,22.1))*.164-.064;
    col=mix(col,cols[3]*.73,1.-smoothstep(hills-.003,hills,h));
    gl_FragColor=vec4(col,1.);
  }`,
  })
  const dome = mesh(scene, new T.SphereGeometry(1550, 48, 32), mat)
  dome.renderOrder = -99
  const env = texture(1024, 512, (c, w, h) => {
    const grd = c.createLinearGradient(0, 0, 0, h)
    const values = night
      ? ['#676cfb', '#5947c2', '#ef6091', '#17102e', '#0c0b1c', '#463653']
      : ['#89b8fc', '#a4b6ef', '#ffdaaf', '#301f42', '#130e1d', '#8c6b77']
    ;[0, 0.28, 0.457, 0.508, 0.58, 1].forEach((v, i) => grd.addColorStop(v, values[i]))
    c.fillStyle = grd
    c.fillRect(0, 0, w, h)
    for (let j = 0; j < 150; j++) {
      const x = rng() * w,
        y = 248 - rng() ** 2 * 69
      c.fillStyle = rng() > 0.43 ? '#19172f' : '#423152'
      c.fillRect(x, y, 7 + rng() * 12, 273 - y)
      c.fillStyle = '#ffad77'
      c.fillRect(x, y, 1, 273 - y)
    }
    c.fillStyle = 'white'
    c.fillRect(45, 140, 223, 15)
    c.fillRect(520, 127, 317, 29)
    c.fillRect(316, 178, 91, 28)
    c.fillStyle = '#ffc77f'
    c.fillRect(0, 241, 1024, 3)
  })
  env.mapping = T.EquirectangularReflectionMapping
  scene.environment = env
  scene.fog = new T.FogExp2(track.fog, night ? 0.0038 : 0.00315 * (track.haze ?? 1))
  scene.add(new T.HemisphereLight(night ? 0x8888ff : 0xffeaff, 0x91546a, night ? 1.18 : 1.45))
  const l = new T.DirectionalLight(track.light, night ? 2 : 3.1)
  l.position.copy(sun)
  l.position.y = 0.47
  scene.add(l)
  const fill = new T.DirectionalLight(night ? 0x63e6ff : 0xaacaff, night ? 1.9 : 1.16)
  fill.position.set(-0.6, 0.76, 0.48)
  scene.add(fill)
  return dome
}
