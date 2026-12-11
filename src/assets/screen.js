// Tikrace op het grote scherm. Het scherm draait de game: het telt de tikken van elke gsm, stuurt de
// stand naar de gsm's (playerView), en meldt op het einde de eindstand (ranking) en de uitslag
// (result). Gebruikt elk bericht van de SDK: ready, init, input, clock, playerView, ranking, result, end.
//
// Verloop: 3-2-1 over het hele scherm → "Tik!" → 10 s tikken (klok, balk, rijen die live sorteren)
// → "Gedaan!" → podium en eindstand.
// De gsm heeft geen klok: alles wat hij toont (aftellen, tijd, plaats) komt uit de playerView van hier.
//
// #279: de speeltijd is een instelling (init.settings.duration: "10", "20" of "30"). Met "practice": true
// in game.json komt eerst een oefenronde (init.practice === true): 3-2-1, 5 s tikken, dan practiceDone().
// Het platform telt daarna zelf af en laadt deze pagina opnieuw met init.practice === false: dan start de
// game meteen, zonder tweede 3-2-1. Zonder het veld (een platform zonder #279) loopt alles zoals vroeger.
;(function () {
  'use strict'
  var sdk = window.JollyJaguar
  var kit = window.Tikrace

  var DURATIONS = [10, 20, 30] // de keuzes van de instelling duration (game.json), in seconden
  var DEFAULT_DURATION = 10
  var PRACTICE_MS = 5000 // de oefenronde
  var PRACTICE_DONE_MS = 1500 // zo lang "Klaar met oefenen" voor practiceDone
  var COUNTDOWN_S = 3
  var GO_MS = 800 // zo lang staat "Tik!" over het scherm
  var GRACE_MS = 400 // een tik binnen de tijd die nog onderweg is, telt nog mee
  var DONE_MS = 1000 // zo lang staat "Gedaan!" er voor de eindstand
  var VIEW_MS = 100 // hooguit 10 playerViews per seconde
  var RENDER_MS = 100 // de rijen hooguit 10× per seconde bijwerken
  var LOOP_MS = 50

  var TEXT = {
    nl: {
      title: 'Tikrace',
      hint: 'Tik zo snel je kan op je gsm',
      ready: 'Maak je klaar',
      go: 'Tik!',
      seconds: 'seconden',
      done: 'Gedaan!',
      standings: 'Eindstand',
      wins: '{name} wint!',
      tie: 'Gelijkspel!',
      nobody: 'Niemand tikte',
      summary: ['{n} tik in {s} seconden', '{n} tikken in {s} seconden'],
      taps: ['{n} tik', '{n} tikken'],
      players: ['{n} speler', '{n} spelers'],
      detail: '{name} wint met {n} tikken',
      detailTie: 'Gelijkspel met {n} tikken',
      practice: 'Oefenronde · telt niet',
      practiceDone: 'Klaar met oefenen',
      practiceNext: 'Zo meteen de echte game',
    },
    en: {
      title: 'Tap race',
      hint: 'Tap your phone as fast as you can',
      ready: 'Get ready',
      go: 'Tap!',
      seconds: 'seconds',
      done: 'Done!',
      standings: 'Final standings',
      wins: '{name} wins!',
      tie: "It's a tie!",
      nobody: 'Nobody tapped',
      summary: ['{n} tap in {s} seconds', '{n} taps in {s} seconds'],
      taps: ['{n} tap', '{n} taps'],
      players: ['{n} player', '{n} players'],
      detail: '{name} wins with {n} taps',
      detailTie: 'A tie with {n} taps',
      practice: "Practice round · doesn't count",
      practiceDone: 'Practice done',
      practiceNext: 'The real game starts soon',
    },
    fr: {
      title: 'Course au tap',
      hint: 'Tapez sur votre téléphone le plus vite possible',
      ready: 'Préparez-vous',
      go: 'Tapez !',
      seconds: 'secondes',
      done: 'Terminé !',
      standings: 'Classement final',
      wins: '{name} gagne !',
      tie: 'Égalité !',
      nobody: "Personne n'a tapé",
      summary: ['{n} tap en {s} secondes', '{n} taps en {s} secondes'],
      taps: ['{n} tap', '{n} taps'],
      players: ['{n} joueur', '{n} joueurs'],
      detail: '{name} gagne avec {n} taps',
      detailTie: 'Égalité avec {n} taps',
      practice: "Manche d'essai · ne compte pas",
      practiceDone: 'Essai terminé',
      practiceNext: 'Le vrai jeu commence bientôt',
    },
    es: {
      title: 'Carrera de toques',
      hint: 'Toca tu móvil lo más rápido que puedas',
      ready: 'Prepárate',
      go: '¡Toca!',
      seconds: 'segundos',
      done: '¡Terminado!',
      standings: 'Clasificación final',
      wins: '¡{name} gana!',
      tie: '¡Empate!',
      nobody: 'Nadie tocó',
      summary: ['{n} toque en {s} segundos', '{n} toques en {s} segundos'],
      taps: ['{n} toque', '{n} toques'],
      players: ['{n} jugador', '{n} jugadores'],
      detail: '{name} gana con {n} toques',
      detailTie: 'Empate con {n} toques',
      practice: 'Ronda de práctica · no cuenta',
      practiceDone: 'Práctica terminada',
      practiceNext: 'Enseguida empieza el juego de verdad',
    },
  }

  var TROPHY =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/><path d="M12 14v4M8 21h8M9.5 18h5"/></svg>'

  var locale = 'nl'
  var text = TEXT.nl
  var offset = 0 // klok van de server min de eigen klok
  var state = null
  var loop = null
  var timers = []
  var lastView = 0
  var viewTimer = null

  var $ = function (id) {
    return document.getElementById(id)
  }

  function now() {
    return Date.now() + offset
  }
  function later(fn, ms) {
    timers.push(setTimeout(fn, ms))
  }
  function plural(forms, n, values) {
    return kit.plural(locale, forms, n, values)
  }
  /** De regel boven de titel en onder het aftellen; in de oefenronde "Oefenronde · telt niet" */
  function hintText() {
    return state && state.practice ? text.practice : text.hint
  }
  /** init.settings.duration ("10", "20" of "30") in seconden; iets anders = de standaard */
  function durationOf(settings) {
    var seconds = Number(settings && settings.duration)
    return DURATIONS.indexOf(seconds) >= 0 ? seconds : DEFAULT_DURATION
  }

  // --- Stand ---

  /** Gesorteerd op tikken (gelijk: volgorde van binnenkomen); gelijke score = zelfde plaats */
  function standings() {
    var list = state.players.map(function (player, index) {
      return { uid: player.uid, name: player.name, score: state.taps[player.uid] || 0, index: index }
    })
    list.sort(function (a, b) {
      return b.score - a.score || a.index - b.index
    })
    list.forEach(function (entry, i) {
      entry.rank = i > 0 && list[i - 1].score === entry.score ? list[i - 1].rank : i + 1
    })
    return list
  }

  // --- playerView: alles voor de gsm's in één view voor iedereen (klein, ≤ 10 per seconde) ---
  // { phase, count?, left?, dur, of, s: { uid: [tikken, plaats] }, final? }
  // Eén view voor iedereen in plaats van één per speler: zo blijft het bij hooguit 10 per seconde,
  // ook met 8 spelers, en krijgt een gsm die herlaadt meteen alles terug.

  function view() {
    var data = { phase: state.phase, dur: state.gameMs / 1000, of: state.players.length, s: {} }
    if (state.practice) data.practice = true
    if (state.phase === 'countdown') data.count = state.count
    if (state.phase === 'playing') data.left = state.left
    standings().forEach(function (entry) {
      data.s[entry.uid] = [entry.score, entry.rank]
    })
    if (state.final) {
      data.final = state.final.map(function (entry) {
        return { uid: entry.uid, name: entry.name, score: entry.score, rank: entry.rank }
      })
    }
    return data
  }

  /** Nu (force) of zo snel als mag; tussen twee views minstens VIEW_MS */
  function publish(force) {
    if (!state) return
    var wait = VIEW_MS - (Date.now() - lastView)
    if (force || wait <= 0) {
      clearTimeout(viewTimer)
      viewTimer = null
      lastView = Date.now()
      sdk.playerView(view())
    } else if (!viewTimer) {
      viewTimer = setTimeout(function () {
        viewTimer = null
        publish(true)
      }, wait)
    }
  }

  // --- Het bord: de rijen één keer maken ---

  function buildBoard() {
    var board = $('board')
    board.textContent = ''
    board.style.setProperty('--n', Math.max(state.players.length, 1))
    state.rows = {}
    state.players.forEach(function (player, index) {
      var color = kit.playerColor(index)
      var row = document.createElement('li')
      row.className = 'row'
      row.style.setProperty('--i', index)
      row.style.setProperty('--player', color.fill)
      row.style.setProperty('--on-player', color.on)
      row.innerHTML =
        '<span class="avatar" aria-hidden="true"></span>' +
        '<span class="row-name"></span>' +
        '<span class="row-track" aria-hidden="true"><span class="row-fill"></span></span>' +
        '<span class="row-count display">0</span>'
      row.querySelector('.avatar').textContent = (player.name || '?').trim().charAt(0).toUpperCase()
      row.querySelector('.row-name').textContent = player.name
      board.appendChild(row)
      state.rows[player.uid] = {
        el: row,
        fill: row.querySelector('.row-fill'),
        count: row.querySelector('.row-count'),
        pos: index,
        score: 0,
        leader: false,
      }
    })
  }

  /** Enkel wat veranderde: de plaats (--i, de rij schuift), de breedte van de balk en het getal */
  function renderBoard() {
    state.dirty = false
    state.renderedAt = Date.now()
    var order = standings()
    var best = order.length ? order[0].score : 0
    order.forEach(function (entry, position) {
      var row = state.rows[entry.uid]
      if (!row) return
      if (row.pos !== position) {
        row.el.style.setProperty('--i', position)
        row.pos = position
      }
      if (row.score !== entry.score) {
        row.count.textContent = entry.score
        row.fill.style.transform = 'scaleX(' + (best ? entry.score / best : 0).toFixed(3) + ')'
        row.score = entry.score
      } else if (best && row.best !== best) {
        row.fill.style.transform = 'scaleX(' + (entry.score / best).toFixed(3) + ')'
      }
      row.best = best
      var leader = best > 0 && entry.score === best
      if (row.leader !== leader) {
        row.el.classList.toggle('is-leader', leader)
        row.leader = leader
      }
    })
  }

  // --- Overlay: 3-2-1, Tik!, Gedaan! ---

  function showOverlay(title, big, hint, animation) {
    var overlay = $('overlay')
    overlay.hidden = false
    overlay.classList.remove('is-leaving')
    $('overlay-title').textContent = title
    $('overlay-hint').textContent = hint || ''
    // Een nieuw element: zo start de animatie opnieuw
    var old = $('overlay-big')
    var next = old.cloneNode(false)
    next.className = 'overlay-big display' + (animation ? ' is-' + animation : '')
    next.textContent = big
    old.replaceWith(next)
  }

  function hideOverlay() {
    var overlay = $('overlay')
    overlay.classList.add('is-leaving')
    later(function () {
      if (overlay.classList.contains('is-leaving')) overlay.hidden = true
    }, 320)
  }

  // --- De klok ---

  function startClock(elapsed) {
    var fill = $('clock-fill')
    fill.classList.remove('is-running')
    void fill.offsetWidth // de animatie opnieuw starten
    fill.style.animationDuration = state.gameMs + 'ms'
    fill.style.animationDelay = -Math.max(0, elapsed) + 'ms'
    fill.classList.add('is-running')
  }

  function setClock(seconds) {
    $('clock-value').textContent = seconds
    $('clock').setAttribute('aria-label', seconds + ' ' + text.seconds)
    $('stage').classList.toggle('is-ending', seconds <= 3 && state.phase === 'playing')
  }

  // --- Verloop ---

  function step() {
    if (!state) return
    var t = now()

    if (t < state.startAt) {
      var count = Math.min(COUNTDOWN_S, Math.ceil((state.startAt - t) / 1000))
      if (state.phase !== 'countdown' || state.count !== count) {
        state.phase = 'countdown'
        state.count = count
        showOverlay(text.ready, String(count), hintText(), 'zoom')
        kit.sound.beep()
        publish(true)
      }
    } else if (t < state.endAt) {
      var left = Math.ceil((state.endAt - t) / 1000)
      if (state.phase !== 'playing') {
        state.phase = 'playing'
        state.left = left
        showOverlay(text.ready, text.go, hintText(), 'slam')
        later(hideOverlay, GO_MS)
        startClock(t - state.startAt)
        setClock(left)
        kit.sound.start()
        publish(true)
      } else if (state.left !== left) {
        state.left = left
        setClock(left)
        publish()
      }
      // Tik-tak in de laatste 3 seconden, elke halve seconde
      var half = Math.ceil((state.endAt - t) / 500)
      if (half <= 6 && state.half !== half) {
        state.half = half
        kit.sound.tick(half % 2 === 0)
      }
      if (state.dirty && Date.now() - state.renderedAt >= RENDER_MS) renderBoard()
    } else if (state.phase !== 'finished') {
      state.phase = 'finished'
      setClock(0)
      renderBoard()
      if (state.practice) {
        // Oefenronde: geen eindstand, ranking of uitslag; het platform telt af naar de echte game
        showOverlay(text.practice, text.practiceDone, text.practiceNext, 'slam')
        publish(true)
        clearInterval(loop)
        loop = null
        later(sdk.practiceDone, PRACTICE_DONE_MS)
        return
      }
      showOverlay(text.title, text.done, '', 'slam')
      publish(true)
      later(finish, GRACE_MS)
      later(showFinal, DONE_MS)
    }
  }

  /** De eindstand vastleggen en melden: één keer ranking en result */
  function finish() {
    if (!state || state.final) return
    state.final = standings()
    var winner = state.final[0]
    var tie = state.final.length > 1 && state.final[1].rank === 1
    var detail = !winner
      ? ''
      : tie
        ? kit.format(text.detailTie, { n: winner.score })
        : kit.format(text.detail, { name: winner.name, n: winner.score })
    publish(true)
    sdk.ranking(
      state.final.map(function (entry) {
        return { uid: entry.uid, name: entry.name, rank: entry.rank, score: entry.score }
      }),
      detail,
    )
    sdk.result(
      state.final.map(function (entry) {
        return {
          playerUid: entry.uid,
          playerName: entry.name,
          score: entry.score,
          details: { points: entry.score, opponentPoints: 0 },
        }
      }),
    )
    clearInterval(loop)
    loop = null
  }

  // --- Eindstand op de tv: winnaar links, podium (2-1-3) en de rest rechts ---

  function el(tag, className, content) {
    var node = document.createElement(tag)
    if (className) node.className = className
    if (content != null) node.textContent = content
    return node
  }

  function avatar(entry) {
    var color = kit.playerColor(entry.index)
    var node = el('span', 'avatar', (entry.name || '?').trim().charAt(0).toUpperCase())
    node.setAttribute('aria-hidden', 'true')
    node.style.setProperty('--player', color.fill)
    node.style.setProperty('--on-player', color.on)
    return node
  }

  function showFinal() {
    if (!state) return
    finish()
    var final = state.final
    var winner = final[0]
    var tie = final.length > 1 && final[1].rank === 1
    var headline = !winner || winner.score === 0 ? text.nobody : tie ? text.tie : kit.format(text.wins, { name: winner.name })

    var main = $('final')
    main.textContent = ''

    var intro = el('section', 'final-intro')
    intro.appendChild(el('p', 'overline', text.standings + ' · ' + text.title))
    intro.appendChild(el('h1', 'final-title display', headline))
    if (winner) {
      intro.appendChild(
        el(
          'p',
          'final-sub',
          plural(text.summary, winner.score, { s: state.gameMs / 1000 }) + ' · ' + plural(text.players, final.length),
        ),
      )
    }
    main.appendChild(intro)

    var panel = el('section', 'final-panel')
    panel.setAttribute('aria-label', text.standings)
    // Podium in de volgorde 2, 1, 3; de trede groeit, daarna de speler (3 eerst, 1 als laatste)
    var top = [final[1], final[0], final[2]].filter(Boolean)
    var podium = el('div', 'podium')
    podium.style.setProperty('--cols', top.length)
    top.forEach(function (entry) {
      var place = Math.min(entry.rank, 3)
      var order = final.indexOf(entry) // 0 = de eerste
      var delay = (2 - order) * 350
      var stepNode = el('div', 'step place-' + place + (entry.rank === 1 ? ' is-first' : ''))
      var who = el('div', 'step-who')
      who.style.animationDelay = delay + 300 + 'ms'
      who.appendChild(avatar(entry))
      who.appendChild(el('span', 'step-name', entry.name))
      who.appendChild(el('span', 'step-score', plural(text.taps, entry.score)))
      var block = el('div', 'step-block')
      block.style.animationDelay = delay + 'ms'
      block.appendChild(el('span', 'step-place display', String(entry.rank)))
      if (entry.rank === 1) block.insertAdjacentHTML('beforeend', TROPHY)
      stepNode.appendChild(who)
      stepNode.appendChild(block)
      podium.appendChild(stepNode)
    })
    panel.appendChild(podium)

    var rest = final.slice(3)
    if (rest.length) {
      var list = el('ol', 'rest')
      rest.forEach(function (entry, i) {
        var row = el('li', 'rest-row')
        row.style.animationDelay = 1200 + i * 80 + 'ms'
        row.appendChild(el('span', 'rest-rank display', String(entry.rank)))
        row.appendChild(avatar(entry))
        row.appendChild(el('span', 'rest-name', entry.name))
        var score = el('span', 'rest-score display', String(entry.score))
        score.setAttribute('aria-label', plural(text.taps, entry.score))
        row.appendChild(score)
        list.appendChild(row)
      })
      panel.appendChild(list)
    }
    main.appendChild(panel)

    main.hidden = false
    $('stage').hidden = true
    hideOverlay()
    if (winner && winner.score > 0) {
      later(function () {
        kit.confetti(main, 70)
      }, 1000)
    }
    kit.sound.fanfare()
  }

  // --- Berichten van de app ---

  function stop() {
    clearInterval(loop)
    loop = null
    clearTimeout(viewTimer)
    viewTimer = null
    timers.forEach(clearTimeout)
    timers = []
  }

  sdk.on('init', function (data) {
    stop()
    locale = kit.pickLocale(data.locale)
    text = TEXT[locale]
    document.documentElement.lang = locale
    offset = data.serverNow - Date.now()
    kit.applyBranding(data.branding)
    kit.sound.enable() // de Pi speelt zonder tik af (--autoplay-policy); elders blijft het stil

    // Oefenronde (practice: true): eigen 3-2-1. Na de oefenronde (practice: false) telde het platform al
    // af: meteen tikken. Zonder het veld: eigen 3-2-1, zoals vroeger.
    var practice = data.practice === true
    var gameMs = practice ? PRACTICE_MS : durationOf(data.settings) * 1000
    var start = data.serverNow + (data.practice === false ? 0 : COUNTDOWN_S * 1000)
    state = {
      practice: practice,
      gameMs: gameMs,
      players: data.players || [],
      taps: {},
      startAt: start,
      endAt: start + gameMs,
      phase: null,
      count: null,
      left: null,
      half: null,
      final: null,
      dirty: false,
      renderedAt: 0,
      rows: {},
    }
    $('title').textContent = text.title
    $('hint').textContent = hintText()
    $('final').hidden = true
    $('stage').hidden = false
    $('stage').classList.remove('is-ending')
    $('clock-fill').classList.remove('is-running')
    setClock(gameMs / 1000)
    buildBoard()
    step()
    loop = setInterval(step, LOOP_MS)
  })

  sdk.on('clock', function (data) {
    offset = data.serverNow - Date.now()
  })

  sdk.on('input', function (input) {
    if (!state || state.final || input.type !== 'TAP') return
    // Enkel tikken binnen de speeltijd, volgens de klok van de server
    if (input.serverTs < state.startAt || input.serverTs > state.endAt) return
    if (!state.rows[input.uid]) return // geen speler van deze game
    state.taps[input.uid] = (state.taps[input.uid] || 0) + 1
    state.dirty = true
    publish()
  })

  sdk.on('end', function () {
    stop()
    state = null
  })

  // Voor init: enkel de titel
  showOverlay(text.title, '', '', null)
  sdk.ready()
})()
