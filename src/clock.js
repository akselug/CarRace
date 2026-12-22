// Turn one drawn frame into short, equal physics steps.
export function advance(race, dt, input) {
  // A very hard blow stretches time for a moment.
  race.slowmo = Math.max(0, (race.slowmo || 0) - dt)
  race.freeze = Math.max(0, (race.freeze || 0) - dt)
  // Friends share one clock, so it never slows down online.
  const pace = race.crew ? 1 : race.freeze > 0 ? 0.08 : race.slowmo > 0 ? 0.36 : 1
  const span = dt * pace
  const steps = Math.max(1, Math.ceil(span * 120))
  for (let i = 0; i < steps; i++) race.step(span / steps, input)
}
