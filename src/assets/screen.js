// Tikrace op het grote scherm. Het scherm draait de game: het telt de tikken van elke gsm, stuurt
// de stand naar de gsm's (playerView), en meldt op het einde de eindstand (ranking) en de uitslag
// (result). Gebruikt elk bericht van de SDK: ready, init, input, clock, playerView, ranking, result, end.
;(function () {
  'use strict'
  var GAME_MS = 10000
  var COUNTDOWN_MS = 3000
  var sdk = window.JollyJaguar

  var TEXT = {
    nl: { ready: 'Klaar?', go: 'Tik!', left: 'nog {s} s', done: 'Gedaan!', wins: '{name} wint met {n} tikken', taps: '{n} tikken' },
    en: { ready: 'Ready?', go: 'Tap!', left: '{s} s left', done: 'Done!', wins: '{name} wins with {n} taps', taps: '{n} taps' },
  }

  var state = null // { players, taps, startAt, endAt, finished }
  var text = TEXT.nl
  var serverNow = Date.now()
  var offset = 0 // klok van de server min de eigen klok

  function now() {
    return Date.now() + offset
  }
  function format(template, values) {
    return template.replace(/\{(\w+)\}/g, function (_, key) {
      return values[key]
    })
  }

  function render() {
    var list = document.getElementById('players')
    list.innerHTML = ''
    state.players.forEach(function (player) {
      var item = document.createElement('li')
      item.textContent = player.name + ' · ' + format(text.taps, { n: state.taps[player.uid] || 0 })
      list.appendChild(item)
    })
  }

  function standings() {
    return state.players
      .map(function (player) {
        return { uid: player.uid, name: player.name, score: state.taps[player.uid] || 0 }
      })
      .sort(function (a, b) {
        return b.score - a.score
      })
      .map(function (entry, index, all) {
        // Gelijke score = zelfde plaats
        var rank = index > 0 && all[index - 1].score === entry.score ? all[index - 1].rank : index + 1
        entry.rank = rank
        return entry
      })
  }

  function tick() {
    if (!state || state.finished) return
    var t = now()
    var timer = document.getElementById('timer')
    if (t < state.startAt) {
      timer.textContent = text.ready + ' ' + Math.ceil((state.startAt - t) / 1000)
    } else if (t < state.endAt) {
      timer.textContent = format(text.left, { s: Math.ceil((state.endAt - t) / 1000) })
    } else {
      finish()
    }
  }

  function publish() {
    // Voor iedereen: de fase en de tijden; per speler: zijn eigen aantal tikken
    sdk.playerView({ phase: phaseOf(now()), startAt: state.startAt, endAt: state.endAt })
    state.players.forEach(function (player) {
      sdk.playerView({ taps: state.taps[player.uid] || 0 }, player.uid)
    })
  }

  function phaseOf(t) {
    if (state.finished) return 'finished'
    return t < state.startAt ? 'countdown' : 'playing'
  }

  function finish() {
    state.finished = true
    var final = standings()
    document.getElementById('timer').textContent = text.done
    var winner = final[0]
    document.getElementById('status').textContent = winner
      ? format(text.wins, { name: winner.name, n: winner.score })
      : ''
    sdk.playerView({ phase: 'finished', final: final })
    sdk.ranking(final, winner ? format(text.wins, { name: winner.name, n: winner.score }) : '')
    sdk.result(
      final.map(function (entry) {
        return { playerUid: entry.uid, playerName: entry.name, score: entry.score, details: { points: entry.score, opponentPoints: 0 } }
      }),
    )
  }

  sdk.on('init', function (data) {
    text = TEXT[data.locale === 'en' ? 'en' : 'nl']
    offset = data.serverNow - Date.now()
    if (data.branding && data.branding.brand)
      document.documentElement.style.setProperty('--brand', data.branding.brand)
    var start = data.serverNow + COUNTDOWN_MS
    state = { players: data.players, taps: {}, startAt: start, endAt: start + GAME_MS, finished: false }
    document.getElementById('status').textContent = ''
    render()
    publish()
    setInterval(tick, 100)
    setTimeout(publish, COUNTDOWN_MS) // de gsm's weten wanneer ze mogen tikken
  })

  sdk.on('clock', function (data) {
    serverNow = data.serverNow
    offset = serverNow - Date.now()
  })

  sdk.on('input', function (input) {
    if (!state || state.finished || input.type !== 'TAP') return
    // Enkel tikken binnen de speeltijd, volgens de klok van de server
    if (input.serverTs < state.startAt || input.serverTs > state.endAt) return
    state.taps[input.uid] = (state.taps[input.uid] || 0) + 1
    render()
    sdk.playerView({ taps: state.taps[input.uid] }, input.uid)
  })

  sdk.on('end', function () {
    state = null
    document.getElementById('status').textContent = ''
  })

  sdk.ready()
})()
