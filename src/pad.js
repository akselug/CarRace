import { clamp } from './util.js'
import { page } from './tilt.js'

const $ = (id) => document.getElementById(id)
const number = (v, low, high, or) => (Number.isFinite(v) ? clamp(v, low, high) : or)

// Whatever was stored, return a layout that is safe to use. Every button is
// remembered as a step from its usual place, as a share of the page, once for a
// phone held upright and once for a phone held sideways.
export function tidyLayout(raw) {
  const clean = { size: number(raw?.size, 0.7, 1.6, 1), gas: raw?.gas === true, tall: {}, wide: {} }
  for (const way of ['tall', 'wide'])
    for (const [key, at] of Object.entries(raw?.[way] ?? {}))
      if (/^[A-Za-z]{3,12}$/.test(key) && Array.isArray(at))
        clean[way][key] = [number(at[0], -1, 1, 0), number(at[1], -1, 1, 0)]
  return clean
}

const DRIVING = '#touch [data-k], #gun, #rear, #vehicle',
  WALKING = '#hand [data-k], #stick, #vehicle'
// The same key can be a driving and a walking button.
const nameOf = (b) => (b.dataset.k ? (b.closest('#hand') ? 'hand' : '') + b.dataset.k : b.id)

// The buttons on a phone and the screen for arranging them.
export class Pad {
  // game: { load(), save(text), closed() }
  constructor(game) {
    this.game = game
    this.hud = $('hud')
    this.buttons = new Map()
    for (const b of document.querySelectorAll(DRIVING + ',' + WALKING)) this.buttons.set(b, nameOf(b))
    let raw
    try {
      raw = JSON.parse(game.load())
    } catch {}
    this.layout = tidyLayout(raw)
    this.apply()
    addEventListener('resize', () => {
      this.apply()
      this.fit()
    })
    // While arranging, a button moves instead of doing its job.
    this.hud.addEventListener('pointerdown', (e) => this.grab(e), true)
    this.hud.addEventListener('pointermove', (e) => this.drag(e), true)
    this.hud.addEventListener('click', (e) => this.editing && this.button(e) && e.stopPropagation(), true)
    for (const type of ['pointerup', 'pointercancel'])
      this.hud.addEventListener(type, (e) => this.held?.id === e.pointerId && this.drop(), true)
    $('padSize').oninput = (e) => {
      this.layout.size = Number(e.target.value)
      this.apply()
      this.fit()
    }
    $('padGas').onclick = () => {
      this.layout.gas = !this.layout.gas
      this.apply()
    }
    $('padFoot').onclick = () => this.show(!this.walking)
    $('padReset').onclick = () => {
      this.layout = tidyLayout()
      this.apply()
    }
    $('padDone').onclick = () => {
      this.stop()
      game.closed()
    }
  }
  get editing() {
    return this.hud.classList.contains('editing')
  }
  get walking() {
    return this.hud.classList.contains('onFoot')
  }
  get way() {
    return page.w > page.h ? 'wide' : 'tall'
  }
  button(e) {
    return e.target.closest(this.walking ? WALKING : DRIVING)
  }
  apply() {
    const places = this.layout[this.way]
    for (const [b, name] of this.buttons) {
      const [x, y] = places[name] ?? [0, 0]
      b.style.translate = x || y ? x * page.w + 'px ' + y * page.h + 'px' : ''
      b.style.scale = this.layout.size === 1 ? '' : this.layout.size
    }
    this.hud.classList.toggle('pedal', this.layout.gas)
    $('padSize').value = this.layout.size
    $('padGas').textContent = this.layout.gas ? 'GAZ: DÜĞMEYLE' : 'GAZ: OTOMATİK'
    $('padGas').setAttribute('aria-pressed', String(this.layout.gas))
  }
  // Driving and walking have their own buttons.
  show(walking) {
    this.hud.classList.toggle('onFoot', walking)
    $('padFoot').textContent = walking ? 'ARAÇ DÜĞMELERİ' : 'YAYA DÜĞMELERİ'
    this.fit()
  }
  edit(walking = false) {
    this.hud.classList.add('editing')
    this.hud.hidden = false
    $('vehicle').hidden = false
    $('vehicle').textContent ||= 'ARAÇTAN İN'
    this.apply()
    this.show(walking)
  }
  stop() {
    if (!this.editing) return
    this.held = null
    this.hud.classList.remove('editing', 'onFoot')
    this.game.save(JSON.stringify(this.layout))
  }
  // Nobody should be able to lose a button off the edge.
  place(b, x, y) {
    const places = this.layout[this.way],
      name = this.buttons.get(b)
    const [oldX, oldY] = places[name] ?? [0, 0]
    const r = page.box(b)
    if (!r.w) return
    const left = r.x - oldX * page.w,
      top = r.y - oldY * page.h
    places[name] = [
      clamp(x, (4 - left) / page.w, (page.w - 4 - r.w - left) / page.w),
      clamp(y, (4 - top) / page.h, (page.h - 4 - r.h - top) / page.h),
    ]
    this.apply()
  }
  // The screen may be smaller now than when the buttons were placed.
  fit() {
    for (const [b, name] of this.buttons) {
      const at = this.layout[this.way][name]
      if (at) this.place(b, ...at)
    }
  }
  grab(e) {
    if (!this.editing || e.target.closest('#padPanel')) return
    e.stopPropagation()
    e.preventDefault()
    const b = this.button(e)
    if (!b || this.held) return
    this.hud.setPointerCapture(e.pointerId)
    const [x, y] = this.layout[this.way][this.buttons.get(b)] ?? [0, 0]
    const [px, py] = page.at(e.clientX, e.clientY)
    this.held = { id: e.pointerId, b, x: x - px / page.w, y: y - py / page.h }
    b.classList.add('held')
  }
  drag(e) {
    if (this.held?.id !== e.pointerId) return
    e.stopPropagation()
    const [px, py] = page.at(e.clientX, e.clientY)
    this.place(this.held.b, this.held.x + px / page.w, this.held.y + py / page.h)
  }
  drop() {
    this.held.b.classList.remove('held')
    this.held = null
  }
}
