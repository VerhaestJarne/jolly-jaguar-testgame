// Tikrace op de gsm: één groot TAP-vlak. Elke tik gaat als input naar het scherm (TAP) en geeft meteen
// een reactie (indrukken, rimpel, +1, trillen), ook bij een traag netwerk: het eigen aantal telt hier op.
// De gsm heeft geen klok: de fase, het aftellen, de tijd en de plaats komen uit de playerView van het
// scherm: { phase, count?, left?, dur, of, s: { uid: [tikken, plaats] }, final?, practice? }.
// #279: in de oefenronde (init.practice === true) toont het platform "Oefenronde · telt niet" rond deze
// pagina; op het einde komt er geen eindkaart, enkel "Klaar met oefenen". Daarna laadt de pagina opnieuw.
;(function () {
  'use strict'
  var sdk = window.JollyJaguar
  var kit = window.Tikrace

  var MAX_TAPS_PER_SECOND = 30 // zoals de app: meer invoer per seconde valt weg
  var TEMPO_WINDOW_MS = 2000 // het tempo over de laatste 2 seconden
  var HINT_MS = 1800

  var TEXT = {
    nl: {
      title: 'Tikrace',
      ready: 'Maak je klaar',
      go: 'Tik!',
      done: 'Gedaan',
      tap: 'TIK!',
      waiting: 'Wacht op het scherm…',
      soon: 'Zo meteen tikken',
      locked: 'Nog niet: wacht op 3-2-1',
      lockedDone: 'Gedaan: kijk naar het scherm',
      results: 'De uitslag komt eraan',
      taps: 'Tikken',
      place: 'Plaats',
      tempo: 'Tempo',
      placeOf: '{place} van {n}',
      perSecond: '{n} tikken per seconde',
      standings: 'Eindstand',
      ofPlayers: ['van {n} speler', 'van {n} spelers'],
      wonBy: 'Gewonnen door {name}',
      youWon: 'Jij wint!',
      sharedWin: 'Gedeelde eerste plaats',
      yourTaps: 'Jouw tikken',
      avgTempo: 'Gem. tempo',
      sound: 'Geluid',
      and: ' en ',
      practiceDone: 'Klaar met oefenen',
      practiceNext: 'Zo meteen de echte game',
    },
    en: {
      title: 'Tap race',
      ready: 'Get ready',
      go: 'Tap!',
      done: 'Done',
      tap: 'TAP!',
      waiting: 'Waiting for the screen…',
      soon: 'Tap in a moment',
      locked: 'Not yet: wait for 3-2-1',
      lockedDone: 'Done: look at the screen',
      results: 'The results are coming',
      taps: 'Taps',
      place: 'Place',
      tempo: 'Tempo',
      placeOf: '{place} of {n}',
      perSecond: '{n} taps per second',
      standings: 'Final standings',
      ofPlayers: ['of {n} player', 'of {n} players'],
      wonBy: 'Won by {name}',
      youWon: 'You win!',
      sharedWin: 'Shared first place',
      yourTaps: 'Your taps',
      avgTempo: 'Avg. tempo',
      sound: 'Sound',
      and: ' and ',
      practiceDone: 'Practice done',
      practiceNext: 'The real game starts soon',
    },
    fr: {
      title: 'Course au tap',
      ready: 'Préparez-vous',
      go: 'Tapez !',
      done: 'Terminé',
      tap: 'TAP !',
      waiting: "En attente de l'écran…",
      soon: 'Bientôt à vous',
      locked: 'Pas encore : attendez 3-2-1',
      lockedDone: "Terminé : regardez l'écran",
      results: 'Les résultats arrivent',
      taps: 'Taps',
      place: 'Place',
      tempo: 'Rythme',
      placeOf: '{place} sur {n}',
      perSecond: '{n} taps par seconde',
      standings: 'Classement final',
      ofPlayers: ['sur {n} joueur', 'sur {n} joueurs'],
      wonBy: 'Gagné par {name}',
      youWon: 'Vous gagnez !',
      sharedWin: 'Première place partagée',
      yourTaps: 'Vos taps',
      avgTempo: 'Rythme moyen',
      sound: 'Son',
      and: ' et ',
      practiceDone: 'Essai terminé',
      practiceNext: 'Le vrai jeu commence bientôt',
    },
    es: {
      title: 'Carrera de toques',
      ready: 'Prepárate',
      go: '¡Toca!',
      done: 'Terminado',
      tap: '¡TOCA!',
      waiting: 'Esperando la pantalla…',
      soon: 'Toca en un momento',
      locked: 'Todavía no: espera el 3-2-1',
      lockedDone: 'Terminado: mira la pantalla',
      results: 'Ya llegan los resultados',
      taps: 'Toques',
      place: 'Puesto',
      tempo: 'Ritmo',
      placeOf: '{place} de {n}',
      perSecond: '{n} toques por segundo',
      standings: 'Clasificación final',
      ofPlayers: ['de {n} jugador', 'de {n} jugadores'],
      wonBy: 'Ganado por {name}',
      youWon: '¡Ganas tú!',
      sharedWin: 'Primer puesto compartido',
      yourTaps: 'Tus toques',
      avgTempo: 'Ritmo medio',
      sound: 'Sonido',
      and: ' y ',
      practiceDone: 'Práctica terminada',
      practiceNext: 'Enseguida empieza el juego de verdad',
    },
  }

  var TROPHY =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/><path d="M12 14v4M8 21h8M9.5 18h5"/></svg>'

  var locale = 'nl'
  var text = TEXT.nl
  var me = null
  var phase = 'waiting' // waiting · countdown · playing · finished
  var count = null
  var dur = 10
  var of = 0
  var localTaps = 0 // meteen bij elke tik
  var serverTaps = 0 // wat het scherm telde
  var rank = null
  var tapTimes = [] // tijdstippen van de tikken (tempo en de grens van 30 per seconde)
  var serverSamples = [] // { at, taps }: het aantal van het scherm, voor het tempo na herladen
  var soundOn = false
  var finalShown = false
  var practice = false // #279: de oefenronde, die niet telt
  var tempoTimer = null
  var hintTimer = null

  var $ = function (id) {
    return document.getElementById(id)
  }
  var tap = $('tap')

  function plural(forms, n, values) {
    return kit.plural(locale, forms, n, values)
  }

  // --- Weergave ---

  /** Het grote cijfer of woord in het vlak; een nieuw element start de animatie opnieuw */
  function setBig(value, kind, animation) {
    var old = $('tap-big')
    var next = old.cloneNode(false)
    next.className = (kind === 'label' ? 'tap-label' : 'tap-count') + ' display' + (animation ? ' is-' + animation : '')
    next.textContent = value
    old.replaceWith(next)
  }

  function renderPhase(previous) {
    var playing = phase === 'playing'
    tap.disabled = !playing
    $('lock').hidden = playing
    if (playing) hideHint()

    $('phase').textContent =
      phase === 'playing'
        ? text.go
        : phase === 'finished'
          ? practice
            ? text.practiceDone
            : text.done
          : text.ready

    if (phase === 'countdown') {
      setBig(String(count), 'count', 'zoom')
      $('tap-hint').textContent = text.soon
      tap.setAttribute('aria-label', text.ready + ': ' + count)
    } else if (playing) {
      if (previous !== 'playing') {
        setBig(text.tap, 'label', 'slam')
        flash()
        sdk.vibrate([60])
      }
      $('tap-hint').textContent = ''
      tap.setAttribute('aria-label', text.go)
    } else if (phase === 'finished') {
      var after = practice ? text.practiceNext : text.results
      setBig('', 'count')
      $('tap-hint').textContent = after
      tap.setAttribute('aria-label', after)
    } else {
      setBig('', 'count')
      $('tap-hint').textContent = text.waiting
      tap.setAttribute('aria-label', text.waiting)
    }

    clearInterval(tempoTimer)
    tempoTimer = playing ? setInterval(renderStats, 250) : null
  }

  function renderTime(left) {
    var chip = $('time')
    chip.hidden = phase !== 'playing' || typeof left !== 'number'
    if (chip.hidden) return
    chip.textContent = left + ' s'
    chip.classList.toggle('is-ending', left <= 3)
  }

  /** Tikken per seconde over de laatste 2 s: de eigen tikken, of (na herladen) wat het scherm telde */
  function tempo() {
    var now = Date.now()
    tapTimes = tapTimes.filter(function (at) {
      return now - at < TEMPO_WINDOW_MS
    })
    serverSamples = serverSamples.filter(function (sample) {
      return now - sample.at < TEMPO_WINDOW_MS
    })
    var fromServer = serverSamples.length
      ? serverTaps - serverSamples[0].taps
      : 0
    return Math.max(tapTimes.length, fromServer) / (TEMPO_WINDOW_MS / 1000)
  }

  function renderStats() {
    var taps = Math.max(localTaps, serverTaps)
    $('taps').textContent = taps
    var place = $('place')
    if (taps > 0 && rank && of) {
      place.innerHTML = ''
      place.appendChild(document.createTextNode(kit.ordinal(locale, rank)))
      var small = document.createElement('small')
      small.textContent = ' /' + of
      place.appendChild(small)
      place.setAttribute('aria-label', kit.format(text.placeOf, { place: kit.ordinal(locale, rank), n: of }))
    } else {
      place.textContent = '–'
      place.removeAttribute('aria-label')
    }
    var tempoNode = $('tempo')
    if (phase === 'playing' || taps > 0) {
      var value = tempo()
      tempoNode.innerHTML = ''
      tempoNode.appendChild(document.createTextNode(kit.decimal(locale, value, 1)))
      var unit = document.createElement('small')
      unit.textContent = '/s'
      tempoNode.appendChild(unit)
      tempoNode.setAttribute('aria-label', kit.format(text.perSecond, { n: kit.decimal(locale, value, 1) }))
    } else {
      tempoNode.textContent = '–'
    }
  }

  // --- Reactie op een tik: indrukken, rimpel vanaf de vinger, +1 (niet bij minder beweging) ---

  function animate(node, frames, options, done) {
    if (!node.animate) return done && done()
    var animation = node.animate(frames, options)
    if (done) animation.onfinish = done
  }

  function feedback(event) {
    if (kit.reducedMotion()) return
    animate(
      tap,
      [{ transform: 'scale(1)' }, { transform: 'scale(0.95)', offset: 0.4 }, { transform: 'scale(1)' }],
      { duration: 140, easing: 'ease-out' },
    )
    var box = tap.getBoundingClientRect()
    var x = event && event.clientX ? event.clientX - box.left : box.width / 2
    var y = event && event.clientY ? event.clientY - box.top : box.height / 2

    var ripples = tap.querySelectorAll('.tap-ripple')
    if (ripples.length >= 4) ripples[0].remove()
    var ripple = document.createElement('span')
    ripple.className = 'tap-ripple'
    ripple.style.left = x + 'px'
    ripple.style.top = y + 'px'
    tap.appendChild(ripple)
    animate(
      ripple,
      [
        { transform: 'scale(0)', opacity: 0.35 },
        { transform: 'scale(4)', opacity: 0 },
      ],
      { duration: 520, easing: 'ease-out' },
      function () {
        ripple.remove()
      },
    )

    var plus = document.createElement('span')
    plus.className = 'tap-plus display'
    plus.textContent = '+1'
    plus.style.left = x + 'px'
    plus.style.top = y + 'px'
    tap.appendChild(plus)
    animate(
      plus,
      [
        { transform: 'translateY(0) scale(0.8)', opacity: 1 },
        { transform: 'translateY(-96px) scale(1.15)', opacity: 0 },
      ],
      { duration: 650, easing: 'ease-out' },
      function () {
        plus.remove()
      },
    )
  }

  function flash() {
    if (kit.reducedMotion()) return
    var node = document.createElement('span')
    node.className = 'tap-flash'
    tap.appendChild(node)
    setTimeout(function () {
      node.remove()
    }, 500)
  }

  function onTap(event) {
    if (phase !== 'playing') return
    if (event && event.pointerType === 'mouse' && event.button !== 0) return
    var now = Date.now()
    var lastSecond = tapTimes.filter(function (at) {
      return now - at < 1000
    }).length
    if (lastSecond >= MAX_TAPS_PER_SECOND) return // telt bij de app toch niet
    sdk.input('TAP', 1)
    sdk.vibrate([15])
    if (soundOn) kit.sound.click()
    localTaps++
    tapTimes.push(now)
    feedback(event)
    renderStats()
  }

  // --- Op slot: schudden en zeggen waarop je wacht ---

  function hideHint() {
    clearTimeout(hintTimer)
    $('lock-hint').hidden = true
  }

  function nudge() {
    sdk.vibrate([15])
    if (!kit.reducedMotion()) {
      tap.classList.remove('is-shaking')
      void tap.offsetWidth
      tap.classList.add('is-shaking')
    }
    // Een nieuw element: de pil popt bij elke tik opnieuw
    var old = $('lock-hint')
    var hint = old.cloneNode(false)
    hint.textContent = phase === 'finished' ? text.lockedDone : phase === 'countdown' ? text.locked : text.waiting
    hint.hidden = false
    old.replaceWith(hint)
    clearTimeout(hintTimer)
    hintTimer = setTimeout(hideHint, HINT_MS)
  }

  // --- Eindkaart (zoals GameFinalCard) ---

  function el(tag, className, content) {
    var node = document.createElement(tag)
    if (className) node.className = className
    if (content != null) node.textContent = content
    return node
  }

  function stat(label, value, unit) {
    var box = el('div', 'stat')
    box.appendChild(el('dt', 'overline', label))
    var dd = el('dd', 'display', value)
    if (unit) dd.appendChild(el('small', null, unit))
    box.appendChild(dd)
    return box
  }

  function showFinal(final) {
    var mine = final.filter(function (entry) {
      return entry.uid === me
    })[0]
    if (!mine || finalShown) return
    finalShown = true
    var winners = final.filter(function (entry) {
      return entry.rank === 1
    })

    var card = $('final')
    card.textContent = ''
    var hero = el('section', 'final-hero')
    hero.setAttribute('aria-label', text.standings)
    hero.appendChild(el('h2', 'overline', text.standings + ' · ' + text.title))
    hero.appendChild(el('span', 'final-place display', kit.ordinal(locale, mine.rank)))
    hero.appendChild(el('span', 'final-of', plural(text.ofPlayers, final.length)))
    var line =
      mine.rank !== 1
        ? kit.format(text.wonBy, {
            name: winners
              .map(function (entry) {
                return entry.name
              })
              .join(text.and),
          })
        : winners.length > 1
          ? text.sharedWin
          : text.youWon
    var winner = el('span', 'final-winner')
    winner.innerHTML = TROPHY
    winner.appendChild(document.createTextNode(line))
    hero.appendChild(winner)
    card.appendChild(hero)

    var stats = el('dl', 'stats')
    stats.appendChild(stat(text.yourTaps, String(mine.score)))
    stats.appendChild(stat(text.avgTempo, kit.decimal(locale, mine.score / (dur || 10), 1), '/s'))
    card.appendChild(stats)

    $('play').hidden = true
    $('time').hidden = true
    card.hidden = false

    var top3 = mine.rank <= 3 && mine.score > 0
    if (top3) kit.confetti(hero, 36)
    sdk.vibrate(mine.rank === 1 ? [80, 60, 80, 60, 240] : top3 ? [60, 40, 60] : [40])
  }

  // --- Berichten van de app ---

  sdk.on('init', function (data) {
    me = data.uid
    practice = data.practice === true
    locale = kit.pickLocale(data.locale)
    text = TEXT[locale]
    document.documentElement.lang = locale
    kit.applyBranding(data.branding)
    $('name').textContent = data.name || ''
    $('label-taps').textContent = text.taps
    $('label-place').textContent = text.place
    $('label-tempo').textContent = text.tempo
    $('sound').setAttribute('aria-label', text.sound)
    renderPhase(null)
    renderStats()
  })

  sdk.on('playerView', function (view) {
    var data = (view && view.data) || {}
    if (typeof data.dur === 'number') dur = data.dur
    if (typeof data.of === 'number') of = data.of
    var mine = data.s && me ? data.s[me] : null
    if (mine) {
      serverTaps = mine[0]
      rank = mine[1]
      if (data.phase === 'playing') serverSamples.push({ at: Date.now(), taps: serverTaps })
    }

    var previous = phase
    if (data.phase && (data.phase !== phase || (data.phase === 'countdown' && data.count !== count))) {
      phase = data.phase
      count = data.count
      renderPhase(previous)
    }
    renderTime(data.left)
    renderStats()
    if (data.final) showFinal(data.final)
  })

  sdk.on('end', function () {
    clearInterval(tempoTimer)
    hideHint()
  })

  tap.addEventListener('pointerdown', onTap)
  // Met het toetsenbord (Enter, spatie) telt de klik; een klik na een vinger telde al bij pointerdown
  tap.addEventListener('click', function (event) {
    if (event.detail === 0) onTap(null)
  })
  $('lock').addEventListener('pointerdown', function (event) {
    event.preventDefault()
    nudge()
  })
  $('sound').addEventListener('click', function () {
    soundOn = !soundOn
    if (soundOn) kit.sound.enable() // in de tik: zo mag de gsm geluid maken
    this.setAttribute('aria-pressed', String(soundOn))
  })
  document.addEventListener('contextmenu', function (event) {
    event.preventDefault()
  })

  renderPhase(null)
  sdk.ready()
})()
