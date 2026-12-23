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

// The driving buttons on a phone and the screen for arranging them.
export class Pad {
  // game: { load(), save(text), closed() }
  constructor(game) {
    this.game = game
    this.hud = $('hud')
    this.buttons = [...document.querySelectorAll('#touch [data-k], #gun')]
    let raw
    try {
      raw = JSON.parse(game.load())
    } catch {}
    this.layout = tidyLayout(raw)
    this.apply()
    addEventListener('resize', () => this.apply())
    // While arranging, a button moves instead of doing its job.
    this.hud.addEventListener('pointerdown', (e) => this.grab(e), true)
    this.hud.addEventListener('pointermove', (e) => this.drag(e), true)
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
  get way() {
    return page.w > page.h ? 'wide' : 'tall'
  }
  apply() {
    for (const b of this.buttons) {
      const [x, y] = this.layout[this.way][b.dataset.k] ?? [0, 0]
      b.style.translate = x || y ? x * page.w + 'px ' + y * page.h + 'px' : ''
      b.style.scale = this.layout.size === 1 ? '' : this.layout.size
    }
    this.hud.classList.toggle('pedal', this.layout.gas)
    $('padSize').value = this.layout.size
    $('padGas').textContent = this.layout.gas ? 'GAZ: DÜĞMEYLE' : 'GAZ: OTOMATİK'
    $('padGas').setAttribute('aria-pressed', String(this.layout.gas))
  }
  edit() {
    this.hud.classList.add('editing')
    this.hud.hidden = false
    this.apply()
    this.fit()
  }
  stop() {
    if (!this.editing) return
    this.held = null
    this.hud.classList.remove('editing')
    this.game.save(JSON.stringify(this.layout))
  }
  // Nobody should be able to lose a button off the edge.
  place(b, x, y) {
    const [oldX, oldY] = this.layout[this.way][b.dataset.k] ?? [0, 0]
    const r = b.getBoundingClientRect()
    if (!r.width) return
    const left = r.left - oldX * page.w,
      top = r.top - oldY * page.h
    this.layout[this.way][b.dataset.k] = [
      clamp(x, (4 - left) / page.w, (page.w - 4 - r.width - left) / page.w),
      clamp(y, (4 - top) / page.h, (page.h - 4 - r.height - top) / page.h),
    ]
    this.apply()
  }
  fit() {
    for (const b of this.buttons) {
      const at = this.layout[this.way][b.dataset.k]
      if (at) this.place(b, ...at)
    }
  }
  grab(e) {
    if (!this.editing || e.target.closest('#padPanel')) return
    e.stopPropagation()
    e.preventDefault()
    const b = e.target.closest('#touch [data-k], #gun')
    if (!b || this.held) return
    this.hud.setPointerCapture(e.pointerId)
    const [x, y] = this.layout[this.way][b.dataset.k] ?? [0, 0]
    this.held = { id: e.pointerId, b, x: x - e.clientX / page.w, y: y - e.clientY / page.h }
    b.classList.add('held')
  }
  drag(e) {
    if (this.held?.id !== e.pointerId) return
    e.stopPropagation()
    this.place(this.held.b, this.held.x + e.clientX / page.w, this.held.y + e.clientY / page.h)
  }
  drop() {
    this.held.b.classList.remove('held')
    this.held = null
  }
}
