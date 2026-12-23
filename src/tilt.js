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
export function lock(degrees) {
  const size = clamp((Math.abs(degrees) - DEAD) / (FULL - DEAD), 0, 1) ** 1.2
  // Just under one: a full one is read as a key press.
  return Math.sign(degrees) * Math.min(0.99, size)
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
// rotating, so while driving the page turns back by the same amount.
export class Tilt {
  constructor(on) {
    this.on = on
    this.turn = 0
    this.held = null
    this.seen = -1e9
    this.asked = false
    this.sheets = {}
    addEventListener('deviceorientation', (e) => {
      if (e.beta === null || e.gamma === null) return
      this.seen = performance.now()
      if (this.on) this.turn = lock(wheel(e.beta, e.gamma, this.held ?? screenAngle()) ?? 0)
    })
    const settle = () => {
      this.settle()
      // Some phones report the new angle a little after the new size.
      setTimeout(() => this.settle(), 250)
    }
    addEventListener('resize', settle)
    addEventListener('orientationchange', settle)
    // An iPhone only gives permission during a tap, and asks again on each visit.
    addEventListener('click', () => this.on && !this.asked && this.ask())
  }
  // True while the phone really reports its position.
  get live() {
    return this.on && performance.now() - this.seen < 1500
  }
  async ask() {
    this.asked = true
    try {
      const need = globalThis.DeviceOrientationEvent?.requestPermission
      if (need && (await need.call(DeviceOrientationEvent)) !== 'granted') return false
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
  // Called every frame. The page keeps the angle it had when driving began.
  hold(driving) {
    const want = driving && this.live
    if (want === (this.held !== null)) return
    // Sensor gaps must not flip the page in the middle of a race.
    if (!want && driving && this.on) return
    this.held = want ? screenAngle() : null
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
