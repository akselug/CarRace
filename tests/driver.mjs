// A feedback driver that only uses what a player can see: the road ahead.
// keys: only fully pressed or released keys. jumps: steer for every ramp.
// Self-contained, because finish.mjs also runs it inside the browser.
export function pilot(race, { keys = false, courage = 1, jumps = false } = {}) {
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
  const p = race.player,
    tr = race.tr
  const look = 9 + p.v * 0.4
  let line = Math.max(-5, Math.min(5, tr.sample(p.d + look).curve * 330))
  let ramp = false
  if (jumps)
    for (const r of tr.ramps) {
      const gap = tr.gap(r.d, p.d)
      if (gap > -4 && gap < 110) {
        line = r.x
        ramp = true
      }
    }
  const a = tr.point(p.d, p.x),
    b = tr.point(p.d + look, line)
  const want = wrap(Math.atan2(b.x - a.x, a.z - b.z) - tr.heading(p.d) - p.a)
  const error = want - race.handling.turnRate * 0.15
  // Rate that follows a circle through the point ahead, as a share of the grip.
  const wheel = (2 * p.v * Math.sin(want)) / look / Math.min(1.75, (67 * tr.ground.grip) / Math.max(p.v, 1))
  let brake = false
  for (let s = 8; s < p.v * 1.5; s += 5) {
    const limit = Math.sqrt(
      (62 * courage * tr.ground.grip) / Math.max(Math.abs(tr.sample(p.d + s).curve), 1e-4),
    )
    if (p.v > Math.sqrt(limit ** 2 + 2 * 26 * tr.ground.grip * s)) brake = true
  }
  const open = [20, 45, 80, 120].every((d) => Math.abs(tr.sample(p.d + d).curve) < 0.0065)
  return {
    gas: !brake,
    brake,
    turn: keys ? (Math.abs(error) < 0.03 ? 0 : Math.sign(error)) : Math.max(-1, Math.min(1, wheel)),
    boost: open && !ramp && Math.abs(error) < 0.1 && race.nitro > 12 && !brake,
    drift: false,
  }
}
