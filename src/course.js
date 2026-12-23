import * as T from 'three'
import { V, clamp, mix, random } from './util.js'
export const courses = [
  {
    name: 'SAHİL HATTI',
    laps: 2,
    land: 'coast',
    light: {
      sun: [262, 17],
      color: 0xffc48a,
      power: 5.4,
      mist: 1.5,
      cover: 0.34,
      wisps: 0.75,
      haze: 1.05,
      exposure: 1.12,
      warmth: [1.03, 1, 0.95],
      ambient: 1.1,
    },
    points: [
      [0, 0, 0],
      [0, 1, -280],
      [102, 10, -465],
      [312, 14, -473],
      [451, 2, -344],
      [451, 2, -61],
      [664, 10, 23],
      [706, 18, 225],
      [558, 8, 342],
      [376, 2, 258],
      [150, 6, 306],
      [14, 0, 209],
    ],
  },
  {
    name: 'NEON GECE',
    laps: 2,
    wet: 0.8,
    light: {
      night: true,
      sun: [35, 42],
      color: 0x8fa6e8,
      power: 0.22,
      city: 0xff7a4a,
      cityGlow: 0.16,
      haze: 1.5,
      exposure: 1.5,
      ambient: 1.25,
      probe: 3.4,
      bloom: 0.13,
      saturation: 1.06,
      contrast: 1.07,
    },
    points: [
      [0, 0, 0],
      [0, 3, -219],
      [-125, 11, -370],
      [-112, 13, -557],
      [22, 9, -597],
      [173, 5, -425],
      [331, 5, -561],
      [540, 3, -485],
      [519, 11, -253],
      [390, 19, -144],
      [490, 11, 15],
      [508, 0, 259],
      [293, 5, 345],
      [203, 8, 163],
      [35, 1, 154],
    ],
  },
  {
    name: 'ZİRVE YOLU',
    laps: 2,
    land: 'alpine',
    light: {
      sun: [128, 34],
      color: 0xffeed6,
      power: 5.6,
      mist: 0.75,
      cover: 0.44,
      haze: 0.62,
      exposure: 0.95,
    },
    points: [
      [0, 0, 0],
      [0, 5, -186],
      [-135, 26, -361],
      [-45, 39, -462],
      [118, 36, -390],
      [291, 57, -594],
      [465, 45, -495],
      [432, 25, -294],
      [256, 16, -175],
      [251, 8, -52],
      [448, 5, -39],
      [641, 18, 123],
      [503, 35, 293],
      [330, 23, 201],
      [125, 4, 301],
      [-27, 1, 213],
    ],
  },
  {
    name: 'GÜNEŞ KOYU',
    laps: 2,
    surface: 'sand',
    label: 'KUM',
    pace: 70,
    land: 'beach',
    dust: 0xc9a873,
    light: {
      sun: [212, 46],
      color: 0xfff0da,
      power: 5.8,
      mist: 0.9,
      cover: 0.32,
      haze: 0.62,
      exposure: 0.86,
      hills: 0.5,
    },
    points: [
      [0, 0, 0],
      [0, 0, -220],
      [107, 1, -386],
      [310, 3, -391],
      [440, 1, -286],
      [602, 0, -326],
      [725, 0, -236],
      [690, 0, -77],
      [522, 1, 70],
      [551, 3, 240],
      [372, 1, 332],
      [196, 0, 252],
      [59, 0, 222],
    ],
  },
  {
    name: 'PORTO SOLE',
    laps: 2,
    surface: 'stone',
    label: 'TAŞ DÖŞEME',
    pace: 73,
    land: 'town',
    dust: 0x8f7f69,
    light: {
      sun: [118, 27],
      color: 0xffdcb0,
      power: 5.5,
      mist: 1.1,
      cover: 0.24,
      haze: 0.8,
      exposure: 1.02,
      warmth: [1.02, 1, 0.96],
    },
    points: [
      [0, 0, 0],
      [0, 0, -169],
      [-97, 2, -323],
      [-40, 8, -468],
      [165, 18, -510],
      [265, 23, -332],
      [443, 15, -436],
      [605, 9, -360],
      [594, 5, -167],
      [422, 4, -87],
      [465, 8, 71],
      [616, 14, 197],
      [535, 10, 331],
      [326, 3, 270],
      [235, 2, 109],
      [95, 0, 168],
    ],
  },
  {
    name: 'BAĞ YOLU',
    laps: 2,
    surface: 'dirt',
    label: 'TOPRAK',
    pace: 69,
    land: 'vines',
    dust: 0x9a6f48,
    light: {
      sun: [292, 13],
      color: 0xffb878,
      power: 5.6,
      mist: 1.7,
      cover: 0.38,
      wisps: 0.9,
      haze: 1.15,
      exposure: 1.18,
      warmth: [1.04, 1, 0.92],
      ambient: 1.15,
    },
    points: [
      [0, 0, 0],
      [0, 2, -224],
      [161, 26, -400],
      [99, 41, -578],
      [268, 45, -677],
      [485, 27, -527],
      [453, 12, -307],
      [638, 5, -268],
      [801, 31, -370],
      [939, 42, -235],
      [845, 23, -21],
      [611, 1, 47],
      [512, 3, 228],
      [289, 23, 320],
      [183, 18, 169],
      [4, 5, 158],
    ],
  },
  {
    name: 'KAR GEÇİDİ',
    laps: 2,
    surface: 'snow',
    label: 'KAR',
    pace: 67,
    land: 'snow',
    dust: 0xdfe7f0,
    light: {
      sun: [148, 21],
      color: 0xffe6cc,
      power: 4.6,
      mist: 1,
      cover: 0.4,
      haze: 1.05,
      exposure: 0.8,
      ground: 0xaab4be,
      ambient: 0.95,
    },
    points: [
      [0, 0, 0],
      [0, 3, -230],
      [-96, 15, -395],
      [-28, 27, -545],
      [150, 34, -575],
      [265, 26, -430],
      [420, 30, -350],
      [600, 21, -410],
      [712, 12, -270],
      [640, 8, -95],
      [470, 10, -30],
      [452, 5, 130],
      [330, 2, 255],
      [140, 1, 262],
      [22, 0, 170],
    ],
  },
  {
    name: 'MONAKO LİMANI',
    laps: 2,
    theme: 'monaco',
    // No take-off inside the tunnel.
    jumps: [0.083, 0.265, 0.72, 0.93],
    label: 'MONAKO',
    pace: 74,
    land: 'town',
    light: {
      sun: [152, 38],
      color: 0xfff0d8,
      power: 5.7,
      mist: 0.8,
      cover: 0.26,
      haze: 0.62,
      exposure: 0.95,
    },
    points: [
      [0, 0, 0],
      [0, 1, -190],
      [62, 5, -318],
      [205, 16, -392],
      [318, 23, -500],
      [462, 24, -505],
      [538, 18, -400],
      [482, 13, -290],
      [560, 8, -190],
      [612, 3, -60],
      [606, 2, 80],
      [520, 2, 190],
      [408, 1, 196],
      [300, 1, 268],
      [172, 1, 258],
      [62, 1, 268],
      [6, 0, 160],
    ],
  },
  {
    name: 'İSTANBUL BOĞAZI',
    laps: 2,
    theme: 'istanbul',
    bridges: [
      [490, 1000],
      [1870, 2150],
    ],
    label: 'İSTANBUL',
    pace: 76,
    land: 'town',
    light: {
      sun: [250, 15],
      color: 0xffbf86,
      power: 5.4,
      mist: 1.6,
      cover: 0.36,
      wisps: 0.85,
      haze: 0.72,
      exposure: 1.14,
      warmth: [1.03, 1, 0.94],
      ambient: 1.1,
    },
    points: [
      [0, 0, 0],
      [0, 3, -220],
      [52, 14, -372],
      [190, 27, -452],
      [400, 32, -462],
      [610, 27, -446],
      [742, 16, -340],
      [742, 8, -180],
      [655, 5, -70],
      [688, 3, 72],
      [622, 3, 212],
      [470, 7, 274],
      [300, 7, 268],
      [165, 3, 322],
      [40, 1, 268],
      [2, 0, 130],
    ],
  },
]
const up = V(0, 1, 0)
// Grip scales cornering and braking, drag costs speed, rough shakes the springs.
export const surfaces = {
  snow: { grip: 0.63, drag: 1.1, rough: 0.05, dust: 0xf4f9ff },
  asphalt: { grip: 1, drag: 0 },
  stone: { grip: 0.9, drag: 0.5, rough: 0.34 },
  dirt: { grip: 0.79, drag: 1, rough: 0.2, dust: 0xb98a5c },
  sand: { grip: 0.72, drag: 1.7, rough: 0.07, dust: 0xf0d8a4 },
}
const verges = {
  snow: { grip: 0.46, drag: 10, rough: 0.16, dust: 0xffffff },
  dirt: { grip: 0.6, drag: 7, rough: 0.5, dust: 0x9c8453 },
  sand: { grip: 0.56, drag: 8.5, rough: 0.22, dust: 0xf0d8a4 },
}
export class Course {
  constructor(id) {
    Object.assign(this, courses[id])
    this.id = id
    this.recordId = id === 0 ? '0.v2' : String(id)
    const path = new T.CatmullRomCurve3(
      this.points.map((a) => V(...a)),
      true,
    )
    path.arcLengthDivisions = 5000
    this.length = Math.round(path.getLength())
    this.samples = []
    const fwd = (d) => path.getTangentAt(((d + this.length) % this.length) / this.length)
    for (let i = 0; i < this.length; i++) {
      const f = fwd(i),
        r = f.clone().cross(up).normalize(),
        n = r.clone().cross(f)
      const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(r, n, f.clone().negate()))
      this.samples.push({
        p: path.getPointAt(i / this.length),
        q,
        grade: f.y,
        curve:
          fwd(i + 6)
            .sub(fwd(i - 6))
            .dot(r) / 12,
      })
    }
    this.ground = surfaces[this.surface || 'asphalt']
    this.verge = verges[this.surface] || null
    this.ramps = this.verge
      ? this.runways()
      : (this.jumps || [0.083, 0.29, id === 0 ? 0.58 : 0.548, 0.806]).map((t, i) => ({
          d: Math.round(this.length * t),
          x: [-4.55, 4.55, 0, -4.55][i],
        }))
    // Inner face of the barrier. Natural tracks have a wide verge with trees.
    this.edge = this.verge ? 20.6 : 9.96
    this.trees = []
    if (this.verge) {
      const place = random(911 + id)
      for (let d = 46; d < this.length - 12; d += 17)
        for (const s of [-1, 1]) {
          if (place() < 0.45) continue
          // Nobody can steer in the air, so keep the landing zones open.
          if (this.ramps.some((r) => this.gap(d, r.d) > 30 && this.gap(d, r.d) < 215)) continue
          const x = s * (13.3 + place() * 5.8)
          this.trees.push({ d: d + place() * 9, x, r: 0.34 + place() * 0.14, size: place() })
        }
    }
    this.pickups = []
    const rng = random(72 + id)
    for (let d = 85; d < this.length - 65; d += 111) {
      if (this.ramps.some((r) => Math.abs(r.d - d) < 49)) continue
      this.pickups.push({ d, x: (Math.floor(rng() * 3) - 1) * 5.6, timer: 0 })
    }
  }
  // Nobody can steer in the air. Without a wall beside the road a ramp needs a
  // straight run-up and a flight that comes down on the road.
  runways() {
    const spots = []
    for (let d = 130; d < this.length - 190; d += 5) {
      let bend = 0
      for (let s = -80; s <= 0; s += 5) bend = Math.max(bend, Math.abs(this.sample(d + s).curve))
      for (const x of [-4.55, 0, 4.55]) {
        let angle = 0,
          side = x,
          miss = 0
        for (let s = 0; s < 150; s += 5) {
          angle -= this.sample(d + s).curve * 5
          side += angle * 5
          if (s > 60) miss = Math.max(miss, Math.abs(side))
        }
        spots.push({ d, x, cost: miss + bend * 500 })
      }
    }
    spots.sort((a, b) => a.cost - b.cost)
    const ramps = []
    for (const { d, x, cost } of spots)
      if (cost < 16 && ramps.length < 4 && ramps.every((r) => Math.abs(this.gap(r.d, d)) > 300))
        ramps.push({ d, x })
    return ramps.sort((a, b) => a.d - b.d)
  }
  under(x) {
    return this.verge && Math.abs(x) > 9.9 ? this.verge : this.ground
  }
  // Compass heading of the road in the ground plane.
  heading(d) {
    const { p } = this.sample(d),
      n = this.sample(d + 1).p
    return Math.atan2(n.x - p.x, p.z - n.z)
  }
  sample(d) {
    return this.samples[((Math.round(d) % this.length) + this.length) % this.length]
  }
  // Forward component along the offset curve. The inside line is shorter.
  advance(car, dt) {
    const curvature = this.sample(car.d).curve
    const forward = Math.sqrt(Math.max(0, car.v * car.v - car.side * car.side))
    return (dt * forward) / clamp(1 - curvature * car.x, 0.71, 1.29)
  }
  at(d) {
    const u = ((d % this.length) + this.length) % this.length,
      i = Math.floor(u)
    const a = this.samples[i],
      b = this.samples[(i + 1) % this.length],
      f = u - i
    return { p: a.p.clone().lerp(b.p, f), q: a.q.clone().slerp(b.q, f), curve: mix(a.curve, b.curve, f) }
  }
  point(d, x = 0, h = 0) {
    const a = this.at(d)
    return V(x, h, 0).applyQuaternion(a.q).add(a.p)
  }
  place(obj, d, x = 0, h = 0) {
    const a = this.at(d)
    obj.position.set(x, h, 0).applyQuaternion(a.q).add(a.p)
    obj.quaternion.copy(a.q)
  }
  gap(a, b) {
    return ((((a - b) % this.length) + 1.5 * this.length) % this.length) - this.length * 0.5
  }
  rampHeight(d, x) {
    for (const r of this.ramps) {
      const t = this.gap(d, r.d)
      if (t >= -16 && t <= 0 && Math.abs(x - r.x) < 2.67) return (16 + t) * 0.138
    }
    return 0
  }
  get total() {
    return this.length * this.laps
  }
  get km() {
    return (this.total / 1000).toFixed(1).replace('.', ',') + ' km'
  }
}
