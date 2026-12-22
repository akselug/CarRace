import { city, district, districts, LIMIT } from './chase.js'
const $ = (id) => document.getElementById(id)
export function radar(ctx, race, full) {
  const p = race.foot || race.player,
    bots = race.bots
  const radius = full ? LIMIT + 13 : race.foot ? 58 : 179
  const scale = 190 / radius
  const x = full ? 0 : p.x,
    z = full ? 0 : p.z
  const face = full ? 0 : p.a
  ctx.save()
  ctx.clearRect(0, 0, 380, 380)
  ctx.translate(190, 190)
  ctx.fillStyle = '#0a0c22ed'
  ctx.beginPath()
  if (full) ctx.rect(-190, -190, 380, 380)
  else ctx.arc(0, 0, 186, 0, Math.PI * 2)
  ctx.fill()
  ctx.clip()
  ctx.rotate(-face)
  ctx.scale(scale, scale)
  ctx.translate(-x, -z)
  ctx.fillStyle = '#536581'
  ctx.fillRect(-LIMIT, -LIMIT, LIMIT * 2, LIMIT * 2)
  ctx.fillStyle = '#161b33'
  for (const o of city.blocks) ctx.fillRect(o.x - o.w / 2, o.z - o.d / 2, o.w, o.d)
  ctx.strokeStyle = '#9caccd'
  ctx.lineWidth = 1.6 / scale
  ctx.strokeRect(-LIMIT, -LIMIT, 2 * LIMIT, 2 * LIMIT)
  if (full) {
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.font = '800 32px Barlow'
    for (const region of districts) ctx.fillText(region.name, region.x, region.z - 22)
  }
  for (const item of race.packages)
    if (!item.taken) {
      ctx.save()
      ctx.translate(item.x, item.z)
      ctx.rotate(Math.PI * 0.25 + face)
      const s = (full ? 7 : 13) / scale
      ctx.fillStyle = '#ffda37'
      ctx.fillRect(-s / 2, -s / 2, s, s)
      ctx.restore()
    }
  for (const [i, c] of bots.entries()) {
    const dx = c.x - p.x,
      dz = c.z - p.z
    const edge = full ? 1 : Math.min(1, (radius - 15) / Math.hypot(dx, dz))
    ctx.save()
    ctx.translate(p.x + edge * dx, p.z + edge * dz)
    const size = (full ? 4.3 : 10) / scale
    ctx.beginPath()
    ctx.arc(0, 0, size, 0, 2 * Math.PI)
    ctx.fillStyle =
      c.wreck || c.readyAt > race.time ? '#555d72' : Math.sin(race.time * 10 + i) > 0 ? '#ff2047' : '#278aff'
    ctx.fill()
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = size * 0.22
    ctx.stroke()
    ctx.restore()
  }
  if (race.foot) {
    for (const o of race.street.officers) {
      ctx.beginPath()
      ctx.arc(o.x, o.z, 7 / scale, 0, Math.PI * 2)
      ctx.fillStyle = '#ff344b'
      ctx.fill()
      ctx.lineWidth = 2 / scale
      ctx.strokeStyle = 'white'
      ctx.stroke()
    }
    for (const o of race.street.theft.citizens) {
      ctx.beginPath()
      ctx.arc(o.x, o.z, 5 / scale, 0, Math.PI * 2)
      ctx.fillStyle = '#ffb347'
      ctx.fill()
    }
    // Without a car of your own there is nothing to point at.
    const c = race.player.gone ? p : race.player
    ctx.globalAlpha = race.player.gone ? 0 : 1
    const k = full ? 1 : Math.min(1, (radius - 6) / Math.max(1, race.street.range))
    ctx.save()
    ctx.translate(p.x + (c.x - p.x) * k, p.z + (c.z - p.z) * k)
    ctx.rotate(c.a)
    ctx.fillStyle = '#31ecff'
    ctx.fillRect(-9 / scale, -14 / scale, 18 / scale, 28 / scale)
    ctx.fillStyle = '#061432'
    ctx.fillRect(-7 / scale, -8 / scale, 14 / scale, 6 / scale)
    ctx.restore()
    ctx.globalAlpha = 1
  }
  ctx.translate(p.x, p.z)
  ctx.rotate(p.a)
  const r = (full ? 9 : race.foot ? 12 : 20) / scale
  ctx.beginPath()
  ctx.moveTo(0, -r)
  ctx.lineTo(r * 0.79, r * 0.84)
  ctx.lineTo(0, r * 0.49)
  ctx.lineTo(-r * 0.79, r * 0.84)
  ctx.closePath()
  ctx.lineWidth = 3 / scale
  ctx.strokeStyle = '#101023'
  ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.restore()
  if (!full) {
    ctx.beginPath()
    ctx.arc(190, 190, 185, 0, Math.PI * 2)
    ctx.strokeStyle = '#ffffff8a'
    ctx.lineWidth = 4
    ctx.stroke()
  }
}
export function updateChaseHud(race) {
  const { stars, bust, lost, timeout, free } = race
  const p = race.foot || race.player
  const text = free
    ? 'SERBEST SÜRÜŞ'
    : bust
      ? 'YAKALANIYORSUN'
      : lost
        ? 'İZİNİ KAYBETTİR'
        : race.foot
          ? 'ÇATIŞMA'
          : 'TAKİP'
  $('status').textContent = text
  $('wanted').className = free || lost ? 'cold' : bust ? 'danger' : ''
  $('heat').style.transform =
    'scaleX(' +
    (free ? 0 : bust ? bust / 3 : lost ? lost / timeout : stars === 5 ? 1 : (race.heat % 13) / 13) +
    ')'
  $('heatValue').textContent = free
    ? ''
    : bust
      ? (3 - bust).toFixed(1) + ' sn'
      : lost
        ? Math.ceil(timeout - lost) + ' sn'
        : race.police.active.length + ' EKİP'
  $('zone').textContent = district(p).name
  $('loot').textContent = race.collected + ' / 5'
  $('points').textContent = Math.floor(race.score).toLocaleString('tr-TR')
  $('stars').setAttribute('aria-label', stars + ' yıldız')
  for (const [i, o] of Array.from($('stars').children).entries()) o.classList.toggle('active', i < stars)
  const near = race.bots.filter((c) => Math.hypot(c.x - p.x, c.z - p.z) < 29 && c.seen).length
  $('warning').style.opacity = near ? Math.min(0.6, near * 0.19) : 0
}
