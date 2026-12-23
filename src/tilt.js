import { clamp } from './util.js'

const RAD = Math.PI / 180
const DEAD = 2.5, // degrees around straight ahead that do nothing
  FULL = 34 // degrees for full lock
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180

// How far the phone is turned like a steering wheel, in degrees, clockwise
// positive. angle is the turn of the screen contents within the phone, beta and
// gamma come from the deviceorientation event. Null when the phone lies flat.
export function wheel(beta, gamma, angle) {
  // The direction of the sky, seen from the phone.
  const x = -Math.cos(beta * RAD) * Math.sin(gamma * RAD),
    y = Math.sin(beta * RAD)
  if (Math.hypot(x, y) < 0.2) return null
  return wrap(Math.atan2(-x, y) / RAD + angle)
}
// gain above one reaches full lock with less turning.
export function lock(degrees, gain = 1) {
  const size = clamp(((Math.abs(degrees) - DEAD) * gain) / (FULL - DEAD), 0, 1) ** 1.2
  // Just under one: a full one is read as a key press.
  return Math.sign(degrees) * Math.min(0.99, size)
}

// Which way up the player really holds the phone, as the angle the contents need
// to stand upright. Null when it is not clear, or upside down.
export function grip(beta, gamma) {
  const turned = wheel(beta, gamma, 0)
  if (turned === null) return null
  const near = Math.round(-turned / 90) * 90
  if (Math.abs(wrap(-turned - near)) > 32) return null
  const angle = (near + 360) % 360
  return angle === 180 ? null : angle
}

// The page as the player sees it. While steering with the phone it can stand at
// an angle to the browser window, so sizes and touches go through here.
export const page = {
  turn: 0,
  get wide() {
    return this.turn % 180 !== 0
  },
  get w() {
    return this.wide ? innerHeight : innerWidth
  },
  get h() {
    return this.wide ? innerWidth : innerHeight
  },
  // A step across the window as a step across the page.
  step(x, y) {
    if (this.turn === 90) return [y, -x]
    if (this.turn === 270) return [-y, x]
    return this.turn ? [-x, -y] : [x, y]
  },
  // A point of the window as a point of the page.
  at(x, y) {
    if (this.turn === 90) return [y, innerWidth - x]
    if (this.turn === 270) return [innerHeight - y, x]
    return this.turn ? [innerWidth - x, innerHeight - y] : [x, y]
  },
  box(element) {
    const r = element.getBoundingClientRect()
    const [x, y] = this.at(r.left, r.top),
      [x2, y2] = this.at(r.right, r.bottom)
    return { x: Math.min(x, x2), y: Math.min(y, y2), w: Math.abs(x - x2), h: Math.abs(y - y2) }
  },
}

