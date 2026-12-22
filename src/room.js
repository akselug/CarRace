import { Peer } from 'peerjs'
import { SEATS, pack, valid } from './online.js'
import { clamp } from './util.js'

// A room lives in the browser of the person who opened it. PeerJS only helps
// the browsers find each other by room code. After that they talk directly.
const PREFIX = 'apexrush-2-'
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const SIZE = 5
const pick = (n) =>
  Array.from(crypto.getRandomValues(new Uint32Array(n)), (v) => LETTERS[v % LETTERS.length]).join('')
export const tidyCode = (s) =>
  String(s)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, SIZE)
export const tidyName = (s) =>
  String(s ?? '')
    .replace(/[^\p{L}\p{N} ._-]/gu, '')
    .trim()
    .slice(0, 12) || 'Pilot'
const paintOf = (v) => (Number.isInteger(v) ? clamp(v, 0, 4) : 0)

const reasons = {
  'peer-unavailable': 'Bu kodla açık bir oda yok.',
  'browser-incompatible': 'Bu tarayıcı oda bağlantısını desteklemiyor.',
  full: 'Oda dolu. En fazla ' + SEATS + ' kişi girebilir.',
  timeout: 'Bağlanılamadı. Kodu kontrol edip tekrar dene. Bazı okul ve iş ağları bağlantıyı engeller.',
  closed: 'Oda kapandı.',
}
export const explain = (why) =>
  reasons[why] || 'Bağlantı sunucusuna ulaşılamadı. İnternetini kontrol edip tekrar dene.'

