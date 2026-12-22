import { Effects } from './effects.js'
import * as T from 'three'
import { V, Batch, clamp, damp, texture } from './util.js'
import { makeCar } from './car.js'
import { lift } from './contact.js'
import { Recoil, course } from './recoil.js'
import { road } from './road.js'
import { scenery } from './scenery.js'
import { sky } from './sky.js'
const pristine = { dents: [] }
const rivals = [0xffce00, 0x00c6ff, 0xeef2ff, 0xbe3bfd, 0x42ec72]
// A box of flakes that wraps round the camera, so it never runs out.
function snowfall(scene) {
  const n = 1500,
    size = 46
  const seeds = Float32Array.from({ length: n * 3 }, () => Math.random() * size)
  const g = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(n * 3), 3)
  g.setAttribute('position', pos)
  const dot = texture(32, 32, (c) => {
    const r = c.createRadialGradient(16, 16, 0, 16, 16, 16)
    r.addColorStop(0, '#fff')
    r.addColorStop(1, '#fff0')
    c.fillStyle = r
    c.fillRect(0, 0, 32, 32)
  })
  const o = new T.Points(
    g,
    new T.PointsMaterial({
      map: dot,
      color: 0xffffff,
      size: 0.17,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    }),
  )
  o.frustumCulled = false
  scene.add(o)
  const wrap = (v, c) => ((((v - c) % size) + size * 1.5) % size) - size / 2 + c
  return (eye, t) => {
    for (let i = 0; i < n; i++) {
      const sway = Math.sin(t * 0.9 + i) * 0.8
      pos.setXYZ(
        i,
        wrap(seeds[i * 3] + sway + t * 1.6, eye.x),
        wrap(seeds[i * 3 + 1] - t * (3 + (i % 5) * 0.5), eye.y),
        wrap(seeds[i * 3 + 2] + t * 0.8, eye.z),
      )
    }
    pos.needsUpdate = true
  }
}
export class View {
  constructor() {
    this.renderer = new T.WebGLRenderer({
      canvas: document.querySelector('#screen'),
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.camera = new T.PerspectiveCamera(52, 1, 0.08, 2050)
    this.resize()
    this.car = makeCar(0xff200e, true)
    this.others = rivals.map((c) => makeCar(c))
    this.recoil = new Recoil()
    addEventListener('resize', () => this.resize())
  }
  resize() {
    this.camera.aspect = innerWidth / innerHeight
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio, 1.6, Math.sqrt(2400000 / (innerWidth * innerHeight))),
    )
    this.renderer.setSize(innerWidth, innerHeight, false)
    this.camera.updateProjectionMatrix()
    if (this.scene) this.renderer.render(this.car?.parent ?? this.scene, this.camera)
  }
  load(track) {
    if (this.scene) {
      this.car.removeFromParent()
      this.others.forEach((o) => o.removeFromParent())
      const resources = new Set([this.scene.environment])
      this.scene.traverse((o) => {
        if (o.isInstancedMesh) o.dispose()
        if (o.geometry) resources.add(o.geometry)
        if (o.material) {
          resources.add(o.material)
          if (o.material.map) resources.add(o.material.map)
          if (o.material.uniforms?.tex) resources.add(o.material.uniforms.tex.value)
        }
      })
      resources.forEach((o) => o.dispose())
    }
    const scene = (this.scene = new T.Scene())
    this.tr = track
    this.dome = sky(scene, track)
    const batch = new Batch(scene)
    this.roadLight = road(scene, track, batch)
    this.fx = new Effects(scene)
    scenery(scene, track, batch)
    batch.finish()
    this.flakes = track.surface === 'snow' ? snowfall(scene) : null
    scene.add(this.car, ...this.others)
  }
  menu(t) {
    const cam = this.camera,
      aspect = cam.aspect,
      portrait = aspect < 0.95
    this.others.forEach((o) => (o.visible = false))
    this.car.visible = true
    if (this.fx) this.fx.root.visible = false
    this.tr.place(this.car, 36, -2.03, 0.018)
    this.car.update(0, false, false, 0, 0)
    this.car.worn(pristine, 0)
    this.roadLight(this.car, 0, 0)
    const a = 0.655 + 0.047 * Math.sin(t * 0.24),
      r = 7.28
    const target = this.car.position.clone()
    cam.position.copy(target).add(V(-Math.sin(a) * r, 1.65 + 0.13 * Math.sin(t * 0.32), Math.cos(a) * r))
    cam.fov = portrait
      ? T.MathUtils.radToDeg(2 * Math.atan(0.465 / aspect))
      : T.MathUtils.radToDeg(2 * Math.atan(0.63 / Math.min(2.08, aspect)))
    cam.setViewOffset(
      innerWidth,
      innerHeight,
      portrait ? 0 : -innerWidth * 0.136,
      portrait ? -0.035 * innerHeight : -innerHeight * (aspect > 1.97 ? 0.074 : 0.119),
      innerWidth,
      innerHeight,
    )
    cam.lookAt(target.add(V(0, 0.726, 0)))
    this.draw(t)
  }
  reset() {
    this.camera.clearViewOffset()
    this.camera.aspect = innerWidth / innerHeight
    this.facing = null
    this.kick = 0
    this.fx.root.visible = true
    this.fx.reset()
    this.pitch = 0
    this.roll = 0
    this.slide = 0
    this.lift = 0
    this.zoom = 0
    this.camMode = null
    this.recoil.reset()
  }
  // Friends keep the colour they chose.
  dress(race, colors) {
    this.others.forEach((car, i) => car.paint.color.setHex(rivals[i]))
    for (const b of race.bots) if (b.human) this.others[b.slot].paint.color.setHex(colors[b.paint])
  }
  // Where on the screen something above a car is, or null when out of sight.
  label(b) {
    const v = this.tr.point(b.d, b.x, b.air + 1.75).project(this.camera)
    return v.z > 1 || !this.others[b.slot].visible
      ? null
      : { x: ((v.x + 1) * innerWidth) / 2, y: ((1 - v.y) * innerHeight) / 2, near: v.z }
  }
  race(race, t, dt, mode) {
    const { player: p, bots, handling: h } = race,
      cam = this.camera,
      tr = this.tr
    const speed = Math.abs(p.v) / 99
    // The camera hangs behind the car, not behind the road, and turns with it.
    this.camMode = this.camMode === null ? mode : damp(this.camMode, mode, 9, dt)
    const near = this.camMode
    const facing = tr.heading(p.d) + course(p) - h.slide * 0.1
    if (this.facing === null) this.facing = facing
    const swing = Math.atan2(Math.sin(facing - this.facing), Math.cos(facing - this.facing))
    this.facing += swing * (1 - Math.exp(-(race.wrecked ? 1.5 : p.adrift ? 5 : 9.5) * dt))
    this.kick = damp(this.kick, h.power, 7, dt)
    this.roll = damp(this.roll, p.roll, 5.3, dt)
    this.slide = damp(this.slide, h.slide, 6, dt)
    this.pitch = damp(this.pitch, clamp(h.acceleration / 29, -1.4, 1), 6, dt)
    this.zoom = damp(this.zoom, speed, 5, dt)
    this.lift = damp(this.lift, p.air, 14, dt)
    const behind =
      7.16 - 1.85 * near + this.pitch * 0.45 + this.kick * 0.32 + Math.max(0, 0.77 - cam.aspect) * 5.5
    const high = 3.0 - 1.07 * near - this.zoom * 0.28 - this.pitch * 0.15 + Math.abs(this.slide) * 0.38
    const turn = this.facing - tr.heading(p.d)
    const dx = Math.sin(this.facing),
      dz = -Math.cos(this.facing)
    const along = Math.cos(turn)
    const body = tr.point(p.d, p.x)
    // Heights come from the road, so crests and dips stay readable.
    const height = (d) => tr.at(p.d + d * along).p.y
    cam.position.set(body.x - dx * behind, 0, body.z - dz * behind)
    // Keep the lens on this side of the barrier when the car stands across the road.
    const out = p.x - Math.sin(turn) * behind,
      over = out - clamp(out, -tr.edge + 0.5, tr.edge - 0.5)
    if (over) {
      const side = tr.point(p.d, over).sub(tr.point(p.d, 0))
      cam.position.x -= side.x
      cam.position.z -= side.z
    }
    cam.position.y = height(-behind) + high + this.lift * 0.85 + h.spring * 0.86
    const jolt = this.recoil
    jolt.step(race, dt)
    const aside = jolt.across + jolt.rattle + Math.sin(t * 83) * this.kick * 0.012
    cam.position.x += dx * jolt.along - dz * aside
    cam.position.z += dz * jolt.along + dx * aside
    cam.position.y += Math.sin(t * 63) * race.shake * 0.24 - Math.abs(jolt.along) * 0.16
    const ahead = 12 + this.zoom * 3
    cam.lookAt(body.x + dx * ahead, height(ahead) + 1.13 + p.air * 0.66, body.z + dz * ahead)
    cam.rotateZ(-this.roll * 0.04 - this.slide * 0.021 - jolt.roll + jolt.rattle * 0.12)
    cam.fov =
      55 +
      near * 7 +
      this.zoom * 10 +
      this.kick * 7 +
      this.pitch * 1.5 +
      Math.max(0, 1.17 - cam.aspect) * 21 -
      jolt.punch * 7
    cam.updateProjectionMatrix()
    const place = (car, c) => {
      tr.place(car, c.d, c.x, c.air + 0.019 + lift(c))
      car.rotateY(c.yaw - c.a)
      car.rotateX(c.pitch + c.nod)
      car.rotateZ(c.tilt)
      car.worn(c, c === p ? (race.wrecked ? 1 : (1 - h.shape) * 0.85) : Math.min(0.75, c.wear))
      car.update(c.v * dt, c.boost, c.brake, c.air, c.roll, c === p ? h : null)
    }
    this.car.visible = true
    place(this.car, p)
    this.others.forEach((car) => (car.visible = false))
    bots.forEach((b) => {
      const car = this.others[b.slot],
        gap = tr.gap(b.d, p.d)
      car.visible = gap > -3.6 && gap < 365
      if (car.visible) place(car, b)
    })
    this.fx.step(race, dt)
    this.roadLight(this.car, h.power, p.brake ? 1 : 0)
    this.draw(t)
  }
  draw(t) {
    for (const p of this.tr.pickups) {
      p.holder.visible = p.timer <= 0
      p.obj.position.y = 0.16 * Math.sin(t * 3 + p.d)
      p.obj.rotation.y = Math.sin(t * 2 + p.d) * 0.62
    }
    this.dome.position.copy(this.camera.position)
    this.flakes?.(this.camera.position, t)
    this.renderer.render(this.scene, this.camera)
  }
}