// The style sheet for a page lying on its side: width and height trade places.
export function sideways(css, turn) {
  const side =
    turn === 90
      ? { top: 'right', right: 'bottom', bottom: 'left', left: 'top' }
      : { top: 'left', left: 'bottom', bottom: 'right', right: 'top' }
  return css
    .replace(/([\d.])v([wh])\b/g, (_, n, u) => n + 'v' + (u === 'w' ? 'h' : 'w'))
    .replace(/safe-area-inset-(top|right|bottom|left)/g, (_, s) => 'safe-area-inset-' + side[s])
    .replace(/@media[^{]+/g, (q) =>
      q
        .replace(
          /(min|max)-aspect-ratio:\s*(\d+)\s*\/\s*(\d+)/g,
          (_, m, a, b) => (m === 'min' ? 'max' : 'min') + '-aspect-ratio:' + b + '/' + a,
        )
        .replace(/(min|max)-(width|height)/g, (_, m, d) => m + '-' + (d === 'width' ? 'height' : 'width'))
        .replace(/landscape|portrait/g, (o) => (o === 'portrait' ? 'landscape' : 'portrait')),
    )
}

const screenAngle = () => (((window.orientation ?? screen.orientation?.angle ?? 0) % 360) + 360) % 360

// Steering by turning the phone. Browsers on iPhone cannot stop the screen from
// rotating, so while driving the page turns back by the same amount. With the
// rotation lock of the phone switched on the screen never turns, and then the
// page itself lies down when the phone is held sideways.
export class Tilt {
  constructor(on, gain = 1) {
    this.on = on
    this.gain = gain
    this.turn = 0
    this.held = null
    this.seen = -1e9
    this.way = null
    this.since = 0
    this.driving = false
    this.asked = false
    this.sheets = {}
    this.sensor = (e) => {
      if (e.beta === null || e.gamma === null) return
      this.seen = performance.now()
      if (!this.on) return
      this.turn = lock(wheel(e.beta, e.gamma, this.held ?? screenAngle()) ?? 0, this.gain)
      const way = grip(e.beta, e.gamma)
      if (way !== this.way) this.since = this.seen
      this.way = way
    }
    addEventListener('deviceorientation', this.sensor)
    const settle = () => {
      this.settle()
      // Some phones report the new angle a little after the new size.
      setTimeout(() => this.settle(), 250)
    }
    addEventListener('resize', settle)
    addEventListener('orientationchange', settle)
    // An iPhone only gives permission during a tap, and asks again on each visit.
    addEventListener('click', async () => {
      if (!this.on || this.asked || (await this.ask())) return
      // Refused this time. The arrows come back, the next visit asks again.
      this.on = false
      this.refused?.()
    })
  }
  // True while the phone really reports its position.
  get live() {
    return this.on && performance.now() - this.seen < 1500
  }
  async ask() {
    this.asked = true
    try {
      const need = globalThis.DeviceOrientationEvent?.requestPermission
      if (need) {
        if ((await need.call(DeviceOrientationEvent)) !== 'granted') return false
        // Older iPhones only report to listeners added after the permission.
        removeEventListener('deviceorientation', this.sensor)
        addEventListener('deviceorientation', this.sensor)
      }
    } catch {
      return false
    }
    if (performance.now() - this.seen > 1500) await new Promise((r) => setTimeout(r, 900))
    return performance.now() - this.seen < 1500
  }
  async toggle() {
    this.on = !this.on
    this.turn = 0
    if (!this.on) return true
    if (await this.ask()) return true
    this.on = this.asked = false
    return false
  }
  // Called every frame. While driving the page keeps the angle it had at the
  // start. In the menus it follows the phone, a little later than the browser
  // would, so that the two never turn at the same time.
  hold(driving, typing = false) {
    const began = driving && !this.driving
    this.driving = driving
    let held = this.held
    if (typing || !this.on) held = null
    else if (!this.live) {
      // Sensor gaps must not flip the page in the middle of a race.
      if (!driving) held = null
    } else if (began) held = this.way ?? this.held ?? screenAngle()
    else if (!driving && this.way !== null && performance.now() - this.since > 900) held = this.way
    if (
      began &&
      held !== null &&
      (document.fullscreenElement || matchMedia('(display-mode: standalone)').matches)
    )
      // Android can hold the screen still by itself.
      screen.orientation?.lock?.(screen.orientation.type)?.catch(() => {})
    if (held === this.held) return
    this.held = held
    this.settle()
  }
  settle() {
    const turn = this.held === null ? 0 : (this.held - screenAngle() + 360) % 360
    const changed = turn !== page.turn
    page.turn = turn
    if (turn || changed) {
      const s = document.body.style
      s.position = turn ? 'absolute' : ''
      s.left = s.top = turn ? '50%' : ''
      s.width = turn ? page.w + 'px' : ''
      s.height = turn ? page.h + 'px' : ''
      s.transform = turn ? 'translate(-50%,-50%) rotate(' + turn + 'deg)' : ''
    }
    if (!changed) return
    this.dress(page.wide ? turn : 0)
    dispatchEvent(new Event('resize'))
  }
  dress(turn) {
    if (!this.sheets[0]) {
      if (!turn) return
      const all = document.querySelector('style'),
        fonts = document.createElement('style')
      const faces = /@font-face\s*\{[^}]*\}/g
      const text = all.textContent
      fonts.textContent = (text.match(faces) || []).join('\n')
      this.css = text.replace(faces, '')
      all.before(fonts)
      all.textContent = this.css
      this.sheets[0] = all
    }
    if (!this.sheets[turn]) {
      const s = (this.sheets[turn] = document.createElement('style'))
      s.textContent = sideways(this.css, turn)
      this.sheets[0].after(s)
    }
    for (const [key, s] of Object.entries(this.sheets)) s.disabled = Number(key) !== turn
  }
}
