/*
 * Game-SDK van het platform, versie 1.
 *
 * Een game draait in een afgeschermde iframe (sandbox="allow-scripts", zonder allow-same-origin) en
 * praat enkel via postMessage met de app. Dit bestand verpakt dat:
 *
 *   JollyJaguar.on('init', data => { ... })    // een bericht van de app
 *   JollyJaguar.ready()                        // na het laden: de app stuurt dan init
 *
 * Scherm (screen.html):   playerView(data, uid?) · ranking(entries, detail) · result(results) · practiceDone()
 * Gsm (controller.html):  input(type, value) · vibrate(pattern)
 *
 * Geen fetch, cookies of localStorage: de iframe en de CSP blokkeren ze.
 * Zie README.md (Instructies voor een lid, deel 7) voor alle berichten.
 */
;(function () {
  'use strict'

  var SDK = 'jolly-jaguar'
  var VERSION = 1
  var handlers = {}

  function send(type, data) {
    window.parent.postMessage(
      { sdk: SDK, version: VERSION, type: type, data: data === undefined ? null : data },
      '*',
    )
  }

  window.addEventListener('message', function (event) {
    if (event.source !== window.parent) return // enkel de app
    var message = event.data
    if (
      !message ||
      message.sdk !== SDK ||
      message.version !== VERSION ||
      typeof message.type !== 'string'
    )
      return
    var list = handlers[message.type] || []
    for (var i = 0; i < list.length; i++) {
      try {
        list[i](message.data)
      } catch (error) {
        console.error('[game-sdk]', error)
      }
    }
  })

  /** Luister naar een bericht van de app (init, input, clock, playerView, end). Geeft een functie om te stoppen. */
  function on(type, handler) {
    ;(handlers[type] = handlers[type] || []).push(handler)
    return function off() {
      handlers[type] = (handlers[type] || []).filter(function (h) {
        return h !== handler
      })
    }
  }

  window.JollyJaguar = {
    version: VERSION,
    on: on,
    send: send,
    /** De game is geladen: de app stuurt daarna init. */
    ready: function () {
      send('ready')
    },

    // --- Scherm (screen.html) ---
    /** De toestand naar de gsm's: zonder uid voor iedereen, met uid enkel voor die speler (max. 16 kB). */
    playerView: function (data, uid) {
      send('playerView', uid ? { uid: uid, data: data } : { data: data })
    },
    /** De eindstand voor de host: [{ uid, name, rank, score }] en een korte uitleg als tekst. */
    ranking: function (entries, detail) {
      send('ranking', { entries: entries, detail: detail || '' })
    },
    /** De uitslag, één keer op het einde: [{ playerUid, playerName, score, details? }]. */
    result: function (results) {
      send('result', { results: results })
    },
    /**
     * De oefenronde is gedaan (enkel met "practice": true in game.json en init.practice === true).
     * Het platform telt dan af (3-2-1) en start de echte game: screen.html laadt opnieuw, met
     * init.practice === false. Een uitslag tijdens de oefenronde telt niet.
     */
    practiceDone: function () {
      send('practiceDone')
    },

    // --- Gsm (controller.html) ---
    /** Invoer naar het scherm; value is een getal, tekst, true/false of null (max. 30 per seconde). */
    input: function (type, value) {
      send('input', { type: type, value: value === undefined ? null : value })
    },
    /** Trillen, bv. [30] of [40, 60, 40] (ms; max. 10 stappen van 1 s). */
    vibrate: function (pattern) {
      send('vibrate', { pattern: pattern })
    },
  }
})()
