import { CityView } from './city.js'
import { Chase } from './chase.js'
import { radar, updateChaseHud } from './radar.js'
let cityView
import './style.css'
import { Course, courses } from './course.js'
import { View } from './view.js'
import { Race } from './race.js'
import { AudioEngine } from './audio.js'
import { clamp, random } from './util.js'
import { HEAL, RELOAD } from './street.js'
import { advance } from './clock.js'
import { Lobby } from './lobby.js'
import { Tilt, page } from './tilt.js'
import { Pad } from './pad.js'
let buttons
let lobby

const $ = (id) => document.getElementById(id)
const memory = {
  read(key, fallback = 0) {
    try {
      return Number(localStorage.getItem('ar1.' + key) ?? fallback)
    } catch {
      return fallback
    }
  },
  save(key, value) {
    try {
      localStorage.setItem('ar1.' + key, value)
    } catch {}
  },
}
const pad = (n) => String(n).padStart(2, '0')
function stamp(t) {
  const ms = Math.floor(t * 1000 + 1e-6)
  return (
    pad(Math.floor(ms / 60000)) +
    ':' +
    pad(Math.floor(ms / 1000) % 60) +
    '.' +
    String(ms % 1000).padStart(3, '0')
  )
}
const colors = [
  ['Kızıl', 0xc4140a],
  ['Sarı', 0xe39a00],
  ['Turkuaz', 0x0b6b7a],
  ['Mor', 0x5b22b4],
  ['Beyaz', 0xe4e7eb],
]
const stick = { x: 0, z: 0 }
let sense = clamp(memory.read('sense', 1) || 1, 0.3, 2.5),
  mouse = false
// While walking the pointer belongs to the game: every pixel of mouse travel
// turns the view by the same angle and nothing stops at the screen edge.
const screen = document.documentElement
const captured = () => !!document.pointerLockElement
function capture() {
  if (touch || captured() || !race?.foot || state !== 'run' || !screen.requestPointerLock) return
  try {
    screen.requestPointerLock()?.catch?.(() => {})
  } catch {}
}
function release() {
  if (captured()) document.exitPointerLock()
}
let swipe,
  pointer = null,
  padEnter = false,
  queuedShot = false
const keys = new Set(),
  pointers = new Map()
let state = 'menu',
  track,
  view,
  race,
  mapPath,
  mapPos,
  countdown = 0,
  notice = 0,
  mode = 0
let paint = clamp(Math.trunc(memory.read('paint')) || 0, 0, 4),
  touch = matchMedia('(pointer:coarse)').matches