export class Room {
  // on: { lobby(room), go(crew), state(id, values), left(member), fail(why) }
  constructor(me, on) {
    this.on = on
    this.me = { id: 0, name: tidyName(me.name), paint: paintOf(me.paint) }
    this.members = []
    this.links = new Map()
    this.latest = new Map()
    this.track = 0
    this.fill = true
    this.racing = false
    this.next = 1
    this.code = ''
    this.host = false
    this.closed = false
  }
  open(track) {
    this.host = true
    this.track = track
    this.members = [this.me]
    this.claim(4)
  }
  claim(tries) {
    this.code = pick(SIZE)
    const peer = this.connect(PREFIX + this.code)
    peer.on('open', () => {
      this.ready = true
      this.on.lobby(this)
    })
    peer.on('connection', (link) => this.greet(link))
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id' && tries > 1) {
        peer.destroy()
        this.claim(tries - 1)
      } else if (!this.ready) this.fail(e.type)
    })
    // Losing the broker does not matter to those already here.
    peer.on('disconnected', () => {
      if (this.ready) setTimeout(() => !this.closed && !peer.destroyed && peer.reconnect(), 2500)
    })
  }
  join(code) {
    this.code = tidyCode(code)
    const peer = this.connect(PREFIX + pick(16))
    this.timer = setTimeout(() => this.fail('timeout'), 15000)
    peer.on('error', (e) => !this.ready && this.fail(e.type))
    peer.on('open', () => {
      const link = peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' })
      this.up = link
      link.on('open', () => link.send({ t: 'hi', name: this.me.name, paint: this.me.paint }))
      link.on('data', (m) => this.hear(m))
      link.on('close', () => this.fail('closed'))
    })
  }
  connect(id) {
    this.peer = new Peer(id, { debug: 0 })
    this.seen = Date.now()
    this.beat ??= setInterval(() => this.pulse(), 2000)
    return this.peer
  }
  // Notice people who vanished without saying goodbye.
  pulse() {
    const now = Date.now()
    if (this.host) {
      this.tell({ t: 'p' })
      for (const [id, l] of this.links) if (now - l.seen > 12000) this.drop(id)
    } else if (this.ready) {
      this.send(this.up, { t: 'p' })
      if (now - this.seen > 12000) this.fail('closed')
    }
  }
  send(link, m) {
    // A slow line drops old positions instead of queueing them.
    if (!link?.open || (m.t === 'w' && link.dataChannel?.bufferedAmount > 60000)) return
    try {
      link.send(m)
    } catch {}
  }
  tell(m) {
    for (const l of this.links.values()) this.send(l.link, m)
  }

  // Host side.
  greet(link) {
    let id = 0
    link.on('data', (m) => {
      if (!m || typeof m !== 'object') return
      if (!id) {
        if (m.t !== 'hi') return
        if (this.members.length >= SEATS) {
          this.send(link, { t: 'no', why: 'full' })
          setTimeout(() => link.close(), 500)
          return
        }
        id = this.next++
        this.links.set(id, { link, seen: Date.now() })
        this.members.push({ id, name: tidyName(m.name), paint: paintOf(m.paint) })
        this.share()
        return
      }
      const l = this.links.get(id)
      if (!l) return
      l.seen = Date.now()
      if (m.t === 'bye') this.drop(id)
      if (m.t === 's' && this.racing && valid(m.c)) {
        this.latest.set(id, m.c)
        this.on.state(id, m.c)
      }
    })
    link.on('close', () => this.drop(id))
  }
  drop(id) {
    const l = this.links.get(id)
    if (!l) return
    this.links.delete(id)
    this.latest.delete(id)
    l.link.close()
    const gone = this.members.find((m) => m.id === id)
    this.members = this.members.filter((m) => m.id !== id)
    this.tell({ t: 'left', id })
    this.on.left(gone)
    this.share()
  }
  share() {
    for (const [id, { link }] of this.links)
      this.send(link, {
        t: 'lobby',
        you: id,
        members: this.members,
        track: this.track,
        fill: this.fill,
        racing: this.racing,
      })
    this.on.lobby(this)
  }
  set(change) {
    Object.assign(this, change)
    this.share()
  }
  // Seats in order of arrival, friends in front, computer drivers behind.
  start() {
    this.racing = true
    this.latest.clear()
    const crew = this.members.map((m) => ({ ...m, bot: false }))
    if (this.fill)
      for (let i = crew.length; i < SEATS; i++) crew.push({ id: -i, name: 'Bot', paint: -1, bot: true })
    this.tell({ t: 'go', track: this.track, crew })
    this.on.go(crew)
  }
  // Everyone returns to the lobby together.
  gather() {
    this.racing = false
    this.share()
  }

  // Guest side.
  hear(m) {
    if (!m || typeof m !== 'object' || this.closed) return
    this.seen = Date.now()
    if (m.t === 'no') this.fail('full')
    if (m.t === 'lobby' && Array.isArray(m.members) && Number.isInteger(m.you)) {
      clearTimeout(this.timer)
      this.ready = true
      this.me.id = m.you
      this.members = m.members.slice(0, SEATS).map(member)
      this.track = Number.isInteger(m.track) ? m.track : 0
      this.fill = !!m.fill
      this.racing = !!m.racing
      this.on.lobby(this)
    }
    if (m.t === 'go' && Array.isArray(m.crew)) {
      this.racing = true
      this.track = Number.isInteger(m.track) ? m.track : 0
      const crew = m.crew
        .slice(0, SEATS)
        .map((c) => ({ ...member(c), paint: c.bot ? -1 : paintOf(c.paint), bot: !!c.bot }))
      if (crew.some((c) => c.id === this.me.id)) this.on.go(crew)
    }
    if (m.t === 'w' && this.racing && Array.isArray(m.c))
      for (const e of m.c.slice(0, SEATS))
        if (Array.isArray(e) && e[0] !== this.me.id && valid(e[1])) this.on.state(e[0], e[1])
    if (m.t === 'left') this.on.left(this.members.find((p) => p.id === m.id))
  }

  // Called about twenty times a second while racing.
  sync(race) {
    const own = pack({ ...race.player, wreck: race.wrecked, wear: 1 - race.handling.shape }, race.result)
    if (!this.host) {
      this.send(this.up, { t: 's', c: own })
      return
    }
    const cars = [[0, own], ...this.latest]
    for (const b of race.bots) if (!b.remote) cars.push([b.id, pack(b, b.result)])
    this.tell({ t: 'w', c: cars })
  }
  fail(why) {
    if (this.closed) return
    this.leave()
    this.on.fail(why)
  }
  leave() {
    if (this.closed) return
    this.closed = true
    clearTimeout(this.timer)
    clearInterval(this.beat)
    this.send(this.up, { t: 'bye' })
    const { peer } = this
    // Give the goodbye a moment to leave.
    setTimeout(() => peer?.destroy(), this.host ? 0 : 150)
  }
}
const member = (m) => ({
  id: Number.isInteger(m?.id) ? m.id : 0,
  name: tidyName(m?.name),
  paint: paintOf(m?.paint),
})
