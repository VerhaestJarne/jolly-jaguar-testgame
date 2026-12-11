// Speelt het platform na voor Tikrace (lokaal, zonder API): de tv en de gsm's in afgeschermde iframes
// (sandbox allow-scripts) en de brug ertussen, zoals usePluginScreenBridge en usePluginControllerBridge:
// init na ready, de klok elke seconde, input met serverTs, playerView naar de gsm's, ranking en result.
// De eerste gsm bedien je zelf; de andere tikken als bot (als "Bots tikken" aan staat).
// #279: init krijgt settings.duration (de speeltijd), en met "Oefenronde" eerst init met practice: true;
// na practiceDone telt de harness af (3-2-1, zoals het platform) en laadt tv en gsm's opnieuw met
// practice: false (tv) of zonder dat veld (gsm), zoals usePluginScreenBridge en PracticeRound.
;(function () {
  'use strict'
  var NAMES = ['Noor', 'Emma', 'Lars', 'Yusuf', 'Fien', 'Milan', 'Aïsha', 'Jules']
  var MAX_VIEW_BYTES = 16 * 1024
  var $ = function (id) {
    return document.getElementById(id)
  }
  // Schermafbeeldingen voor de README (zie README): ?shot=tv of ?shot=phone, ?self=bot laat ook de
  // eerste gsm tikken
  var QUERY = new URLSearchParams(location.search)
  var SHOT = QUERY.get('shot')
  var SELF_BOT = QUERY.get('self') === 'bot'
  if (SHOT) document.body.classList.add('shot', 'shot-' + SHOT)

  var screen = null
  var phones = []
  var players = []
  var lastBroadcast = null
  var clock = null
  var bots = []
  var viewTimes = []
  var maxBytes = 0
  var stage = 'game' // practice · countdown · game
  var countdownTimer = null

  function log(line) {
    var time = new Date().toISOString().slice(11, 23)
    $('log').textContent = time + '  ' + line + '\n' + $('log').textContent
  }
  function message(type, data) {
    return { sdk: 'jolly-jaguar', version: 1, type: type, data: data === undefined ? null : data }
  }
  function later(fn) {
    setTimeout(fn, Number($('latency').value) || 0)
  }
  function branding() {
    return { brand: $('brand').value, onBrand: '' }
  }
  function settings() {
    return { duration: $('duration').value }
  }
  function practiceOn() {
    return $('practice').checked
  }
  function frame(src, parent) {
    var node = document.createElement('iframe')
    node.setAttribute('sandbox', 'allow-scripts')
    node.src = src
    parent.appendChild(node)
    return node
  }

  function start() {
    clearInterval(clock)
    clearInterval(countdownTimer)
    bots.forEach(clearTimeout)
    bots = []
    viewTimes = []
    maxBytes = 0
    $('log').textContent = ''
    var count = Math.min(8, Math.max(1, Number($('players').value) || 1))
    players = NAMES.slice(0, count).map(function (name, i) {
      return { uid: 'uid-' + (i + 1) + '-' + Math.random().toString(36).slice(2, 10), name: name }
    })
    stage = practiceOn() ? 'practice' : 'game'
    load()
  }

  /** De tv en de gsm's (opnieuw) laden: bij de start en na de oefenronde */
  function load() {
    clearInterval(clock)
    lastBroadcast = null
    var tv = $('tv')
    tv.textContent = ''
    screen = frame('../dist/screen.html', tv)
    var list = $('phones')
    list.textContent = ''
    phones = players.map(function (player, i) {
      var box = document.createElement('div')
      box.className = 'phone'
      box.style.setProperty('--ph', SHOT ? 1 : i === 0 ? 0.75 : 0.4)
      list.appendChild(box)
      return { player: player, box: box, frame: frame('../dist/controller.html', box), times: [] }
    })
  }

  function post(target, msg) {
    if (target && target.contentWindow) target.contentWindow.postMessage(msg, '*')
  }

  function forwardView(phone, data) {
    later(function () {
      post(phone.frame, message('playerView', { data: data, serverTs: Date.now() }))
    })
  }

  function toScreen(uid, input) {
    later(function () {
      post(
        screen,
        message('input', {
          uid: uid,
          type: input.type,
          value: input.value,
          clientTs: Date.now(),
          serverTs: Date.now(),
        }),
      )
    })
  }

  function botTap(phone) {
    if (!$('bots').checked) return
    if (lastBroadcast && lastBroadcast.phase === 'playing') toScreen(phone.player.uid, { type: 'TAP', value: 1 })
    var rate = 3 + (players.indexOf(phone.player) % 5) * 1.3 // tikken per seconde, per bot anders
    bots.push(setTimeout(botTap, 1000 / rate + Math.random() * 60, phone))
  }

  function fromScreen(msg) {
    var data = msg.data || {}
    switch (msg.type) {
      case 'ready':
        post(
          screen,
          message('init', {
            players: players,
            mode: 'SOLO',
            locale: $('locale').value,
            serverNow: Date.now(),
            branding: branding(),
            settings: settings(),
            ...(practiceOn() && { practice: stage === 'practice' }),
          }),
        )
        clearInterval(clock)
        clock = setInterval(function () {
          post(screen, message('clock', { serverNow: Date.now() }))
        }, 1000)
        if (!bots.length) phones.slice(SELF_BOT ? 0 : 1).forEach(botTap)
        log('scherm: ready → init (' + players.length + ' spelers, ' + settings().duration + ' s' + (practiceOn() ? ', practice: ' + (stage === 'practice') : '') + ')')
        return
      case 'practiceDone':
        if (stage !== 'practice') return log('LET OP: practiceDone buiten de oefenronde')
        log('scherm: practiceDone → 3-2-1 van het platform')
        platformCountdown()
        return
      case 'playerView': {
        var bytes = JSON.stringify(data.data).length
        maxBytes = Math.max(maxBytes, bytes)
        var now = Date.now()
        viewTimes.push(now)
        viewTimes = viewTimes.filter(function (at) {
          return now - at < 1000
        })
        $('stats').textContent =
          'playerViews/s: ' + viewTimes.length + ' · grootste: ' + maxBytes + ' B'
        if (bytes > MAX_VIEW_BYTES) log('FOUT: playerView van ' + bytes + ' B (max. 16 kB)')
        if (viewTimes.length > 12) log('LET OP: ' + viewTimes.length + ' playerViews in 1 s')
        if (!data.uid) lastBroadcast = data.data
        phones.forEach(function (phone) {
          if (!data.uid || data.uid === phone.player.uid) forwardView(phone, data.data)
        })
        return
      }
      case 'ranking':
        if (stage === 'practice') return log('FOUT: ranking tijdens de oefenronde')
        log('ranking: ' + JSON.stringify(data))
        return
      case 'result':
        if (stage === 'practice') return log('FOUT: result tijdens de oefenronde (telt niet)')
        log('result: ' + JSON.stringify(data))
        clearInterval(clock)
        // Bij de uitslag staat de topbalk van het platform boven de iframe
        if ($('topbar').checked) {
          var bar = document.createElement('div')
          bar.className = 'topbar'
          bar.textContent = 'ScreenTopBar (platform)'
          $('tv').insertBefore(bar, screen)
        }
        return
    }
  }

  /** Zoals GamePracticeStage: 3-2-1 over de tv, daarna de echte game op verse pagina's */
  function platformCountdown() {
    stage = 'countdown'
    clearInterval(clock)
    var layer = document.createElement('div')
    layer.className = 'platform-countdown'
    $('tv').appendChild(layer)
    var count = 3
    layer.textContent = count
    countdownTimer = setInterval(function () {
      count--
      if (count > 0) return void (layer.textContent = count)
      clearInterval(countdownTimer)
      stage = 'game'
      load()
    }, 1000)
  }

  function fromPhone(phone, msg) {
    var data = msg.data || {}
    switch (msg.type) {
      case 'ready':
        post(
          phone.frame,
          message('init', {
            uid: phone.player.uid,
            name: phone.player.name,
            locale: $('locale').value,
            branding: branding(),
            settings: settings(),
            ...(stage === 'practice' && { practice: true }),
          }),
        )
        if (lastBroadcast) forwardView(phone, lastBroadcast)
        return
      case 'input': {
        var now = Date.now()
        phone.times = phone.times.filter(function (at) {
          return now - at < 1000
        })
        if (phone.times.length >= 30) return // max. 30 per seconde, zoals de app
        phone.times.push(now)
        toScreen(phone.player.uid, data)
        return
      }
      case 'vibrate':
        phone.box.classList.add('buzz')
        setTimeout(function () {
          phone.box.classList.remove('buzz')
        }, 120)
        return
    }
  }

  window.addEventListener('message', function (event) {
    var msg = event.data
    if (!msg || msg.sdk !== 'jolly-jaguar' || msg.version !== 1) return
    if (screen && event.source === screen.contentWindow) return fromScreen(msg)
    for (var i = 0; i < phones.length; i++) {
      if (event.source === phones[i].frame.contentWindow) return fromPhone(phones[i], msg)
    }
  })

  // Instellingen uit de URL, bv. harness.html?players=8&locale=en&brand=%23f4c542
  var query = QUERY
  ;['players', 'locale', 'brand', 'latency', 'duration'].forEach(function (key) {
    if (query.has(key)) $(key).value = query.get(key)
  })
  if (query.get('bots') === '0') $('bots').checked = false
  if (query.get('topbar') === '0') $('topbar').checked = false
  if (query.get('practice') === '0') $('practice').checked = false
  $('start').addEventListener('click', start)
  start()
})()