const tilt = new Tilt(touch && !!memory.read('tilt'), clamp(memory.read('tiltGain', 1) || 1, 0.5, 2))
const audio = new AudioEngine(!!memory.read('sound', 1))
function soundIcon() {
  $('soundBtn')
    .querySelector('use')
    .setAttribute('href', audio.on ? '#sound' : '#muted')
}
function toggleSound() {
  audio.toggle()
  soundIcon()
  memory.save('sound', Number(audio.on))
}
function changeColor(i) {
  paint = i
  memory.save('paint', i)
  view.car.paint.color.setHex(colors[i][1])
  Array.from($('swatches').children).forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
}
function newCourse(id) {
  track = new Course((id + courses.length) % courses.length)
  view.load(track)
  $('trackNo').textContent = pad(track.id + 1)
  $('trackTotal').textContent = '/ ' + pad(courses.length)
  $('field').textContent = track.label || '6 pilot'
  $('field')
    .previousElementSibling.querySelector('use')
    .setAttribute('href', track.surface ? '#road' : '#users')
  $('name').innerHTML = track.name.replace(' ', ' <br>')
  $('length').textContent = track.km
  const pts = track.samples.filter((_, i) => i % 8 === 0).map((a) => a.p)
  const xs = pts.map((p) => p.x),
    zs = pts.map((p) => p.z)
  const mid = (arr) => (Math.max(...arr) + Math.min(...arr)) / 2
  const x = mid(xs),
    z = mid(zs)
  const ratio = 161 / Math.max(Math.max(...xs) - x, Math.max(...zs) - z)
  mapPos = (d) => {
    const v = track.at(d).p
    return [190 + (v.x - x) * ratio, 190 + (v.z - z) * ratio]
  }
  mapPath = new Path2D()
  for (let d = 0; d < track.length; d += 8) mapPath.lineTo(...mapPos(d))
  mapPath.closePath()
  menu()
}
function menu() {
  state = 'menu'
  release()
  $('sense').hidden = true
  if (view.car.parent !== view.scene) view.scene.add(view.car)
  $('roam').hidden = true
  const record = memory.read('time' + track.recordId)
  $('best').textContent = record ? stamp(record) : '--:--.---'
  $('menu').hidden = false
  $('dialog').hidden = $('hud').hidden = $('room').hidden = true
  document.querySelector('.tools').hidden = false
  clearInput()
  view.menu(performance.now() / 1000)
}
function start(chasing = false, crew = null) {
  audio.init()
  release()
  $('sense').hidden = true
  clearInput()
  let reference = null
  try {
    reference = JSON.parse(localStorage.getItem('ar1.lap' + track.recordId))
  } catch {}
  $('hud').classList.toggle('chasing', chasing)
  $('hud').classList.remove('walking')
  $('vehicle').hidden = $('combat').hidden = true
  $('carLife').hidden = !chasing
  $('sight').hidden = true
  $('hud').classList.remove('aiming')
  $('restart').textContent = chasing ? 'YENİ TAKİP' : 'TEKRAR YARIŞ'
  $('room').hidden = true
  $('roam').hidden = true
  $('map').title = chasing ? 'Şehir haritası (Tab)' : ''
  $('chaseHint').textContent = touch
    ? 'Harita için radara dokun'
    : 'Tab  •  Harita     E  •  Araçtan in     Fare  •  Nişan al, tıkla ateş et'
  if (chasing) {
    cityView ??= new CityView(view.renderer, view.quality.tier > 1)
    cityView.reset()
    race = new Chase(event)
  } else {
    race = new Race(track, event, reference, crew)
    view.dress(
      race,
      colors.map(([, c]) => c),
    )
  }
  $('restart').hidden = !!crew
  buttons.stop()
  $('gather').hidden = !crew?.host
  $('home').textContent = crew ? 'ODADAN ÇIK' : 'ANA MENÜ'
  countdown = 3
  notice = 0
  $('toast').textContent = ''
  $('dialog').hidden = $('menu').hidden = true
  document.querySelector('.tools').hidden = true
  $('hud').hidden = false
  buttons.fit()
  state = 'ready'
  view.reset()
  audio.beep(445)
  return race
}
function clearInput() {
  keys.clear()
  stick.x = stick.z = 0
  swipe = null
  queuedShot = false
  document.querySelector('#stick i').style.transform = ''
  pointers.clear()
  document.querySelectorAll('.down').forEach((e) => e.classList.remove('down'))
}
function pause() {
  if (state === 'paused') {
    state = countdown > 0 ? 'ready' : 'run'
    $('dialog').hidden = true
    $('hud').hidden = false
    document.querySelector('.tools').hidden = true
    audio.init()
    capture()
  } else if (state === 'ready' || state === 'run') {
    clearInput()
    state = 'paused'
    $('lookPick').value = view.quality.current
    release()
    $('sense').hidden = !race.chase || touch
    $('subtitle').textContent = race.chase ? 'AÇIK DÜNYA' : track.name
    $('headline').textContent = race.crew ? 'MENÜ' : 'DURAKLATILDI'
    const help = race.crew
      ? 'Arkadaşların yarışmaya devam ediyor, oyun durmaz. R ile piste dönebilirsin.'
      : race.free
        ? touch
          ? 'Arabadan inip yürüyebilirsin. Ateş edersen polisler peşine düşer. Mavi işaret arabanı gösterir.'
          : 'E ile arabadan in. Ateş edersen polisler peşine düşer. Mavi işaret arabanı gösterir.'
        : race.chase
          ? touch
            ? 'Polis arabası dahil her arabaya binebilirsin. Şoför direnirse düğmeye bas bas. Yaya iken ekranı sürükleyerek nişan al. İğne 3 saniyede canını doldurur. Araban ölürse in ve yenisini bul.'
            : 'E ile in, polis arabası dahil her arabaya bin. Şoför direnirse E’ye bas bas. Fareyle nişan al, tıkla ateş et, arabadan da olur. C siper, H iğne, R şarjör. Araban ölürse in ve yenisini bul.'
          : touch
            ? 'Araba kendi kendine dönmez, viraja sen sokacaksın. Erken frenle. Sıkışırsan Frene basılı tutup geri çık.'
            : 'Araba kendi kendine dönmez, viraja sen sokacaksın. Erken frenle. Sıkışırsan S ile geri çık veya R ile piste dön. 32 m çarpmadan drift yapıp bırakınca 1,1 saniye içinde nitroya bas.'
    $('results').innerHTML = '<p>' + help + '</p>'
    $('roam').hidden = !race.chase || race.free
    $('resume').hidden = false
    $('setPad').hidden = !touch
    $('hud').hidden = true
    $('dialog').hidden = document.querySelector('.tools').hidden = false
  }
  audio.update(race, false)
}
function openMap() {
  if (!race?.chase) return
  if (state === 'atlas') {
    state = 'run'
    $('atlas').hidden = true
    $('hud').hidden = false
    capture()
    return
  }
  if (state !== 'run') return
  clearInput()
  state = 'atlas'
  release()
  $('hud').hidden = true
  $('closeMap').textContent = race.foot ? 'GERİ DÖN' : 'SÜRÜŞE DÖN'
  $('atlas').hidden = false
  radar($('overview').getContext('2d'), race, true)
  audio.update(race, false)
}
function chaseResult() {
  state = 'finish'
  clearInput()
  buttons.stop()
  release()
  const best = Math.max(race.score, memory.read('escape'))
  memory.save('escape', best)
  $('subtitle').textContent = 'AÇIK DÜNYA'
  $('headline').textContent = {
    escaped: 'KURTULDUN!',
    busted: 'YAKALANDIN',
    wrecked: 'ARACIN PATLADI',
    shot: 'VURULDUN',
    beaten: 'YERE SERİLDİN',
  }[race.ending]
  $('sense').hidden = true
  const items = [
    ['Takip süresi', stamp(race.time)],
    ['Aranma seviyesi', '★'.repeat(race.maxStars)],
    ['Toplanan paket', race.collected + ' / 5'],
    ['Durdurulan ekip', race.downed],
    ['Puan', race.score],
    ['En iyi puan', best],
  ]
  $('results').innerHTML = items.map(([a, b]) => '<div>' + a + '<b>' + b + '</b></div>').join('')
  $('resume').hidden = $('setPad').hidden = true
  $('roam').hidden = false
  $('hud').hidden = true
  $('dialog').hidden = document.querySelector('.tools').hidden = false
}
function roam() {
  countdown = 0
  notice = 0
  race.roam()
  state = 'run'
  $('roam').hidden = $('dialog').hidden = document.querySelector('.tools').hidden = true
  $('hud').hidden = false
  capture()
}
function totalled() {
  state = 'finish'
  clearInput()
  buttons.stop()
  $('subtitle').textContent = track.name + '  /  ' + track.km
  $('headline').textContent = 'PERT OLDUN'
  const items = [
    ['Süre', stamp(race.time)],
    ['Gidilen yol', '%' + Math.round((100 * Math.max(0, race.player.d)) / track.total)],
    ['Sıralama', race.rank + ' / 6'],
  ]
  $('results').innerHTML = items.map(([a, b]) => '<div>' + a + '<b>' + b + '</b></div>').join('')
  $('resume').hidden = $('setPad').hidden = $('hud').hidden = true
  $('dialog').hidden = document.querySelector('.tools').hidden = false
}
function finish() {
  state = 'finish'
  clearInput()
  buttons.stop()
  const key = 'time' + track.recordId,
    best = memory.read(key),
    record = !best || best > race.time
  if (record) memory.save(key, race.time)
  $('subtitle').textContent = track.name + '  /  ' + track.km
  $('headline').textContent = race.rank === 1 ? 'ZAFER!' : race.rank + '. OLDUN'
  const items = [
    ['Sıralama', race.rank + ' / 6'],
    [record ? 'Yeni rekor!' : 'Yarış süren', stamp(race.time)],
    ...race.timer.times.map((time, i) => [i + 1 + '. tur', stamp(time)]),
    ['En hızlı turun', stamp(race.timer.best.at(-1))],
    ['Kusursuz nitro', race.perfects],
    ['Drift mesafesi', Math.round(race.totalDrift) + ' m'],
  ]
  $('results').innerHTML = items.map(([a, b]) => '<div>' + a + '<b>' + b + '</b></div>').join('')
  if (race.crew) ranking()
  $('resume').hidden = $('setPad').hidden = true
  $('hud').hidden = true
  $('dialog').hidden = document.querySelector('.tools').hidden = false
}
// Results of an online race fill in while the others arrive.
function ranking() {
  const rows = lobby.table()
  const place = 1 + rows.findIndex((r) => r[2])
  $('headline').textContent = place === 1 ? 'ZAFER!' : place + '. OLDUN'
  $('results').replaceChildren(
    ...rows.map(([name, time, own]) => {
      const row = document.createElement('div'),
        b = document.createElement('b')
      row.className = own ? 'own' : ''
      b.textContent = time
      row.append(name, b)
      return row
    }),
  )
}
// Back on the road, pointing the right way.
function comeBack() {
  if (state === 'run' && race && !race.chase && race.rescue()) view.fx.last = null
}
function event(type, value) {
  audio.event(type, value)
  // Android phones can shake. iPhones ignore this.
  if (touch && (type === 'hit' || type === 'wreck'))
    navigator.vibrate?.(type === 'wreck' ? [90, 40, 220] : Math.round(14 + 110 * value))
  if (['shot', 'returnFire', 'bullet', 'ricochet', 'reload'].includes(type)) return
  if (type === 'totalled') {
    totalled()
    return
  }
  if (type === 'exitCar') {
    notice = 0
    return
  }
  // Getting in can take a moment, so the hand-over happens here.
  if (type === 'enter') {
    clearInput()
    release()
  }
  if (type === 'result') {
    chaseResult()
    return
  }
  if (type === 'stars' || type === 'package' || type === 'block') {
    $('toast').textContent =
      type === 'stars'
        ? value + ' YILDIZ  •  TAKVİYE GELİYOR'
        : type === 'package'
          ? 'PAKET ALINDI  +550'
          : 'YOL KAPANIYOR'
    notice = 1.65
    return
  }
  if ((type === 'lap' || type === 'finish') && race.timer.recorded) {
    memory.save('lap' + track.recordId, JSON.stringify(race.timer.best))
  }
  if (type === 'finish') {
    finish()
    return
  }
  const label = {
    stopping: 'FREN YAPILIYOR',
    slow: 'İNMEK İÇİN YAVAŞLA',
    far: 'BİR ARABAYA YAKLAŞ',
    blocked: 'KAPI ÖNÜ KAPALI',
    alert: 'POLİS UYARILDI',
    clearUnit: 'EKİP DEVRE DIŞI',
    copDown: 'POLİS ARACI PARÇALANDI  +250',
    wreck: 'ARAÇ PATLIYOR!',
    respawn: 'YENİ ARABA',
    dead: 'ARABA ÖLDÜ  •  İN, YENİSİNİ BUL',
    jack: touch ? 'ÇEK!  DÜĞMEYE BAS BAS' : 'ÇEK!  E’YE BAS BAS',
    pulled: 'İNDİRDİN!',
    escapedYou: 'ELİNDEN KAÇTI',
    tree: 'AĞACA GİRDİN!',
    lamp: 'DİREĞE GİRDİN!',
    inject: 'İĞNE YAPILIYOR',
    healed: 'CAN DOLDU',
    healthy: 'CANIN ZATEN DOLU',
    noKit: 'İĞNE KALMADI',
    enter: 'DİREKSİYONDASIN',
    pickup: 'NİTRO +32',
    land: 'UÇUŞ  ' + value?.toFixed(1).replace('.', ',') + ' sn   +13',
    lap: 'SON TUR',
    pass: 'YAKIN GEÇİŞ  +16',
    perfect: 'KUSURSUZ NİTRO',
    exit: '',
    drift: 'DRİFT  ' + Math.round(value) + ' m',
  }[type]
  if (type === 'exit' || type === 'boost') notice = 0
  if (label) {
    $('toast').textContent = label
    notice = 1.14
  }
}
function fullScreen() {
  const p = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen?.()
  p?.catch(() => {})
}
function changeCamera() {
  mode = 1 - mode
}
function vehicle() {
  if (!race?.chase || state !== 'run') return
  const before = race.foot
  if (!before && Math.abs(race.player.v) > 6) {
    race.stopping = !race.stopping
    if (race.stopping) event('stopping')
    else notice = 0
    return
  }
  race.stopping = false
  race.street.toggle()
  if (before !== race.foot) {
    clearInput()
    notice = 0
    if (race.foot) capture()
    else release()
  }
}
// Steer with the arrows or by turning the phone.
function showTilt(text) {
  for (const b of document.querySelectorAll('.tiltBtn')) {
    b.setAttribute('aria-pressed', String(tilt.on))
    b.textContent = text || (tilt.on ? 'YÖN: TELEFONU ÇEVİR' : 'YÖN: OKLAR')
  }
  $('tiltLabel').hidden = !tilt.on
}
// Phones in a browser tab lose space to the toolbar. Said once per visit.
function barHint() {
  if (
    !touch ||
    window.top !== window ||
    navigator.standalone ||
    matchMedia('(display-mode: standalone)').matches
  )
    return
  $('barHint').innerHTML = document.fullscreenEnabled
    ? 'Daha büyük ekran için sağ üstteki <b>tam ekran</b> düğmesine dokun'
    : 'Daha büyük ekran için adres çubuğundaki menüden <b>Araç Çubuğunu Gizle</b>’ye dokun'
  $('barHint').hidden = false
  // The first pictures take a while on a phone. Count from when it can be read.
  let frames = 0
  const wait = () =>
    ++frames < 4 ? requestAnimationFrame(wait) : setTimeout(() => ($('barHint').hidden = true), 3000)
  requestAnimationFrame(wait)
}
// Arrange the phone buttons, from the menu or from the pause screen.
function arrange() {
  const from = $('menu').hidden ? 'dialog' : 'menu'
  $(from).hidden = document.querySelector('.tools').hidden = true
  buttons.back = () => ($(from).hidden = document.querySelector('.tools').hidden = false)
  buttons.edit(!!race?.foot && from === 'dialog')
}
function controls() {
  buttons = new Pad({
    load: () => {
      try {
        return localStorage.getItem('ar1.pad')
      } catch {}
    },
    save: (text) => memory.save('pad', text),
    closed() {
      $('hud').hidden = true
      buttons.back()
    },
  })
  tilt.refused = () => showTilt()
  $('padBtn').hidden = !touch
  $('tiltGain').value = tilt.gain
  $('tiltGain').oninput = (e) => {
    tilt.gain = Number(e.target.value)
    memory.save('tiltGain', tilt.gain)
  }
  // The keyboard of a phone can leave the page scrolled a little.
  addEventListener('focusout', () => scrollTo(0, 0))
  showTilt()
  for (const b of document.querySelectorAll('.tiltBtn'))
    b.onclick = async (e) => {
      e.stopPropagation()
      b.blur()
      if (!tilt.on) showTilt('İZİN BEKLENİYOR…')
      const works = await tilt.toggle()
      memory.save('tilt', Number(tilt.on))
      showTilt(works ? '' : 'HAREKET SENSÖRÜNE İZİN YOK')
      if (!works) setTimeout(showTilt, 2500)
    }
  soundIcon()
  if (!document.fullscreenEnabled) $('fullBtn').hidden = true
  // iPhone shows a magnifier and text selection on a long press. Cancelling the
  // touch stops it. Things that rely on click or typing are left alone.
  document.addEventListener(
    'touchstart',
    (e) => {
      const t = e.target
      if (!t.closest?.('#hud, #menu, #screen')) return
      if (t.closest('input, a, label, #map, button:not([data-k]):not(#rear)')) return
      if (e.cancelable) e.preventDefault()
    },
    { passive: false },
  )
  for (const type of ['selectstart', 'contextmenu'])
    document.addEventListener(type, (e) => e.target.closest?.('input, #roomCode') || e.preventDefault())
  document.addEventListener('fullscreenchange', () =>
    $('fullBtn')
      .querySelector('use')
      .setAttribute('href', document.fullscreenElement ? '#shrink' : '#expand'),
  )
  for (const [i, [name, color]] of colors.entries()) {
    const b = document.createElement('button')
    b.className = 'swatch'
    b.title = name
    b.setAttribute('aria-label', name)
    b.style.setProperty('--paint', '#' + color.toString(16).padStart(6, '0'))
    b.onclick = () => {
      b.blur()
      changeColor(i)
    }
    $('swatches').append(b)
  }
  changeColor(paint)
  const hints = [
    ['W A S D', 'Sürüş'],
    ['BOŞLUK', 'Drift'],
    ['SHIFT', 'Nitro'],
    ['C', 'Kamera'],
    ['ESC', 'Duraklat'],
  ]
  $('keyHints').innerHTML = hints
    .map(
      ([k, v]) =>
        '<span>' +
        k
          .split(' ')
          .map((a) => '<kbd>' + a + '</kbd>')
          .join('') +
        '<label>' +
        v +
        '</label></span>',
    )
    .join('')
  const actions = {
    vehicle,
    prev: () => newCourse(track.id - 1),
    next: () => newCourse(track.id + 1),
    soundBtn: toggleSound,
    fullBtn: fullScreen,
    padBtn: arrange,
    setPad: arrange,
    start: () => start(),
    chase: () => start(true),
    roam,
    closeMap: openMap,
    pauseBtn: pause,
    resume: pause,
    restart: () => start(race.chase),
    home: () => {
      if (race?.crew) lobby.leave()
      menu()
    },
    friends: () => lobby.show(),
    gather: () => lobby.room?.gather(),
    unstick: comeBack,
    cameraBtn: changeCamera,
  }
  for (const [id, fn] of Object.entries(actions))
    $(id).onclick = (e) => {
      e.currentTarget.blur()
      fn()
    }
  $('map').onclick = openMap
  $('rear').onpointerdown = (e) => {
    e.preventDefault()
    $('rear').setPointerCapture(e.pointerId)
    keys.add('KeyR')
  }
  $('rear').onlostpointercapture = () => keys.delete('KeyR')
  addEventListener('keydown', (e) => {
    if (view.lost) return
    const k = e.code
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches?.('input:not([type=range])')) return
    if (lobby?.open) {
      if (k === 'Escape') lobby.leave()
      return
    }
    if (
      (k === 'Enter' || k === 'Space') &&
      document.activeElement?.tagName === 'BUTTON' &&
      state !== 'run' &&
      state !== 'ready'
    )
      return
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(k)) e.preventDefault()
    if (e.repeat) return
    if (
      race?.chase &&
      ((k === 'Tab' && ['run', 'atlas'].includes(state)) || (k === 'Escape' && state === 'atlas'))
    ) {
      e.preventDefault()
      openMap()
      return
    }
    if (k === 'KeyE') vehicle()
    if (state === 'run' && race?.chase) {
      if (k === 'KeyH') race.street.inject()
      // A quick tap can be shorter than a frame.
      if (k === 'KeyR' && race.foot) race.street.startReload()
      if (k === 'KeyC' && race.foot) {
        race.street.cover()
        return
      }
    }
    if (k === 'KeyR') comeBack()
    if (k === 'Space' && race?.foot && state === 'run') queuedShot = true
    if (k === 'KeyF') fullScreen()
    if (k === 'KeyM') toggleSound()
    if (state === 'menu') {
      if (k === 'ArrowLeft') actions.prev()
      if (k === 'ArrowRight') actions.next()
      if (k === 'Enter' || k === 'Space') start()
      return
    }
    if (k === 'Escape' || k === 'KeyP') pause()
    if (state === 'finish' && k === 'Enter' && !race.crew) start(race.chase)
    if (state === 'paused' && k === 'Enter') pause()
    if (k === 'KeyC') changeCamera()
    if (state === 'run' || state === 'ready') keys.add(k)
  })
  addEventListener('keyup', (e) => keys.delete(e.code))
  addEventListener('blur', () => {
    clearInput()
    if (!race?.crew && (state === 'run' || state === 'ready')) pause()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !race?.crew && (state === 'run' || state === 'ready')) pause()
  })
  for (const b of document.querySelectorAll('[data-k]')) {
    b.onpointerdown = (e) => {
      e.preventDefault()
      touch = true
      b.setPointerCapture(e.pointerId)
      b.classList.add('down')
      pointers.set(e.pointerId, b.dataset.k)
      if (race?.foot && b.dataset.k === 'Space') queuedShot = true
      if (race?.foot && b.dataset.k === 'KeyC') race.street.cover()
      if (race?.chase && b.dataset.k === 'KeyH') race.street.inject()
    }
    b.onlostpointercapture = (e) => {
      b.classList.remove('down')
      pointers.delete(e.pointerId)
    }
  }
  const hud = $('hud')
  const walking = () => state === 'run' && race?.foot
  // At the wheel the pointer stays free and marks where to shoot.
  const driving = () => state === 'run' && race?.chase && !race.foot && !race.wrecked
  hud.oncontextmenu = (e) => {
    if (walking()) e.preventDefault()
  }
  hud.onpointerdown = (e) => {
    if (!walking() || e.target.closest('button,#map,#stick')) return
    if (e.pointerType === 'mouse') {
      mouse = true
      capture()
      return
    }
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY }
    hud.setPointerCapture(e.pointerId)
  }
  hud.onpointermove = (e) => {
    if (e.pointerType === 'mouse' || !walking() || swipe?.id !== e.pointerId) return
    const [dx, dy] = page.step(e.clientX - swipe.x, e.clientY - swipe.y)
    race.street.turn(dx * 0.0072, -dy * 0.005)
    swipe.x = e.clientX
    swipe.y = e.clientY
  }
  hud.onlostpointercapture = (e) => {
    if (swipe?.id === e.pointerId) swipe = null
  }
  // Mouse buttons and motion are read globally because a locked pointer
  // reports to the locked element.
  addEventListener('mousedown', (e) => {
    if ((!walking() && !driving()) || touch || e.target.closest?.('button,#map')) return
    if (e.button === 0) {
      keys.add('Fire')
      queuedShot = true
    }
    if (e.button === 2) keys.add('Aim')
  })
  addEventListener('mouseup', (e) => {
    if (e.button === 0) keys.delete('Fire')
    if (e.button === 2) keys.delete('Aim')
  })
  addEventListener('mousemove', (e) => {
    if (driving() && !touch) pointer = { x: e.clientX, y: e.clientY }
    if (!walking() || touch) return
    // Some browsers report one huge step when the pointer is captured.
    if (Math.abs(e.movementX) > 320 || Math.abs(e.movementY) > 320) return
    mouse = true
    const rate = 0.0023 * sense * (1 - 0.42 * race.foot.zoom)
    race.street.turn(e.movementX * rate, -e.movementY * rate)
  })
  document.addEventListener('pointerlockchange', () => {
    screen.classList.toggle('locked', captured())
    // Escape hands the pointer back, which is also how players ask for the menu.
    if (!captured() && walking()) pause()
  })
  $('lookPick').value = view.quality.choice
  $('lookPick').onchange = (e) => {
    view.quality.choose(e.target.value)
    e.target.blur()
  }
  $('senseRange').value = sense
  const showSense = () => ($('senseValue').textContent = sense.toFixed(2).replace('.', ','))
  showSense()
  $('senseRange').oninput = (e) => {
    sense = Number(e.target.value)
    memory.save('sense', sense)
    showSense()
  }
  const joy = $('stick')
  const moveStick = (e) => {
    if (!joy.hasPointerCapture(e.pointerId)) return
    const b = joy.getBoundingClientRect()
    const [x, z] = page.step(e.clientX - b.left - b.width * 0.5, e.clientY - b.top - b.height * 0.5)
    const size = Math.max(b.width * 0.31, Math.hypot(x, z))
    stick.x = x / size
    stick.z = -z / size
    joy.firstElementChild.style.transform =
      'translate(' + stick.x * b.width * 0.3 + 'px,' + -stick.z * b.height * 0.3 + 'px)'
  }
  joy.onpointerdown = (e) => {
    joy.setPointerCapture(e.pointerId)
    moveStick(e)
  }
  joy.onpointermove = moveStick
  joy.onlostpointercapture = () => {
    stick.x = stick.z = 0
    joy.firstElementChild.style.transform = ''
  }
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') touch = true
  })
}
// From the camera through the mouse pointer into the city.
function sightLine() {
  const cam = view.camera,
    p = race.player
  const to = cam.position
    .clone()
    .set((pointer.x / innerWidth) * 2 - 1, 1 - (pointer.y / innerHeight) * 2, 0.5)
    .unproject(cam)
    .sub(cam.position)
  const { x, y, z } = cam.position
  return {
    x,
    y,
    z,
    a: Math.atan2(to.x, -to.z),
    pitch: Math.atan2(to.y, Math.hypot(to.x, to.z)),
    d: Math.hypot(x - p.x, z - p.z),
  }
}
function getInput() {
  const pressed = new Set([...keys, ...pointers.values()])
  const down = (...ks) => ks.some((k) => pressed.has(k))
  let pad
  try {
    pad = navigator.getGamepads?.()?.[0]
  } catch {}
  const button = (i) => pad?.buttons[i]?.value || 0
  const axis = pad?.axes[0] || 0
  const analog = Math.sign(axis) * clamp((Math.abs(axis) - 0.13) / 0.87, 0, 1)
  if (button(3) > 0.5 && !padEnter) vehicle()
  padEnter = button(3) > 0.5
  if (race?.foot) {
    const fire = queuedShot || down('Fire', 'Space') || button(7) > 0.35
    queuedShot = false
    const look = +down('ArrowRight') - down('ArrowLeft')
    if (look) mouse = false
    return {
      walk: +down('KeyW') - down('KeyS') || stick.z || (Math.abs(pad?.axes[1]) > 0.16 ? -pad.axes[1] : 0),
      strafe: +down('KeyD') - down('KeyA') || stick.x || analog,
      look: look || (Math.abs(pad?.axes[2]) > 0.15 ? pad.axes[2] : 0),
      tilt: +down('ArrowUp') - down('ArrowDown') || (Math.abs(pad?.axes[3]) > 0.15 ? -pad.axes[3] : 0),
      aim: down('Aim'),
      assist: !mouse,
      sprint: down('ShiftLeft', 'ShiftRight') || button(0) > 0.4 || Math.hypot(stick.x, stick.z) > 0.87,
      reload: down('KeyR') || button(2) > 0.4,
      lock: down('KeyQ') || button(6) > 0.4 || (touch && fire),
      fire,
    }
  }
  const click = queuedShot || down('Fire')
  queuedShot = false
  return {
    fire: !!race?.chase && (click || down('KeyX') || button(1) > 0.4),
    ray: race?.chase && click && pointer ? sightLine() : null,
    turn: +down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') || analog || (tilt.live ? tilt.turn : 0),
    gas: (touch && !buttons.layout.gas) || down('KeyW', 'ArrowUp') || button(7),
    brake: down('KeyS', 'ArrowDown') || button(6),
    drift: down('Space') || button(2) > 0.4,
    boost: down('ShiftLeft', 'ShiftRight') || button(0) > 0.4,
  }
}
// One bar with its label, value, a trailing strip and the points just lost.
const meters = {}
function meter(id, label, value, lost, gain = false, full = 100) {
  const m = (meters[id] ??= (() => {
    const o = $(id)
    o.innerHTML = '<small>' + label + '</small><i><u></u><b></b></i><strong></strong><em></em>'
    return {
      o,
      fill: o.querySelector('b'),
      trail: o.querySelector('u'),
      text: o.querySelector('strong'),
      pop: o.querySelector('em'),
    }
  })())
  const n = Math.ceil(value)
  if (m.value !== n) {
    m.value = n
    m.text.textContent = n
    m.fill.style.transform = m.trail.style.transform = 'scaleX(' + n / full + ')'
  }
  const points = Math.round(lost)
  m.o.classList.toggle('hit', points > 0)
  if (points > 0 && m.points !== points) m.pop.textContent = '−' + points
  m.points = points
  m.o.classList.toggle('low', value < full * 0.32)
  m.o.classList.toggle('gain', gain)
}
const css = (paint) => '#' + colors[paint][1].toString(16).padStart(6, '0')
const map = $('map').getContext('2d'),
  fx = $('streak').getContext('2d')
