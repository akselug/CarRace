import { Plate } from './matter.js'
import { random } from './util.js'

// House fronts. One picture holds four bays by four storeys, so neighbours
// differ; tiled() lays them on in true metres.
const held = new Map()
const once = (key, make) => {
  if (!held.has(key)) held.set(key, make())
  return held.get(key)
}
const pick = (rng, a) => a[Math.floor(rng() * a.length)]
const N = 512,
  B = N / 4
const pane = { rough: 0.07, metal: 0.15 }
function glassTone(rng) {
  return pick(rng, ['#1d2730', '#263139', '#151c22', '#2e3a42', '#3a4348'])
}
// Warm rooms, a few cold ones, most of them dark.
function room(rng, share) {
  if (rng() > share) return null
  const [r, g, b] = pick(rng, [
      [255, 205, 150],
      [255, 222, 186],
      [255, 188, 120],
      [222, 232, 255],
      [255, 236, 214],
    ]),
    k = 0.12 + rng() ** 2 * 0.7
  return `rgb(${(r * k) | 0},${(g * k) | 0},${(b * k) | 0})`
}
// Plastered houses with shutters, stone surrounds and small balconies.
export function plaster(i, night = false) {
  return once('plaster' + i + night, () => {
    const rng = random(60 + i),
      tone = ['#d9c09a', '#c9956e', '#e2d6c0', '#c67f63', '#d8b58d', '#cfc3ae'][i % 6],
      wood = ['#3f5f52', '#5d4433', '#476070', '#6b3a2c', '#44553d', '#dcd6c8'][i % 6]
    const p = new Plate(N, [3.4, 3.2, 4, 4], tone, { rough: 0.93, night })
    for (let y = 0; y < 4; y++) {
      p.rect(0, y * B + B - 5, N, 5, { color: '#b9ad9a', depth: 0.58, rough: 0.9 })
      for (let x = 0; x < 4; x++) {
        const cx = x * B + 64,
          top = y * B + 26,
          w = 34,
          h = rng() < 0.3 ? 88 : 62,
          open = rng()
        p.rect(cx - w / 2 - 6, top - 7, w + 12, h + 12, { color: '#cfc5b3', depth: 0.6, rough: 0.85 })
        const light = room(rng, 0.4)
        p.rect(cx - w / 2, top, w, h, { color: glassTone(rng), depth: 0.12, ...pane, glow: light })
        p.rect(cx - 1.5, top, 3, h, { color: '#e3ddd0', depth: 0.24, rough: 0.6 })
        p.rect(cx - w / 2, top + h * 0.42, w, 2.5, { color: '#e3ddd0', depth: 0.24, rough: 0.6 })
        if (open < 0.7)
          for (const s of [-1, 1]) {
            const sx = s < 0 ? cx - w / 2 - 20 : cx + w / 2 + 3
            p.rect(sx, top - 2, 17, h + 3, { color: wood, depth: 0.68, rough: 0.7 })
            for (let k = 3; k < h; k += 5) p.rect(sx + 2, top + k, 13, 2, { color: '#00000050', depth: 0.6 })
          }
        else if (open < 0.85)
          p.rect(cx - w / 2, top, w, h * (0.3 + rng() * 0.5), { color: wood, depth: 0.3, rough: 0.8 })
        if (h > 80) {
          p.rect(cx - 36, top + h - 4, 72, 7, { color: '#a89d8b', depth: 0.95, rough: 0.9 })
          p.rect(cx - 36, top + h - 32, 72, 2, { color: '#1b1b1d', depth: 0.95, rough: 0.5 })
          for (let k = -34; k < 36; k += 5)
            p.rect(cx + k, top + h - 32, 1.6, 30, { color: '#1b1b1d', depth: 0.92, rough: 0.5 })
        }
      }
    }
    return p.age(0.34, 500 + i).material()
  })
}
// Framed blocks of flats: loggias, railings and awnings.
export function flats(i, night = false) {
  return once('flats' + i + night, () => {
    const rng = random(160 + i),
      tone = ['#cbbfae', '#b9b4aa', '#d7c8b0', '#aeb0b0'][i % 4]
    const p = new Plate(N, [3.8, 3.1, 4, 4], tone, { rough: 0.9, night })
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        const l = x * B,
          t = y * B,
          deep = (x + i) % 2 === 0
        const light = room(rng, 0.42)
        if (deep) {
          p.rect(l + 7, t + 12, B - 14, B - 20, { color: '#6d675f', depth: 0.05, rough: 0.9 })
          p.rect(l + 14, t + 20, B - 28, B - 34, { color: glassTone(rng), depth: 0.02, ...pane, glow: light })
          for (const k of [0.33, 0.66])
            p.rect(l + 14 + (B - 28) * k, t + 20, 3, B - 34, { color: '#8b8983', depth: 0.05, rough: 0.5 })
          p.rect(l + 3, t + B - 38, B - 6, 3, { color: '#d8d8d6', depth: 0.8, rough: 0.35, metal: 0.8 })
          p.rect(l + 3, t + B - 34, B - 6, 26, { color: '#6f8086', depth: 0.72, rough: 0.12 })
          p.rect(l + 1, t + B - 9, B - 2, 9, { color: tone, depth: 0.85, rough: 0.9 })
          if (rng() < 0.35)
            p.rect(l + 7, t + 10, B - 14, 12 + rng() * 14, {
              color: pick(rng, ['#a8452f', '#d9cfb6', '#2f5b6e', '#c98f3c']),
              depth: 0.9,
              rough: 0.95,
            })
        } else {
          p.rect(l + 26, t + 26, 76, 66, { color: '#8f8a82', depth: 0.4, rough: 0.8 })
          p.rect(l + 30, t + 30, 68, 58, { color: glassTone(rng), depth: 0.2, ...pane, glow: light })
          p.rect(l + 62, t + 30, 3, 58, { color: '#d9d9d6', depth: 0.3, rough: 0.5 })
          if (rng() < 0.4)
            p.rect(l + 30, t + 30, 68, 10 + rng() * 40, { color: '#c6c2b8', depth: 0.24, rough: 0.9 })
          if (rng() < 0.25) p.rect(l + 104, t + 70, 20, 15, { color: '#d8d8d4', depth: 0.95, rough: 0.6 })
        }
      }
    return p.age(0.3, 900 + i).material()
  })
}
// Offices: curtain walls, ribbon windows and concrete grids.
export function office(i, night = false) {
  return once('office' + i + night, () => {
    const rng = random(260 + i),
      kind = i % 4,
      wall = ['#2a3036', '#8c8a86', '#1c2126', '#5d5a57'][kind]
    const p = new Plate(N, [[3, 3.6, 3, 4.4][kind], 3.7, 4, 4], wall, { rough: 0.45, night })
    for (let y = 0; y < 4; y++) {
      const floorLit = rng() < 0.2 ? 0.7 : 0.13
      for (let x = 0; x < 4; x++) {
        const l = x * B,
          t = y * B
        const [a, b, c, d] = [
          [2, 6, 4, 12],
          [0, 40, 0, 50],
          [1.5, 3, 3, 6],
          [22, 24, 44, 46],
        ][kind]
        const cuts = kind === 1 ? 4 : kind === 3 ? 1 : 2,
          w = (B - c) / cuts
        for (let k = 0; k < cuts; k++) {
          p.rect(l + a + k * w, t + b, w - 2, B - d, {
            color: pick(rng, ['#1a2329', '#202b32', '#141b20', '#27333a']),
            depth: kind === 3 ? 0.15 : 0.42,
            rough: 0.05,
            metal: 0.35,
            glow: room(rng, floorLit),
          })
          if (rng() < 0.22)
            p.rect(l + a + k * w, t + b, w - 2, (B - d) * rng() * 0.7, {
              color: '#77736b',
              depth: 0.42,
              rough: 0.7,
            })
        }
        if (kind === 0)
          p.rect(l, t + B - 16, B, 12, { color: '#39424a', depth: 0.62, rough: 0.3, metal: 0.6 })
      }
    }
    return p.age(0.14, 1300 + i).material(night ? { emissiveIntensity: 1.1 } : {})
  })
}
// Timber houses of the Bosphorus: clapboard, tall narrow windows, white trim.
export function timber(i, night = false) {
  return once('timber' + i + night, () => {
    const rng = random(360 + i),
      tone = ['#8d3a2c', '#d8ccb2', '#a9763f', '#6d8590', '#9a5f49', '#dcd3c1'][i % 6]
    const p = new Plate(N, [2.7, 3.1, 4, 4], tone, { rough: 0.8, night })
    for (let y = 0; y < N; y += 8) p.rect(0, y, N, 1.6, { color: '#00000048', depth: 0.38 })
    for (let y = 0; y < 4; y++) {
      p.rect(0, y * B + B - 8, N, 8, { color: '#e6dfcf', depth: 0.75, rough: 0.7 })
      for (let x = 0; x < 4; x++) {
        const l = x * B + 38,
          t = y * B + 22
        p.rect(l - 7, t - 9, 66, 94, { color: '#e6dfcf', depth: 0.72, rough: 0.7 })
        p.rect(l, t, 52, 80, { color: glassTone(rng), depth: 0.2, ...pane, glow: room(rng, 0.5) })
        p.rect(l + 24, t, 4, 80, { color: '#e6dfcf', depth: 0.5, rough: 0.7 })
        p.rect(l, t + 26, 52, 4, { color: '#e6dfcf', depth: 0.5, rough: 0.7 })
        if (rng() < 0.3) p.rect(l, t, 52, 20 + rng() * 30, { color: '#d9d2c2', depth: 0.22, rough: 0.9 })
      }
    }
    return p.age(0.3, 1700 + i).material()
  })
}
// Rubble masonry of quays, terraces and old towers.
export function masonry(i = 0) {
  return once('masonry' + i, () => {
    const rng = random(460 + i),
      tones = [
        ['#a3947c', '#b5a68c', '#8f826d', '#c0b199', '#9a8c78'],
        ['#8c8a86', '#9d9a94', '#7a7874', '#aaa69d', '#86837c'],
      ][i % 2]
    const p = new Plate(N, [4, 4, 1, 1], '#6f6555', { rough: 0.95 })
    let y = 0
    while (y < N) {
      const h = Math.min(N - y, 24 + rng() * 26)
      let x = 0
      while (x < N) {
        const w = Math.min(N - x, 34 + rng() * 60)
        p.rect(x + 2, y + 2, w - 4, h - 4, {
          color: pick(rng, tones),
          depth: 0.6 + rng() * 0.35,
          rough: 0.92,
        })
        x += w
      }
      y += h
    }
    return p.age(0.5, 2100 + i).material()
  })
}
// Four shops side by side, 5.2 m each: lit rooms behind glass, a name board
// above, and now and then a rolled-down shutter. Drawn in metres.
const TRADES = [
  ['KAHVE', '#ffb566', 'cafe'],
  ['MODA 34', '#fff1de', 'mode'],
  ['MARKET', '#e4f2ff', 'shelf'],
  ['ECZANE', '#dcffe9', 'shelf'],
  ['PLAK', '#ff9ac0', 'shelf'],
  ['FIRIN', '#ffc47c', 'cafe'],
  ['OPTİK', '#eef4ff', 'mode'],
  ['KİTAP', '#ffd49a', 'shelf'],
  ['BİSİKLET', '#fff0d2', 'mode'],
  ['LOKANTA', '#ffa75c', 'cafe'],
  ['ÇİÇEK', '#ffe0d0', 'shelf'],
  ['TERZİ', '#ffe6bd', 'mode'],
]
export function shops(i) {
  return once('shops' + i, () => {
    const n = 1024,
      rng = random(560 + i),
      p = new Plate(n, [5.2, 4.8, 4, 1], '#26262a', { rough: 0.5, night: true }),
      sx = n / 20.8,
      sy = n / 4.8,
      put = (x, y, w, h, o) => p.rect(x * sx, (4.8 - y - h) * sy, w * sx, h * sy, o)
    const c = p.layers[3]
    for (let k = 0; k < 4; k++) {
      const [name, tone, kind] = TRADES[(i * 4 + k) % TRADES.length],
        shut = rng() < 0.16,
        l = k * 5.2
      put(l, 0, 5.2, 0.42, { color: '#3a3a3e', depth: 0.72, rough: 0.45 })
      put(l + 0.22, 0.42, 4.76, 2.86, { color: '#0b0d0f', depth: 0.18, rough: shut ? 0.5 : 0.06, metal: 0.1 })
      if (shut)
        for (let y = 0.44; y < 3.24; y += 0.09)
          put(l + 0.24, y, 4.72, 0.065, { color: '#53565b', depth: 0.42, rough: 0.5, metal: 0.55 })
      else {
        c.save()
        c.scale(sx, -sy)
        c.translate(l + 0.24, -4.8 + 0.42)
        c.beginPath()
        c.rect(0, 0, 4.72, 2.86)
        c.clip()
        interior(c, rng, tone, kind)
        c.restore()
      }
      // Frame, door and the wall between two shops.
      for (const x of [0.2, 1.68, 1.78, 3.4, 4.94])
        put(l + x, 0.42, 0.07, 2.86, { color: '#17181a', depth: 0.62, rough: 0.35, metal: 0.4 })
      put(l + 0.2, 2.62, 4.8, 0.06, { color: '#17181a', depth: 0.62, rough: 0.35, metal: 0.4 })
      put(l + 0.2, 3.24, 4.8, 0.1, { color: '#17181a', depth: 0.7, rough: 0.35, metal: 0.4 })
      put(l - 0.12, 0, 0.3, 4.8, { color: '#4a4744', depth: 0.8, rough: 0.8 })
      put(l + 0.2, 3.42, 4.8, 0.94, {
        color: ['#1b1c20', '#1e2a2b', '#2a1a1b', '#20222c'][(k + i) % 4],
        depth: 0.86,
        rough: 0.4,
      })
      // The name in lit letters; the map gets them too, for shuttered days.
      for (const [layer, colour] of [
        [p.layers[0], '#d8d4cc'],
        [c, shut ? '#201c18' : tone],
      ]) {
        layer.save()
        layer.translate((l + 2.6) * sx, (4.8 - 3.87) * sy)
        layer.scale(sx, sy)
        layer.font = '800 0.62px Arial'
        layer.textAlign = 'center'
        layer.textBaseline = 'middle'
        layer.fillStyle = colour
        layer.fillText(name, 0, 0.03, 4.2)
        layer.restore()
      }
    }
    return p.age(0.14, 2500 + i).material({ emissiveIntensity: 1.5 })
  })
}
// What is seen through the glass, 4.72 by 2.86 m, y pointing up.
function interior(c, rng, tone, kind) {
  const W = 4.72,
    H = 2.86
  const shade = (k) => {
    const v = [1, 3, 5].map((j) => Math.round(parseInt(tone.slice(j, j + 2), 16) * k))
    return `rgb(${v})`
  }
  const back = c.createLinearGradient(0, 0, 0, H)
  back.addColorStop(0, shade(0.07))
  back.addColorStop(0.24, shade(0.17))
  back.addColorStop(0.26, shade(0.3))
  back.addColorStop(1, shade(0.62))
  c.fillStyle = back
  c.fillRect(0, 0, W, H)
  // Side walls, drawn in one-point perspective, and the ceiling with its lamps.
  for (const s of [0, 1]) {
    const x = s * W,
      t = s ? -1 : 1
    c.fillStyle = shade(0.2)
    c.beginPath()
    c.moveTo(x, 0)
    c.lineTo(x + t * 0.7, 0.7)
    c.lineTo(x + t * 0.7, 2.4)
    c.lineTo(x, H)
    c.fill()
  }
  c.fillStyle = shade(0.34)
  c.beginPath()
  c.moveTo(0, H)
  c.lineTo(0.7, 2.4)
  c.lineTo(W - 0.7, 2.4)
  c.lineTo(W, H)
  c.fill()
  const spot = (x, y, r, k) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(255,250,240,${k})`)
    g.addColorStop(0.18, `rgba(255,236,205,${k * 0.45})`)
    g.addColorStop(1, 'rgba(255,220,180,0)')
    c.fillStyle = g
    c.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  const goods = ['#a63a2a', '#2f6f86', '#c79a3a', '#5a7d48', '#d8d2c4', '#7a4a78', '#30343c', '#b5653a']
  const person = (x, h, colour) => {
    c.fillStyle = colour
    c.beginPath()
    c.ellipse(x, h - 0.12, 0.1, 0.125, 0, 0, 7)
    c.ellipse(x, h * 0.64, 0.23, 0.33, 0, 0, 7)
    c.fill()
    c.fillRect(x - 0.15, 0, 0.13, h * 0.55)
    c.fillRect(x + 0.02, 0, 0.13, h * 0.55)
  }
  if (kind === 'shelf')
    for (let row = 0; row < 5; row++) {
      const y = 0.42 + row * 0.39
      for (let x = 0.75; x < W - 0.8;) {
        const w = 0.05 + rng() * 0.12
        c.globalAlpha = 0.45 + rng() * 0.5
        c.fillStyle = pick(rng, goods)
        if (rng() < 0.9) c.fillRect(x, y, w * 0.9, 0.14 + rng() * 0.17)
        x += w
      }
      c.globalAlpha = 1
      c.fillStyle = shade(0.75)
      c.fillRect(0.7, y - 0.03, W - 1.4, 0.03)
    }
  if (kind === 'mode') {
    c.fillStyle = shade(0.8)
    c.fillRect(0.9, 1.98, W - 1.8, 0.03)
    for (let x = 1; x < W - 1; x += 0.09) {
      c.fillStyle = pick(rng, goods)
      c.globalAlpha = 0.7
      c.fillRect(x, 1.2 + rng() * 0.2, 0.075, 0.76)
    }
    c.globalAlpha = 1
    c.fillStyle = shade(0.5)
    c.fillRect(0, 0, W, 0.2)
    for (const x of [0.75, 2.5, 3.9]) {
      person(x, 1.95, pick(rng, ['#e9e2d6', '#38353a', '#a84034']))
      spot(x, 2.2, 0.8, 0.5)
    }
  }
  if (kind === 'cafe') {
    c.fillStyle = '#2a1a10'
    c.fillRect(1.9, 0, 2.2, 1.05)
    c.fillStyle = shade(0.9)
    c.fillRect(1.9, 1.05, 2.2, 0.05)
    for (let x = 2; x < 4; x += 0.16) {
      c.fillStyle = pick(rng, goods)
      c.fillRect(x, 1.5 + (Math.round(x * 6) % 2) * 0.36, 0.09, 0.22)
    }
    person(2.9, 1.75, '#1c1410')
    for (const x of [0.5, 1.4, 4.35]) {
      c.fillStyle = '#1a100a'
      c.fillRect(x - 0.3, 0.72, 0.6, 0.05)
      c.fillRect(x - 0.03, 0, 0.06, 0.72)
      if (rng() < 0.7) person(x + 0.36, 1.32, '#160f0d')
    }
  }
  for (let x = 0.6; x < W; x += 0.88) spot(x, kind === 'cafe' ? 2.02 : 2.52, 0.42, 1)
  // Street light on the pane.
  const sheen = c.createLinearGradient(0, 0, W, H)
  sheen.addColorStop(0.3, 'rgba(160,190,220,0)')
  sheen.addColorStop(0.42, 'rgba(160,190,220,.09)')
  sheen.addColorStop(0.55, 'rgba(160,190,220,0)')
  c.fillStyle = sheen
  c.fillRect(0, 0, W, H)
}
