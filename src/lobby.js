import { Room, SIZE, explain, tidyCode, tidyName } from './room.js'
import { RATE, SEATS, receive, standings } from './online.js'

const $ = (id) => document.getElementById(id)
// The room screen and everything the game needs to know about friends.
export class Lobby {
  // game: { colors, paint(), tracks, show(id), begin(crew), back(), notice(text), stamp(t), read, save }
  constructor(game) {
    this.game = game
    this.room = null
    this.since = 0
    const click = (id, fn) =>
      ($(id).onclick = (e) => {
        e.currentTarget.blur()
        fn()
      })
    $('nick').value = tidyName(game.read('name'))
    $('nick').onchange = () => {
      $('nick').value = tidyName($('nick').value)
      game.save('name', $('nick').value)
    }
    $('codeIn').maxLength = SIZE
    $('codeIn').oninput = () => ($('codeIn').value = tidyCode($('codeIn').value))
    // The braces matter: a handler that returns false cancels the key.
    $('codeIn').onkeydown = (e) => {
      if (e.key === 'Enter') this.join()
    }
    click('openRoom', () => this.connect((r) => r.open(game.track())))
    click('joinRoom', () => this.join())
    click('roomBack', () => this.leave())
    click('roomGo', () => this.room?.start())
    click('roomPrev', () => this.turn(-1))
    click('roomNext', () => this.turn(1))
    click('roomFill', () => this.room?.set({ fill: !this.room.fill }))
    click('copyLink', () => this.copy())
    const linked = location.hash.match(/^#oda=([A-Za-z0-9]{1,8})$/)
    if (linked) {
      $('codeIn').value = tidyCode(linked[1])
      this.show()
    }
    addEventListener('pagehide', () => this.room?.leave())
  }
  get open() {
    return !$('room').hidden
  }
  show() {
    this.game.back()
    $('menu').hidden = true
    $('room').hidden = false
    this.draw()
  }
  hide() {
    $('room').hidden = true
  }
  say(text, bad = false) {
    $('roomNote').textContent = text
    $('roomNote').classList.toggle('bad', bad)
  }
  join() {
    const code = tidyCode($('codeIn').value)
    if (code.length < SIZE) this.say('Oda kodu ' + SIZE + ' harf veya rakamdır.', true)
    else this.connect((r) => r.join(code))
  }
  connect(begin) {
    if (this.room) return
    $('nick').onchange()
    const { game } = this
    const room = new Room(
      { name: $('nick').value, paint: game.paint() },
      {
        lobby: () => {
          if (this.race && !room.racing) {
            this.race = null
            this.show()
          }
          if (!this.race && this.open) {
            if (game.track() !== room.track) {
              game.show(room.track)
              $('menu').hidden = true
              $('room').hidden = false
            }
            this.draw()
          }
        },
        go: (crew) => {
          this.hide()
          this.race = game.begin(room.track, { cars: crew, me: room.me.id, host: room.host })
        },
        state: (id, s) => {
          const c = this.race?.bots.find((b) => b.id === id && b.remote)
          if (c) receive(c, s)
        },
        left: (m) => {
          if (!m) return
          if (this.race) {
            this.race.bots = this.race.bots.filter((b) => b.id !== m.id)
            game.notice(m.name + ' AYRILDI')
          }
        },
        fail: (why) => {
          this.room = this.race = null
          this.show()
          this.say(explain(why), true)
        },
      },
    )
    this.room = room
    this.draw()
    this.say('Bağlanıyor…')
    begin(room)
  }
  // Back to the first screen, or out of the room screen altogether.
  leave() {
    const inside = this.room
    this.room?.leave()
    this.room = this.race = null
    if (inside && this.open) this.draw()
    else {
      this.hide()
      this.game.back()
    }
  }
  turn(by) {
    const { room, game } = this
    if (!room?.host) return
    const track = (room.track + by + game.tracks.length) % game.tracks.length
    room.set({ track })
  }
  get link() {
    return location.protocol.startsWith('http') ? location.href.split('#')[0] + '#oda=' + this.room.code : ''
  }
  async copy() {
    try {
      await navigator.clipboard.writeText(this.link || this.room.code)
      this.say(this.link ? 'Bağlantı kopyalandı. Arkadaşlarına gönder.' : 'Kod kopyalandı.')
    } catch {
      this.say('Kopyalanamadı. Kodu arkadaşlarına söyle: ' + this.room.code)
    }
  }
  draw() {
    const { room, game } = this
    const ready = !!room?.ready
    $('roomEntry').hidden = !!room
    $('roomInside').hidden = !ready
    $('roomBack').textContent = room ? 'ODADAN ÇIK' : 'GERİ'
    $('roomTitle').textContent = ready ? 'ODA' : 'ARKADAŞLARLA OYNA'
    if (!room) this.say('')
    if (!ready) return
    $('roomCode').textContent = room.code
    $('copyLink').textContent = this.link ? 'BAĞLANTIYI KOPYALA' : 'KODU KOPYALA'
    $('roomTrack').textContent = game.tracks[room.track]?.name || ''
    $('roomPrev').hidden = $('roomNext').hidden = $('roomGo').hidden = !room.host
    $('roomFill').disabled = !room.host
    $('roomFill').setAttribute('aria-pressed', String(room.fill))
    // Names come from other people. They are only ever written as text.
    $('roomList').replaceChildren(
      ...Array.from({ length: SEATS }, (_, i) => {
        const m = room.members[i],
          row = document.createElement('div'),
          dot = document.createElement('i'),
          name = document.createElement('span')
        row.className = m ? '' : 'empty'
        if (m) dot.style.background = '#' + game.colors[m.paint].toString(16).padStart(6, '0')
        name.textContent = m ? m.name + (m.id === room.me.id ? '  (sen)' : '') : room.fill ? 'Bot' : 'Boş yer'
        row.append(dot, name)
        return row
      }),
    )
    this.say(
      room.racing
        ? 'Yarış sürüyor. Bir sonrakine katılacaksın.'
        : room.host
          ? room.members.length > 1
            ? 'Hazır olunca başlat.'
            : 'Kodu arkadaşlarına gönder. En fazla ' + SEATS + ' kişi.'
          : 'Oda sahibinin başlatması bekleniyor.',
    )
  }
  tick(dt) {
    if (!this.race || !this.room) return
    this.since += dt
    if (this.since < RATE) return
    this.since %= RATE
    this.room.sync(this.race)
  }
  // Rows for the result screen: [place and name, time or state, mine]
  table() {
    return standings(this.race).map((c, i) => [
      i + 1 + '. ' + (c.name || 'Bot'),
      c.done ? this.game.stamp(c.result) : 'yarışıyor',
      !!c.own,
    ])
  }
}