const rng = random(12)
const rays = Array.from({ length: 82 }, () => [rng() * Math.PI * 2, rng(), rng() * 0.13 + 0.04])
function hud(dt, t) {
  const p = race.player
  const drive = race.handling
  $('hud').classList.toggle('walking', !!race.foot)
  $('hud').classList.toggle('tilting', tilt.live)
  $('vehicle').hidden = !race.chase || countdown > 0 || race.wrecked
  $('combat').hidden = !race.foot
  if (race.chase) {
    updateChaseHud(race)
    const s = race.street
    const pick = s.theft.choice,
      jack = s.theft.jack
    const action =
      (touch ? '' : 'E  ·  ') +
      (race.stopping
        ? 'İPTAL'
        : !race.foot
          ? 'ARAÇTAN İN'
          : s.theft.jack
            ? s.theft.jack.phase === 'pull'
              ? 'ÇEK!'
              : 'BİNİYOR'
            : pick === race.player
              ? 'ARACA BİN'
              : pick
                ? s.theft.kind(pick) === 'cruiser'
                  ? 'POLİS ARABASINI AL'
                  : 'ARABAYI AL'
                : race.player.gone || race.player.dead
                  ? 'YENİ ARABA BUL'
                  : 'ARAÇ  ' + Math.ceil(s.range) + ' m')
    if ($('vehicle').textContent !== action) $('vehicle').textContent = action
    const aiming = !race.foot && !touch && !!pointer && !race.wrecked && countdown <= 0
    $('sight').hidden = !aiming
    $('hud').classList.toggle('aiming', aiming)
    if (aiming) $('sight').style.transform = 'translate(' + pointer.x + 'px,' + pointer.y + 'px)'
    $('sight').className = s.marker ? 'hit' : ''
    if (!race.foot) {
      const gun = s.reload ? 'DOLDURULUYOR' : 'TABANCA  ' + s.rounds + ' / 12'
      if ($('carGun').textContent !== gun) $('carGun').textContent = gun
    }
    meter(race.foot ? 'footLife' : 'carLife', 'CAN', s.hp, s.hurt > 0 ? s.lost : 0, s.heal > 0)
    if (race.foot) {
      $('ammo').textContent = s.rounds
      $('magLabel').textContent = jack
        ? 'ÇEKİYORSUN'
        : s.heal
          ? 'İĞNE'
          : s.reload
            ? 'DOLDURULUYOR'
            : 'TABANCA'
      $('kitCount').textContent =
        (touch ? '' : 'H  ·  ') + 'İĞNE  ' + '✚'.repeat(s.kits) + (s.kits ? '' : 'YOK')
      const busy = jack
        ? Math.max(0.01, jack.grip)
        : s.heal
          ? 1 - s.heal / HEAL
          : s.reload
            ? 1 - s.reload / RELOAD
            : 0
      $('aim').className = busy
        ? 'busy' + (s.heal ? ' dose' : '')
        : s.marker
          ? 'hit'
          : s.target
            ? 'locked'
            : ''
      $('aim').style.setProperty('--load', busy)
      $('aim').style.setProperty('--gap', 6 + Math.min(6, race.foot.v * 0.7) - race.foot.zoom * 3 + 'px')
      const tag = $('coverTag')
      tag.hidden = !race.foot.crouching
      if (!tag.hidden) {
        const safe = s.covered
        const label = safe
          ? 'SİPERDESİN'
          : race.foot.goal
            ? 'SİPERE GEÇİYORSUN'
            : race.foot.crouch < 0.55
              ? 'AÇIKTASIN'
              : 'EĞİLDİN'
        tag.classList.toggle('exposed', !safe)
        if (tag.textContent !== label) tag.textContent = label
      }
    }
  }
  meter(
    race.foot ? 'footHull' : 'carHull',
    'ARAÇ',
    race.player.gone || race.player.dead ? 0 : drive.armor,
    drive.hurt > 0 ? drive.lost : 0,
    false,
    drive.full,
  )
  const vital = race.chase ? race.street.hp : 100
  $('damage').style.opacity = Math.min(
    1,
    Math.max(race.chase ? race.street.hurt * 1.9 : 0, race.foot ? 0 : drive.hurt * 0.55, (38 - vital) / 52),
  )
  const delta = race.timer?.delta ?? null
  $('delta').hidden = delta === null
  if (delta !== null) {
    $('delta').textContent =
      'EN İYİ TURA GÖRE  ' + (delta > 0 ? '+' : '−') + Math.abs(delta).toFixed(2).replace('.', ',') + ' sn'
    $('delta').classList.toggle('behind', delta > 0)
  }
  $('gear').textContent = p.v < 0 ? 'R' : drive.gear
  $('rpm').style.transform = 'scaleX(' + Math.min(1, drive.rpm / 8100) + ')'
  $('rev').classList.toggle('high', drive.rpm > 7180)
  $('hud').classList.toggle('turbo', drive.turbo > 0)
  if (!race.chase) {
    $('lap').textContent = race.lap
    $('rank').textContent = race.rank
    $('rivals').textContent = '/' + (race.bots.length + 1)
    $('timer').textContent = stamp(race.time)
  }
  const recovering = drive.recovery > 0
  $('recovery').hidden = !recovering
  if (recovering) {
    const label = 'TOPARLANMA  ' + (Math.ceil(drive.recovery * 10) / 10).toFixed(1).replace('.', ',') + ' sn'
    if ($('recovery').textContent !== label) $('recovery').textContent = label
  }
  $('speed').textContent = Math.round(Math.hypot(p.v, p.adrift ? p.kick : 0) * 3.6)
  $('fuel').style.transform = 'scaleX(' + race.nitro / 100 + ')'
  $('count').textContent =
    countdown > 0 ? Math.ceil(countdown) : !race.foot && race.time < 0.79 && !race.free ? 'GAZLA!' : ''
  $('chaseHint').hidden = !race.chase || !!race.foot || race.time > 3.4 || race.free
  notice -= dt
  if (notice <= 0)
    $('toast').textContent =
      race.wrong > 0.7
        ? touch
          ? 'TERS YÖN'
          : 'TERS YÖN  •  R'
        : race.drift
          ? 'DRİFT  ' + Math.floor(race.drift) + ' m'
          : race.airtime
            ? 'UÇUŞ  ' + race.airtime.toFixed(1).replace('.', ',') + ' sn'
            : race.slip
              ? 'HAVA KORİDORU'
              : ''
  // Without a keyboard there is no R to press.
  $('unstick').hidden =
    !touch || race.chase || race.wrecked || p.done || (race.wrong < 0.7 && race.stuck < 1.2)
  const charged = drive.window > 0 || drive.clean >= 32
  $('skill').hidden = !charged
  if (charged) {
    $('skillText').textContent =
      drive.window > 0 ? (touch ? 'ŞİMDİ NİTRO' : 'SHIFT  •  ŞİMDİ NİTRO') : 'DRİFTİ BIRAK'
    $('skillTime').style.transform = 'scaleX(' + (drive.window ? drive.window / 1.1 : 1) + ')'
  }
  $('toast').hidden = charged
  if (race.drift && !charged && !race.hit)
    $('toast').textContent = 'DRİFT  ' + Math.floor(drive.clean) + ' / 32 m'
  if (!race.drift && drive.turbo > 0) $('toast').textContent = 'KUSURSUZ NİTRO'
  if (race.chase) radar(map, race, false)
  else {
    map.clearRect(0, 0, 380, 380)
    map.lineJoin = 'round'
    map.lineWidth = 20
    map.strokeStyle = '#141425ab'
    map.stroke(mapPath)
    map.lineWidth = 9
    map.strokeStyle = '#fff'
    map.stroke(mapPath)
    const dot = (d, c, r) => {
      map.beginPath()
      map.arc(...mapPos(d), r, 0, Math.PI * 2)
      map.fillStyle = c
      map.fill()
      map.strokeStyle = '#130c2d'
      map.lineWidth = 3
      map.stroke()
    }
    for (const b of race.bots) dot(b.d, b.human ? css(b.paint) : '#ff405c', b.human ? 12 : 9)
    dot(p.d, '#ffed22', 15)
  }
  const { w, h } = page
  if (fx.canvas.width !== w || fx.canvas.height !== h) {
    fx.canvas.width = w
    fx.canvas.height = h
  }
  fx.clearRect(0, 0, w, h)
  if (race.crew) {
    fx.font = '800 15px Barlow, Arial, sans-serif'
    fx.textAlign = 'center'
    for (const b of race.bots) {
      const at = b.human && view.label(b)
      if (!at) continue
      const wide = fx.measureText(b.name).width + 18
      fx.fillStyle = '#0d0f22b0'
      fx.fillRect(at.x - wide / 2, at.y - 26, wide, 21)
      fx.fillStyle = css(b.paint)
      fx.fillRect(at.x - wide / 2, at.y - 7, wide, 3)
      fx.fillStyle = '#fff'
      fx.fillText(b.name, at.x, at.y - 10)
    }
  }
  if (race.hit > 0.47) {
    const point = race.impactPoint
    const red =
      point && Math.abs(point.forward) > 1.75
        ? fx.createLinearGradient(
            w * 0.5,
            h * 0.5,
            w * (0.5 + point.lateral * 0.16),
            point.forward > 0 ? 0 : h,
          )
        : fx.createLinearGradient(w * 0.5, 0, w * (0.5 + race.impactSide * 0.5), 0)
    // Red costs armor. Blows from other cars do not, they flash amber.
    const hue = race.impactCar ? '255,186,84,' : '255,53,6,'
    red.addColorStop(0, 'rgba(' + hue + '0)')
    red.addColorStop(1, 'rgba(' + hue + race.impactStrength * (race.impactCar ? 0.42 : 0.64) + ')')
    fx.fillStyle = red
    fx.fillRect(0, 0, w, h)
  }
  if (p.boost || p.v > 65) {
    fx.save()
    fx.translate(w / 2, h * 0.44)
    fx.strokeStyle = race.handling.turbo > 0 ? '#ffd78fe6' : p.boost ? '#b9faffb0' : '#ffffff4a'
    for (let i = 0; i < (p.boost ? rays.length : 20); i++) {
      const [a, start, len] = rays[i],
        s = (start + t * 1.7) % 1,
        x = Math.cos(a) * w,
        y = Math.sin(a) * h
      const r = 0.32 + s * 0.39
      fx.globalAlpha = Math.sin(s * Math.PI) * 0.62
      fx.beginPath()
      fx.moveTo(r * x, r * y)
      fx.lineTo((r + len) * x, (r + len) * y)
      fx.stroke()
    }
    fx.restore()
  }
}
let last = 0,
  prevDraw = 0,
  tally = 0
