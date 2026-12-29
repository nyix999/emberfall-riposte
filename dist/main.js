import { Game } from './Game.js'
import { Painter, artwork } from './Painter.js'
import { Sound } from './Sound.js'
import { Controls } from './Controls.js'
import { copy, relicText } from './words.js'

const $ = (id) => document.getElementById(id)
const dialog = document.querySelector('dialog')
let touch = matchMedia('(pointer: coarse)').matches
if (touch) document.body.classList.add('touch')
window.addEventListener(
  'pointerdown',
  (e) => {
    const next = e.pointerType === 'touch' || e.pointerType === 'pen'
    if (next !== touch) {
      touch = next
      document.body.classList.toggle('touch', touch)
    }
  },
  true
)
const key = 'emberfall.riposte.1'
const prefs = { locale: 0, level: 1, sound: true, best: [0, 0, 0] }
try {
  const saved = JSON.parse(localStorage.getItem(key))
  if (
    [0, 1, 2].includes(saved?.level) &&
    [0, 1].includes(saved.locale) &&
    saved.best?.length === 3 &&
    Array.isArray(saved.best) &&
    saved.best.every(Number.isSafeInteger)
  )
    Object.assign(prefs, saved)
} catch {
  /* Optional scores can be unavailable in private browsing. */
}
const save = () => {
  try {
    localStorage.setItem(key, JSON.stringify(prefs))
  } catch {
    /* still playable */
  }
}
const word = (k) => copy[k]?.[prefs.locale] || k
const label = (id, s) => {
  if ($(id).textContent !== s) $(id).textContent = s
}
const html = (id, s) => {
  if ($(id).dataset.memo !== s) {
    $(id).innerHTML = s
    $(id).dataset.memo = s
  }
}
const icon = (id) => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'
const sprite = (id) => '<span class="sprite ' + id + '"></span>'
const relicPic = (id) =>
  sprite(
    {
      4: 'key',
      5: 'potion',
      7: 'gate',
      8: 'blade',
      9: 'shield',
      11: 'torch',
      12: 'shard',
      13: 'mushroom',
      15: 'flame'
    }[relicText[id][0]]
  )
const relicName = (id) => relicText[id][1 + prefs.locale]
const button = (id, primary = false) =>
  '<button data-click="' + id + '" class="action ' + (primary ? 'primary' : '') + '">' + word(id) + '</button>'
const audio = new Sound(prefs.sound)
let game,
  view,
  opening = false,
  modal = '',
  bgTime = 0,
  last = 0,
  accumulator = 0,
  newBest = false
const active = () => !modal && !!game && ['play', 'ready'].includes(game.phase)
const input = new Controls($('screen'), active, keyboard)
const assets = artwork()
$('motes').innerHTML = '<i></i>'.repeat(26)

function language() {
  document.documentElement.lang = prefs.locale ? 'en' : 'zh-CN'
  document.querySelectorAll('[data-t]').forEach((el) => {
    el.textContent = word(el.dataset.t)
  })
  for (const id of ['audio', 'full', 'pause', 'lang']) {
    const text = id === 'audio' ? word(audio.on ? 'mute' : 'sound') : word(id)
    $(id).title = text
    $(id).setAttribute('aria-label', text)
  }
  $('audio').innerHTML = icon(audio.on ? 'sound' : 'mute')
  $('full').innerHTML = icon(document.fullscreenElement ? 'shrink' : 'expand')
  $('full').hidden = !document.fullscreenEnabled
  document.querySelector('.difficulty').setAttribute('aria-label', word('level'))
  document
    .querySelectorAll('[data-click="level"]')
    .forEach((el) => el.setAttribute('aria-pressed', String(Number(el.dataset.id) === prefs.level)))
  $('record').hidden = !prefs.best[prefs.level]
  label('record', word('best') + '  ·  ' + prefs.best[prefs.level])
}

