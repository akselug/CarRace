import { contact, motion, recover, scar, strike } from './contact.js'
export { contact } from './contact.js'
import { solid } from './police.js'
import { clamp, random } from './util.js'
import { FAR } from './steal.js'

// Each district has a continuous one-way loop on the right side of the road.
// Staggered spacing keeps the intersections open between passing vehicles.
// A hard blow knocks a car off its loop. It then slides, spins and stays where
// it stops until the player has left the street.
export function traffic(step, n) {
  const rng = random(705)
  const cars = []
  const r = 12,
    half = step - 5.7,
    span = half - r,
    quarter = span * 2 + (r * Math.PI) / 2,
    loop = quarter * 4
  for (let i = -n + 1; i < n; i += 2)
    for (let j = -n + 1; j < n; j += 2) {
      const phase = rng() * quarter,
        speed = 12 + 6 * rng()
      for (let k = 0; k < 4; k++) {
        const car = {
          ...motion(1.1),
          offset: 0,
          cx: i * step,
          cz: j * step,
          travel: k * quarter + phase,
          pace: speed,
          v: speed,
          paint: Math.floor(rng() * 6),
          brake: false,
          loose: 0,
          gone: 0,
          held: 0,
          panic: 0,
          x: 0,
          z: 0,
          a: 0,
        }
        place(car)
        cars.push(car)
      }
    }
  function place(c) {
    const i = Math.floor(c.travel / quarter) % 4
    const s = c.travel % quarter,
      arc = Math.max(0, (s - 2 * span) / r)
    const x = Math.min(span, s - span) + r * Math.sin(arc),
      z = -span - r * Math.cos(arc)
    c.x = c.cx + [x, -z, -x, z][i]
    c.z = c.cz + [z, x, -z, -x][i]
    c.a = ((i + 1) * Math.PI) / 2 + arc
    c.x += Math.cos(c.a) * c.offset
    c.z += Math.sin(c.a) * c.offset
    c.yaw = -c.deflection
  }
  function release(c) {
    if (!c.loose) c.loose = 0.001
  }
  function restore(c) {
    Object.assign(c, motion(1.1), {
      loose: 0,
      gone: 0,
      held: 0,
      panic: 0,
      offset: 0,
      v: 0,
      empty: false,
      who: undefined,
    })
    place(c)
  }
  // Stolen. The loop gets a new car once nobody is there to see it appear.
  function take(c) {
    c.gone = 0.001
    c.loose = 0
    c.x = c.z = FAR
    c.v = 0
  }
  function vacant(c, dt, player) {
    c.gone += dt
    if (c.gone < 20) return
    place(c)
    if (Math.hypot(player.x - c.x, player.z - c.z) > 150) restore(c)
    else c.x = c.z = FAR
  }
  function slide(c, dt, player) {
    c.loose += dt
    recover(c, dt, 0, true)
    c.yaw = -c.deflection + c.swing
    c.v -= clamp(c.v, -10 * dt, 10 * dt)
    c.brake = true
    c.x += (Math.sin(c.a) * c.v + Math.cos(c.a) * c.kick) * dt
    c.z += (-Math.cos(c.a) * c.v + Math.sin(c.a) * c.kick) * dt
    solid(c, false, (speed, hit) => scar(c, hit.lateral, hit.forward, speed))
    for (const o of cars) {
      if (o === c) continue
      const hit = contact(c, o)
      if (!hit) continue
      c.x += hit.nx * hit.depth
      c.z += hit.nz * hit.depth
      const blow = strike(c, o, hit)
      if (!blow) continue
      scar(c, hit.lateral, hit.forward, blow.p, hit.patch)
      scar(o, hit.lateral2, hit.forward2, blow.c, hit.patch)
      if (blow.c > 4) release(o)
    }
    if (c.loose > 7 && player && Math.hypot(player.x - c.x, player.z - c.z) > 150) restore(c)
  }
  function advance(dt, drivers, player = drivers[0]) {
    const wrecks = cars.filter((c) => c.loose)
    for (const [i, c] of cars.entries()) {
      if (c.gone) {
        vacant(c, dt, player)
        continue
      }
      if (c.loose) {
        slide(c, dt, player)
        continue
      }
      if (c.adrift) {
        release(c)
        continue
      }
      c.held = Math.max(0, c.held - dt)
      c.panic = Math.max(0, c.panic - dt)
      recover(c, dt)
      c.offset = clamp(c.offset * Math.exp(-0.95 * dt) + (c.kick + c.deflection * c.v * 0.46) * dt, -4.6, 4.6)
      let gap = loop
      for (let k = 1; k < 4; k++) {
        const next = cars[(i & ~3) + ((i + k) % 4)]
        if (next.gone || next.loose) continue
        gap = (next.travel - c.travel + loop) % loop
        break
      }
      let target = Math.min(c.pace * (c.panic ? 1.9 : 1), Math.max(0, (gap - 6) * 1.9))
      const dx = Math.sin(c.a),
        dz = -Math.cos(c.a)
      for (const list of [drivers, wrecks])
        for (const p of list) {
          const x = p.x - c.x,
            z = p.z - c.z
          if (Math.abs(x) > 23 || Math.abs(z) > 23) continue
          const forward = x * dx + z * dz
          if (forward > 1 && Math.abs(x * dz - z * dx) < 2.85)
            target = Math.min(target, Math.max(0, (forward - 5.2) * 1.55))
        }
      // An empty car stands still. A driver in a struggle only gets short jerks.
      if (c.empty) target = 0
      else if (c.held) target = Math.min(target, 1.1 * Math.max(0, Math.sin(c.travel * 9 + c.held * 40)))
      c.brake = target < c.v - 1 || c.v < 2
      c.v += clamp(target - c.v, -25 * dt, 4.5 * dt)
      c.travel = (((c.travel + c.v * dt) % loop) + loop) % loop
      place(c)
    }
  }
  return { cars, advance, release, take }
}
