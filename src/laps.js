// Compare elapsed time at the same distance, independent of the render frame rate.
export class LapTimer {
  constructor(track, reference = null) {
    this.length = track.length
    this.splits = Math.ceil(track.length / 10)
    this.best =
      Array.isArray(reference) &&
      reference.length === this.splits + 1 &&
      reference.every((x, i) => Number.isFinite(x) && (!i ? x === 0 : x > reference[i - 1]))
        ? reference
        : null
    this.recorded = false
    this.delta = null
    this.current = [0]
    this.start = null
    this.times = []
  }
  step(from, to, time, dt) {
    if (to <= from || to < 0) return
    const passage = (d) => time - (dt * (to - d)) / (to - from)
    if (this.start === null) this.start = passage(0)
    const base = this.times.length * this.length
    const n = this.current.length
    const d = base + (n * this.length) / this.splits
    if (to >= d) {
      const at = passage(d)
      const split = at - this.start
      this.current.push(split)
      if (this.best) this.delta = split - this.best[n]
      if (n === this.splits) {
        this.times.push(split)
        if (!this.best || split < this.best[n]) {
          this.best = this.current
          this.recorded = true
        }
        this.current = [0]
        this.start = at
      }
    }
  }
}
