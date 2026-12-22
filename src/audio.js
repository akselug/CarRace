// Synthesised motor, tyres and UI sounds. No audio files are fetched.
export class AudioEngine {
  constructor(on) {
    this.on = on
  }
  init() {
    if (!this.on || !window.AudioContext) return
    if (this.ctx) {
      this.ctx.resume().catch(() => {})
      return
    }
    const a = (this.ctx = new AudioContext())
    const out = (this.master = a.createGain())
    out.gain.value = 0.48
    out.connect(a.destination)
    this.motor = a.createGain()
    this.motor.gain.value = 0
    this.tone = a.createBiquadFilter()
    this.tone.type = 'lowpass'
    this.tone.Q.value = 1.1
    this.motor.connect(this.tone).connect(out)
    // A low firing pulse, harmonics and a quieter, slightly detuned exhaust note.
    this.oscs = ['triangle', 'sine', 'sawtooth', 'triangle'].map((type, i) => {
      const o = a.createOscillator()
      o.type = type
      const gain = a.createGain()
      gain.gain.value = [1, 0.36, 0.44, 0.33][i]
      o.connect(gain).connect(this.motor)
      o.start()
      return o
    })
    const buf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const noise = a.createBufferSource()
    noise.buffer = buf
    noise.loop = true
    noise.start()
    this.shotNoise = this.filterNoise(noise, 1850, 0.5)
    this.wind = this.filterNoise(noise, 602, 1)
    this.tyres = this.filterNoise(noise, 1470, 7)
    this.thump = this.filterNoise(noise, 189, 0.5)
    this.hiss = this.filterNoise(noise, 2800, 0.53)
    this.scrape = this.filterNoise(noise, 3100, 2.2)
    this.crashes = [0, 1, 2].map((i) => this.crumple(i))
    this.rival = a.createOscillator()
    this.rival.type = 'triangle'
    this.rivalGain = a.createGain()
    this.rivalGain.gain.value = 0
    this.pan = a.createStereoPanner()
    this.rival.connect(this.rivalGain).connect(this.pan).connect(out)
    this.rival.start()
    this.siren = a.createOscillator()
    this.sirenGain = a.createGain()
    this.sirenGain.gain.value = 0
    this.siren.type = 'triangle'
    this.siren.connect(this.sirenGain).connect(this.pan)
    this.siren.start()
  }
  filterNoise(noise, hz, q) {
    const a = this.ctx,
      filter = a.createBiquadFilter(),
      g = a.createGain()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = q
    g.gain.value = 0
    noise.connect(filter).connect(g).connect(this.master)
    return g
  }
  // The sound of a car folding: a dull blow, a burst of cracks that thins out,
  // sheet metal ringing in several uneven tones, and glass at the end.
  crumple(n) {
    const a = this.ctx,
      rate = a.sampleRate,
      buf = a.createBuffer(1, Math.floor(rate * 1.15), rate),
      out = buf.getChannelData(0)
    const tones = [163, 271, 419, 683, 1130, 1790, 2870].map((hz, i) => ({
      step: (2 * Math.PI * hz * (1 + 0.07 * n + 0.03 * Math.random())) / rate,
      fade: Math.exp(-(7 + i * 3.4) / rate),
      level: 0,
      at: Math.random() * 6,
      gain: 0.3 / (1 + i * 0.42),
    }))
    let crack = 0,
      low = 0,
      glass = 0,
      next = 0
    for (let i = 0; i < out.length; i++) {
      const t = i / rate
      if (t >= next) {
        // Every crack strikes the metal again.
        const force = Math.exp(-t * 6.5) * (0.45 + 0.55 * Math.random())
        crack = Math.max(crack, force)
        for (const o of tones) o.level = Math.max(o.level, force * (0.4 + 0.6 * Math.random()))
        next = t + 0.006 + Math.random() * (0.02 + t * 0.13)
      }
      if (t > 0.09 && Math.random() < 0.0012 * Math.exp(-(t - 0.09) * 5)) glass = 0.5 * Math.random()
      const noise = Math.random() * 2 - 1
      low += (noise - low) * 0.16
      let v = Math.sin(2 * Math.PI * (52 * t + 1.9 * (1 - Math.exp(-t * 26)))) * Math.exp(-t * 11) * 0.95
      v += (low * 1.5 + noise * 0.35) * crack + noise * glass * 0.4
      for (const o of tones) {
        v += Math.sin(o.at) * o.level * o.gain
        o.at += o.step
        o.level *= o.fade
      }
      crack *= 1 - 52 / rate
      glass *= 1 - 95 / rate
      out[i] = Math.tanh(v * 1.25) * Math.min(1, (out.length - i) / 2000)
    }
    return buf
  }
  // strength from 0 to 1, side from -1 (left) to 1.
  bang(strength, side = 0, volume = 1) {
    if (!this.ctx || !this.on || volume < 0.02) return
    const a = this.ctx,
      src = a.createBufferSource(),
      tone = a.createBiquadFilter(),
      g = a.createGain(),
      pan = a.createStereoPanner()
    src.buffer = this.crashes[Math.floor(Math.random() * 3)]
    // Small knocks are short, bright taps. Big ones are slow and deep.
    src.playbackRate.value = 1.45 - 0.62 * Math.sqrt(strength) + Math.random() * 0.12
    tone.type = 'lowpass'
    tone.frequency.value = 1100 + 8000 * Math.sqrt(strength) * Math.min(1, volume * 1.6)
    g.gain.value = volume * (0.35 + 1.35 * strength)
    pan.pan.value = Math.max(-0.8, Math.min(0.8, side))
    src.connect(tone).connect(g).connect(pan).connect(this.master)
    src.start()
  }
  toggle() {
    this.on = !this.on
    this.init()
    if (this.ctx) this.master.gain.setTargetAtTime(this.on ? 0.48 : 0, this.ctx.currentTime, 0.02)
    this.beep(720, 0.1)
  }
  beep(hz, dur = 0.135, delay = 0) {
    if (!this.ctx || !this.on) return
    const a = this.ctx,
      t = a.currentTime + delay,
      o = a.createOscillator(),
      g = a.createGain()
    o.type = 'sine'
    o.frequency.value = hz
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.36, t + 0.009)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(this.master)
    o.start(t)
    o.stop(t + dur)
  }
  event(type, value) {
    if (!this.ctx || !this.on) return
    if (type === 'shot' || type === 'returnFire') {
      const t = this.ctx.currentTime,
        volume = type === 'shot' ? 1 : 0.42
      for (const [g, peak, end] of [
        [this.shotNoise.gain, 0.95, 0.092],
        [this.thump.gain, 1.52, 0.2],
      ]) {
        g.cancelScheduledValues(t)
        g.setValueAtTime(volume * peak, t)
        g.exponentialRampToValueAtTime(0.0001, t + end)
      }
    }
    if (type === 'hit') this.bang(value, 0, 1)
    if (type === 'jack' || type === 'open') this.beep(170, 0.09)
    if (type === 'pulled') this.beep(240, 0.12)
    if (type === 'punch') {
      const t = this.ctx.currentTime,
        g = this.thump.gain
      g.cancelScheduledValues(t)
      g.setValueAtTime(1.1, t)
      g.exponentialRampToValueAtTime(0.0001, t + 0.13)
    }
    if (type === 'dead') {
      this.beep(330, 0.2)
      this.beep(220, 0.35, 0.18)
    }
    if (type === 'wreck' || type === 'boom') {
      const t = this.ctx.currentTime
      for (const [node, peak, end] of [
        [this.thump.gain, 4.4, 1.9],
        [this.shotNoise.gain, 1.5, 1.2],
        [this.hiss.gain, 0.6, 2],
      ]) {
        node.cancelScheduledValues(t)
        node.setValueAtTime(peak, t)
        node.exponentialRampToValueAtTime(0.0001, t + end)
      }
    }
    if (type === 'bullet' || type === 'ricochet') this.beep(type === 'bullet' ? 2350 : 3100, 0.07)
    if (type === 'reload') {
      this.beep(310, 0.05, 0.18)
      this.beep(240, 0.06, 1)
      this.beep(520, 0.04, 1.17)
      this.beep(390, 0.05, 1.32)
    }
    if (type === 'inject') {
      this.beep(610, 0.08, 0.5)
      for (let i = 0; i < 5; i++) this.beep(520 + i * 90, 0.2, 1.55 + i * 0.24)
    }
    if (type === 'healed') this.beep(1180, 0.25)
    if (type === 'copDown') {
      this.beep(660, 0.1)
      this.beep(990, 0.18, 0.09)
    }
    if (type === 'hit' || type === 'land') {
      const t = this.ctx.currentTime,
        g = this.thump.gain
      g.cancelScheduledValues(t)
      g.setValueAtTime(type === 'hit' ? 2 * value : 1, t)
      g.exponentialRampToValueAtTime(0.0001, t + 0.36)
    }
    if (type === 'boost' || type === 'perfect' || type === 'pass') {
      const t = this.ctx.currentTime,
        g = this.hiss.gain
      g.cancelScheduledValues(t)
      g.setValueAtTime(0.001, t)
      g.linearRampToValueAtTime(type === 'pass' ? 0.12 : 0.35, t + 0.063)
      g.exponentialRampToValueAtTime(0.001, t + 0.53)
    }
    if (type === 'stars' || type === 'block') {
      this.beep(420)
      this.beep(360, 0.21, 0.13)
    }
    if (type === 'exit') this.beep(986, 0.16)
    if (type === 'perfect') {
      this.beep(1090, 0.16)
      this.beep(1635, 0.22, 0.072)
    }
    if (['pickup', 'lap', 'finish'].includes(type)) {
      const freqs = type === 'finish' ? [494, 660, 784, 988, 1318] : [830, 1245]
      freqs.forEach((f, i) => this.beep(f, 0.23, i * 0.093))
    }
  }
  update(race, active) {
    if (!this.ctx || (!active && !this.active)) return
    this.active = active
    const s = race?.player.v || 0,
      t = this.ctx.currentTime
    const h = race.handling,
      p = race.foot || race.player
    const fundamental = h.rpm / 60
    const load = h.throttle * (h.shift ? 0.21 : 1)
    this.oscs.forEach((o, i) =>
      o.frequency.setTargetAtTime(fundamental * [1, 2.015, 0.502, 3.03][i], t, 0.032),
    )
    this.tone.frequency.setTargetAtTime(155 + fundamental * 2.4 + load * 298, t, 0.043)
    this.motor.gain.setTargetAtTime(active && !race.foot ? 0.093 + 0.072 * load : 0, t, 0.035)
    this.wind.gain.setTargetAtTime(active ? (s / 87) ** 2 * 0.21 + h.power * 0.21 : 0, t, 0.08)
    this.tyres.gain.setTargetAtTime(active && !race.airtime ? h.scrub * 0.44 : 0, t, 0.046)
    const rub = active && race.grinding
    this.scrape.gain.setTargetAtTime(rub ? 0.1 + Math.min(0.5, rub.speed * 0.02) : 0, t, rub ? 0.02 : 0.07)
    // Crashes between other cars are heard from where they happen.
    if (active)
      for (const c of race.clashes) {
        if (c.own || c.heard) continue
        c.heard = true
        const x = race.chase ? (c.x - p.x) * Math.cos(p.a) + (c.z - p.z) * Math.sin(p.a) : c.x - p.x,
          far = race.chase ? Math.hypot(c.x - p.x, c.z - p.z) : Math.hypot(race.tr.gap(c.d, p.d), x)
        if (far < 140)
          this.bang(Math.min(1, c.power / 34), x / Math.max(6, far), 0.9 / (1 + (far / 16) ** 1.4))
      }
    let nearest = 32,
      side = 0,
      hz = 110
    let patrol = 180
    for (const b of race.bots) {
      if (race.chase) {
        const d = Math.hypot(p.x - b.x, p.z - b.z)
        if (d < patrol) {
          patrol = d
          side = ((b.x - p.x) * Math.cos(p.a) + (b.z - p.z) * Math.sin(p.a)) / Math.max(4, d)
          nearest = Math.min(32, d)
          hz = 100 + b.v
        }
        continue
      }
      const dist = Math.hypot(race.tr.gap(b.d, p.d), b.x - p.x)
      if (dist < nearest) {
        nearest = dist
        side = (b.x - p.x) / Math.max(3, dist)
        hz = 72 + b.v * 1.44 + (b.v - p.v) * 0.63
      }
    }
    this.siren.frequency.setTargetAtTime(775 + 235 * Math.sin(t * (race.stars > 2 ? 8.9 : 4.8)), t, 0.034)
    this.sirenGain.gain.setTargetAtTime(active && race.chase ? 0.091 * (1 - patrol / 180) ** 2 : 0, t, 0.12)
    this.rival.frequency.setTargetAtTime(hz, t, 0.08)
    this.pan.pan.setTargetAtTime(side, t, 0.052)
    this.rivalGain.gain.setTargetAtTime(active ? 0.109 * (1 - nearest / 32) ** 2 : 0, t, 0.065)
  }
}