// Friends do not wait: an online race also runs behind the menu, after the
// finish and in a hidden tab.
function online(dt) {
  if (!race?.crew || !lobby.race) return
  if (state === 'paused' || state === 'finish') {
    if (countdown > 0) countdown = Math.max(0, countdown - dt)
    else advance(race, dt, {})
    tally += dt
    if (state === 'finish' && tally > 0.4) {
      tally = 0
      ranking()
    }
    if (!document.hidden) view.race(race, last, dt, mode)
  }
  lobby.tick(dt)
}
function frame(now) {
  const t = now * 0.001,
    dt = clamp(t - last, 0, 0.1)
  last = t
  tilt.hold(state === 'run' || state === 'ready' || state === 'atlas', lobby.open)
  const input = state === 'run' || state === 'ready' ? getInput() : {}
  if (state === 'menu') {
    if (t - prevDraw > 0.038) {
      view.menu(t)
      prevDraw = t
    }
  } else if (state === 'ready' || state === 'run') {
    if (state === 'ready') {
      const prev = Math.ceil(countdown)
      countdown = Math.max(0, countdown - dt)
      if (!countdown) {
        state = 'run'
        audio.beep(891, 0.43)
      } else if (prev !== Math.ceil(countdown)) audio.beep(445)
    } else {
      advance(race, dt, input)
    }
    audio.update(race, true)
    if (race.chase) cityView.draw(view, race, t, dt, mode, keys.has('KeyR'))
    else view.race(race, t, dt, mode)
    hud(dt, t)
  }
  online(dt)
  if (state !== 'run' && state !== 'ready') audio.update(race, false)
  requestAnimationFrame(frame)
}
// Browsers stop drawing hidden tabs. A worker keeps an online race going.
function background() {
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)']))
    new Worker(url).onmessage = () => {
      const now = performance.now() * 0.001
      if (!document.hidden || !race?.crew || !lobby.race || now - last < 0.04) return
      const dt = clamp(now - last, 0, 0.1)
      last = now
      if (state === 'ready') {
        countdown = Math.max(0, countdown - dt)
        if (!countdown) state = 'run'
      } else if (state === 'run') advance(race, dt, {})
      online(dt)
    }
  } catch {}
}
// A lost context can take seconds to come back. Keep the simulation and
// pause screen, and let Three rebuild its renderer before drawing again.
function graphicsRecovery() {
  const canvas = view.renderer.domElement
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    view.loseContext(cityView)
    if (state === 'ready' || state === 'run') pause()
    $('error').textContent = 'Görüntü kesildi. Grafikler yeniden yükleniyor…'
    $('error').hidden = false
  })
  canvas.addEventListener('webglcontextrestored', () => {
    view.quality.recover()
    $('lookPick').value = view.quality.current
    view.lost = false
    view.resize()
    $('error').hidden = true
    if (state === 'paused')
      $('subtitle').textContent = 'Görüntü geri geldi. Grafikler geçici olarak düşürüldü.'
  })
}
try {
  view = new View()
  graphicsRecovery()
  controls()
  newCourse(0)
  lobby = new Lobby({
    colors: colors.map(([, c]) => c),
    tracks: courses,
    paint: () => paint,
    track: () => track.id,
    show: newCourse,
    back: menu,
    stamp,
    begin(id, crew) {
      if (track.id !== id) newCourse(id)
      return start(false, crew)
    },
    notice(text) {
      $('toast').textContent = text
      notice = 1.8
    },
    read: (key) => {
      try {
        return localStorage.getItem('ar1.' + key) || ''
      } catch {
        return ''
      }
    },
    save: memory.save,
  })
  background()
  barHint()
  requestAnimationFrame(frame)
} catch (e) {
  $('error').hidden = false
  $('error').textContent = '3B görüntü başlatılamadı. Donanım hızlandırması açık bir tarayıcıda tekrar dene.'
  console.error(e)
}