async function begin() {
  if (opening) return
  opening = true
  $('loading').hidden = false
  const data = await assets
  if (!view) view = new Painter($('screen'), data, word)
  $('loading').hidden = true
  opening = false
  if (!data.loaded) {
    label('notice', prefs.locale ? 'Art could not load. Please refresh.' : '图片未加载完整，请刷新重试。')
    $('notice').hidden = false
    return
  }
  game = new Game(prefs.level)
  newBest = false
  $('app').className = 'playing'
  $('battle').hidden = false
  view.resize()
  resume()
}
function resume() {
  modal = ''
  dialog.close()
  input.clear()
  if (game) {
    audio.mode = game.world.index === 5 ? 2 : 1
    if (game.phase === 'ready') view.reset()
    updateHud()
  }
  last = 0
}
function toHome() {
  game = null
  audio.mode = 0
  resume()
  $('app').className = 'home'
  $('battle').hidden = true
  language()
}
function updateHud() {
  const p = game.hero,
    w = game.world,
    s = game.stats
  const out = ['out', 'pinned'].includes(p.blade.mode)
  $('app').classList.toggle('hot', p.hot)
  html(
    'hearts',
    Array.from(
      { length: p.max },
      (_, i) => '<svg viewBox="0 0 24 24" class="' + (i < p.hp ? '' : 'empty') + '"><use href="#heart"/></svg>'
    ).join('')
  )
  const power = p.hot ? Math.ceil(p.boost) : p.meter
  html('segments', '<i class="on"></i>'.repeat(power) + '<i></i>'.repeat(5 - power))
  label('points', String(s.score).padStart(6, '0'))
  label(
    'combo',
    game.combo >= 2 ? game.combo + ' × ' + word('chains') : word(['easy', 'normal', 'hard'][prefs.level])
  )
  label(
    'chapter',
    (prefs.locale ? 'Room 0' + (w.index + 1) + ' / 06' : '第 ' + (w.index + 1) + ' 关') +
      (w.index === 5 ? '' : '   ·   ' + word('wave') + ' ' + (w.wave + 1) + ' / ' + w.place.waves.length)
  )
  label('area', word('room_' + w.place.name))
  html('route', '<i class="on"></i>'.repeat(w.index + 1) + '<i></i>'.repeat(w.count - w.index - 1))
  const king = game.foes.find((e) => e.kind === 'king')
  $('boss').hidden = !king
  if (king) {
    $('boss').querySelector('progress').value = (100 * king.hp) / king.max
    const n = king.enraged ? word('rage') : prefs.locale ? 'The Ash King' : '灰烬王'
    const strong = $('boss').querySelector('strong')
    if (strong.textContent !== n) strong.textContent = n
  }
  $('banner').hidden = game.phase !== 'clear'
  label('banner', word('stageclear'))
  const action = out ? 'blink' : 'dodge',
    cd = p.warp > 0
  const keycap = (k) => '<kbd>' + k + '</kbd>'
  html(
    'keys',
    '<span>' +
      keycap('WASD') +
      word('move') +
      '</span><span class="optional">' +
      keycap('J') +
      word('auto') +
      '</span><span>' +
      keycap(word('left')) +
      word(out ? 'hold' : 'send') +
      '</span><span class="' +
      (cd ? 'wait' : 'live') +
      '">' +
      keycap(word('space')) +
      (cd ? p.warp.toFixed(1) + 's' : word(action)) +
      '</span>'
  )
  label('skill', cd ? p.warp.toFixed(1) : word(out ? 'swap' : 'dodge'))
  $('shift').classList.toggle('wait', cd)
  let hint = game.hint
  if (w.index === 0 && game.phase === 'ready' && touch) hint = 'touch'
  else if (w.index === 0 && out && w.wave === 0) hint = touch ? 'switchTouch' : 'pinned'
  else if (touch && hint === 'switchHint') hint = 'switchTouch'
  else if (w.index === 0 && w.wave === 0 && touch) hint = 'hold'

  label('tip', word(hint))
}
function heading(name, over = 'Emberfall') {
  return '<div class="over">' + over + '</div><h2 id="heading">' + name + '</h2>'
}
function buttons(...list) {
  return (
    '<div class="actions ' +
    (list.length > 2 ? 'column' : '') +
    '">' +
    list.map((v, i) => button(v, i === 0)).join('') +
    '</div>'
  )
}
function open(kind) {
  modal = kind
  audio.mode = 0
  input.clear()
  dialog.className = kind === 'choose' ? 'wide' : ''
  const room = game && word('room_' + game.world.place.name)
  let body
  if (kind === 'guide') {
    const names = ['blade', 'gate', 'shield', 'flame']
    body =
      heading(word('guide')) +
      names
        .map((name, i) => {
          const k = i < 2 && touch ? ['helpTouch', 'swapTouch'][i] : 'help' + (i + 1)
          return (
            '<div class="how">' +
            sprite(name) +
            '<div><b>' +
            word('guide' + (i + 1)) +
            '</b><p>' +
            word(k) +
            '</p></div></div>'
          )
        })
        .join('') +
      buttons('skip')
  } else if (kind === 'pause') {
    body =
      heading(word('rest'), room) +
      '<div class="runes">' +
      Array.from(game.hero.relics, (id) => '<span>' + relicPic(id) + relicName(id) + '</span>').join('') +
      '</div>' +
      buttons('play', 'guide', 'home')
  } else if (kind === 'confirm') {
    body = heading(word('notice')) + buttons('back', 'home')
  } else if (kind === 'choose') {
    body =
      heading(word('forging'), room + ' · ' + word('cleared')) +
      '<div id="choices">' +
      game.offers
        .map(
          ({ id, pact }, i) =>
            '<button class="pick ' +
            (pact ? 'cursed' : '') +
            '" data-click="choose" data-id="' +
            i +
            '"><kbd>' +
            (i + 1) +
            '</kbd>' +
            relicPic(id) +
            '<strong>' +
            relicName(id) +
            '</strong><p>' +
            relicText[id][3 + prefs.locale] +
            '</p><small>' +
            (pact
              ? word('pact')
              : id === 'bloom'
                ? prefs.locale
                  ? '+2 max HP'
                  : '生命上限 +2'
                : word('free')) +
            '</small></button>'
        )
        .join('') +
      '</div>'
  } else {
    const won = kind === 'won',
      s = game.stats
    newBest = false
    if (s.score > prefs.best[prefs.level]) {
      prefs.best[prefs.level] = s.score
      newBest = true
      save()
    }
    audio.play(kind)
    const stats = [
      ['elims', s.kills],
      ['hits', s.reflected],
      ['swaps', s.swaps],
      ['kills', s.combo],
      ['wins', Math.floor(s.seconds) + 's'],
      ['resets', game.retries]
    ]
    body =
      '<div class="mascot ' +
      (won ? 'win' : '') +
      '"></div>' +
      heading(
        won ? word('results') : word('beaten') + ' ' + room,
        (newBest ? word('newBest') : word('score')) + ' · ' + s.score
      ) +
      (won ? '' : '<p>' + word('fall_' + game.cause) + '</p>') +
      '<div class="stats">' +
      stats.map(([key, val]) => '<span><b>' + val + '</b>' + word(key) + '</span>').join('') +
      '</div>' +
      buttons(won ? 'again' : 'retry', 'home')
  }
  $('inner').innerHTML = body
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  dialog.querySelector('button').focus({ preventScroll: true })
}
function execute(id, n) {
  if (opening) return
  audio.unlock()
  if (!['audio', 'pause', 'play'].includes(id)) audio.play('ui')
  if (id === 'lang') {
    prefs.locale = 1 - prefs.locale
    save()
    language()
  }
  if (id === 'level') {
    prefs.level = n
    save()
    language()
  }
  if (id === 'audio') {
    audio.on = !audio.on
    prefs.sound = audio.on
    if (audio.on) {
      audio.unlock()
      audio.play('ui')
    } else audio.stop()
    save()
    language()
  }
  if (id === 'full') {
    const fail = () => {
      label('notice', word('fullOff'))
      $('notice').hidden = false
      setTimeout(() => {
        $('notice').hidden = true
      }, 1700)
    }
    try {
      ;(document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(fail)
    } catch {
      fail()
    }
  }
  if (id === 'start' || id === 'again') begin()
  if (id === 'pause' && active()) open('pause')
  if (id === 'guide') open('guide')
  if (id === 'skip') game ? open('pause') : resume()
  if (id === 'play') resume()
  if (id === 'back') open('pause')
  if (id === 'home') modal === 'pause' ? open('confirm') : toHome()
  if (id === 'choose' && game.choose(n)) resume()
  if (id === 'retry') {
    game.retry()
    resume()
  }
}
function keyboard(e) {
  const k = e.code
  if (k === 'Escape' || k === 'KeyP') {
    e.preventDefault()
    if (!modal && game) execute('pause')
    else if (modal === 'pause') execute('play')
    else if (modal === 'guide') execute('skip')
    else if (modal === 'confirm') execute('back')
    return
  }
  if (modal === 'choose' && ['Digit1', 'Digit2', 'Digit3'].includes(k)) {
    execute('choose', Number(k.slice(-1)) - 1)
    return
  }
  if (!modal && !game && k === 'Enter' && !e.target.matches('button:focus-visible')) {
    e.preventDefault()
    execute('start')
  }
  if (k === 'KeyF' && !modal) execute('full')
  if (k === 'KeyM' && !modal) execute('audio')
  if (k === 'KeyR' && modal === 'lost') execute('retry')
  if (k === 'Slash' && !modal && (!game || active())) execute('guide')
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-click]')
  if (b) execute(b.dataset.click, Number(b.dataset.id))
})
dialog.addEventListener('cancel', (e) => e.preventDefault())
const pause = () => {
  input.clear()
  if (active() && game.phase === 'play') open('pause')
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause()
    audio.stop()
  } else if (game && !modal) audio.unlock()
})
window.addEventListener('blur', pause)
window.addEventListener('resize', () => view?.resize())
document.addEventListener('fullscreenchange', language)
function frame(now) {
  const dt = last ? Math.max(0, Math.min((now - last) / 1000, 0.067)) : 0
  last = now
  if (game && !modal) {
    accumulator += dt
    while (accumulator >= 1 / 120) {
      game.tick(1 / 120, input.sample(game.hero))
      accumulator -= 1 / 120
    }
    for (const e of game.events) {
      view.effect(e)
      audio.play(e.type)
    }
    game.events.length = 0
    view.draw(game, input.cursor, dt)
    bgTime += dt
    if (bgTime > 0.032) {
      updateHud()
      bgTime = 0
    }
    if (['lost', 'won', 'choose'].includes(game.phase)) open(game.phase)
  }
  requestAnimationFrame(frame)
}
language()
requestAnimationFrame(frame)
