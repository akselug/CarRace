import { clamp, damp } from './util.js'

// Everyone drives their own car and tells the others where it is, twenty times
// a second. In between, the other cars are carried on along their last course.
export const RATE = 1 / 20
export const SEATS = 6
const LAG = 0.06
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
// Results travel in whole milliseconds, so that every screen shows the same time.
export const official = (t) => Math.floor(t * 1000 + 1e-6) / 1000
const round = (v, n = 100) => Math.round(v * n) / n

export function pack(c, result = 0) {
  return [
    round(c.d),
    round(c.x),
    round(wrap(c.a), 1000),
    round(c.v),
    round(c.rail ? c.side : c.kick),
    round(c.yaw, 1000),
    round(c.air),
    round(c.pitch, 1000),
    round(c.roll),
    (c.boost ? 1 : 0) + (c.brake ? 2 : 0) + (c.done ? 4 : 0) + (c.wreck ? 8 : 0) + (c.rail ? 16 : 0),
    round(result, 1000),
    round(c.wear),
  ]
}
// Whatever arrives was written by somebody else's browser. Accept only a full
// set of sensible numbers.
const limits = [1e6, 24, 3.2, 115, 115, 3, 40, 1, 1, 31, 36000, 1]
export const valid = (s) =>
  Array.isArray(s) &&
  s.length === limits.length &&
  s.every((v, i) => Number.isFinite(v) && Math.abs(v) <= limits[i]) &&
  Number.isInteger(s[9]) &&
  s[9] >= 0

export function receive(c, s) {
  if (!valid(s)) return false
  const [d, x, a, v, side, yaw, air, pitch, roll, flags, result, wear] = s
  c.net = { d, x, a, v, side, yaw, air, pitch, roll, age: 0 }
  c.boost = !!(flags & 1)
  c.brake = !!(flags & 2)
  c.done = !!(flags & 4)
  // A rival that was knocked off its line moves freely for a while.
  const rail = !!(flags & 16)
  if (rail && !c.rail) {
    c.side = c.kick
    c.kick = 0
  }
  if (!rail && c.rail) c.kick = c.side
  c.rail = rail
  c.wreck = flags & 8 ? c.wreck || 0.001 : 0
  c.wear = wear
  if (c.done) c.result = result
  return true
}
export function follow(c, dt, tr) {
  const n = c.net
  if (!n) return
  n.age += dt
  const live = n.age < 0.7
  if (c.wreck) c.wreck += dt
  const ahead = live ? n.v * Math.cos(n.a) - (c.rail ? 0 : n.side * Math.sin(n.a)) : 0,
    aside = live ? n.v * Math.sin(n.a) + n.side * (c.rail ? 1 : Math.cos(n.a)) : 0
  const t = Math.min(n.age, 0.7) + LAG
  const d = n.d + ahead * t,
    x = clamp(n.x + aside * t, -tr.edge + 1, tr.edge - 1)
  c.d += ahead * dt
  c.x += aside * dt
  // A long way off means a restart or a rescue, not a small error.
  const jump = Math.abs(d - c.d) > 14 || Math.abs(x - c.x) > 9
  const blend = jump ? 1 : 1 - Math.exp(-9 * dt)
  c.d += (d - c.d) * blend
  c.x += (x - c.x) * blend
  c.a = wrap(c.a + wrap(n.a - c.a) * (jump ? 1 : 1 - Math.exp(-14 * dt)))
  c.v = damp(c.v, live ? n.v : 0, 12, dt)
  if (c.rail) c.side = damp(c.side, n.side, 12, dt)
  else c.kick = damp(c.kick, n.side, 12, dt)
  for (const k of ['yaw', 'air', 'pitch', 'roll']) c[k] = damp(c[k], n[k], 16, dt)
}
// Finished cars in order of time, then everybody else by distance.
export function standings(race) {
  const all = [{ ...race.me, d: race.player.d, done: race.player.done, result: race.result, own: true }]
  for (const b of race.bots) all.push(b)
  return all.sort((a, b) => b.done - a.done || (a.done ? a.result - b.result : b.d - a.d))
}
