// Picks how much the graphics card is asked to do. "auto" starts from what the
// device looks like and steps down while frames come too late.
const names = ['auto', 'low', 'medium', 'high', 'ultra']
const steps = [
  [3, 1],
  [3, 0.85],
  [2, 1],
  [2, 0.85],
  [1, 1],
  [1, 0.85],
  [1, 0.72],
  [0, 1],
  [0, 0.8],
]
const recall = () => {
  try {
    return localStorage.getItem('ar1.look') || 'auto'
  } catch {
    return 'auto'
  }
}
export class Quality {
  constructor(renderer, apply) {
    this.apply = apply
    this.start = guess(renderer)
    this.choice = names.includes(recall()) ? recall() : 'auto'
    this.rest()
  }
  rest() {
    const wanted = names.indexOf(this.choice) - 1
    this.at = steps.findIndex(([tier]) => tier === (wanted < 0 ? this.start : wanted))
    ;[this.tier, this.scale] = steps[this.at]
    this.slow = 0
    this.times = []
    this.settle = 1.5
    this.locked = this.choice !== 'auto'
    this.before = 0
  }
  get current() {
    return this.choice === 'auto' ? 'auto' : names[this.tier + 1]
  }
  choose(name) {
    this.choice = names.includes(name) ? name : 'auto'
    try {
      localStorage.setItem('ar1.look', this.choice)
    } catch {}
    this.rest()
    this.apply(this.tier, this.scale)
  }
  move(by) {
    this.at += by
    ;[this.tier, this.scale] = steps[this.at]
    this.slow = 0
    this.times = []
    this.settle = 0.8
    this.apply(this.tier, this.scale)
  }
  recover() {
    // Safe for this session only. Keep the player's saved preference.
    this.before = 0
    this.move(steps.length - 1 - this.at)
  }
  tick(dt) {
    // Longer gaps are a hidden tab, not a slow picture.
    if (dt <= 0 || dt > 0.7) return
    // The first frames after a change also compile shaders.
    if ((this.settle -= dt) > 0) return
    // Respect manual choices at normal frame rates. Under sustained
    // overload, shed a tier while there is still time to free its buffers.
    this.slow = dt > 0.055 ? this.slow + 1 : Math.max(0, this.slow - 2)
    if (this.slow >= 20 && this.tier > 0) {
      this.before = 0
      this.move(steps.findIndex(([tier]) => tier < this.tier) - this.at)
      return
    }
    if (this.locked) return
    this.times.push(dt)
    if (this.times.length < 50) return
    const mid = this.times.sort((a, b) => a - b)[25]
    this.times = []
    if (this.before) {
      // A step that bought nothing: the screen itself runs at this speed, for
      // instance a phone in battery saving mode.
      const same = mid > this.before * 0.95
      this.before = 0
      if (same && Math.abs(mid - 1 / 30) < 0.002) {
        this.locked = true
        this.move(-1)
        return
      }
    }
    if (mid > 0.0205 && this.at < steps.length - 1) {
      this.before = mid
      this.move(1)
    }
  }
}
function guess(renderer) {
  const gl = renderer.getContext(),
    info = gl.getExtension('WEBGL_debug_renderer_info')
  const card = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  if (/swiftshader|llvmpipe|software|basic render/i.test(card)) return 0
  if (matchMedia('(pointer: coarse)').matches) return 1
  return /apple m\d|apple gpu|rtx|gtx|radeon (rx|pro)|arc/i.test(card) ? 3 : 2
}
