// Tikrace op de gsm: één grote knop. Elke tik gaat als input naar het scherm (TAP), de gsm trilt
// kort (vibrate). Wat de gsm toont, komt uit de playerView van het scherm.
;(function () {
  'use strict'
  var sdk = window.JollyJaguar
  var TEXT = {
    nl: { wait: 'Wacht…', tap: 'TIK!', done: 'Gedaan', place: 'Je werd {rank}e' },
    en: { wait: 'Wait…', tap: 'TAP!', done: 'Done', place: 'You came {rank}' },
  }
  var text = TEXT.nl
  var me = null
  var button = document.getElementById('tap')

  function setPhase(phase) {
    button.disabled = phase !== 'playing'
    button.textContent = phase === 'playing' ? text.tap : phase === 'finished' ? text.done : text.wait
  }

  sdk.on('init', function (data) {
    me = data.uid
    text = TEXT[data.locale === 'en' ? 'en' : 'nl']
    document.getElementById('name').textContent = data.name
    if (data.branding && data.branding.brand) {
      document.documentElement.style.setProperty('--brand', data.branding.brand)
      document.documentElement.style.setProperty('--on-brand', data.branding.onBrand || '#fff')
    }
    setPhase('countdown')
  })

  sdk.on('playerView', function (view) {
    var data = view.data || {}
    if (typeof data.taps === 'number') document.getElementById('taps').textContent = data.taps
    if (data.phase) setPhase(data.phase)
    if (data.final) {
      var mine = data.final.filter(function (entry) {
        return entry.uid === me
      })[0]
      if (mine) {
        document.getElementById('final').textContent = text.place.replace('{rank}', mine.rank)
        sdk.vibrate(mine.rank === 1 ? [80, 60, 80] : [40])
      }
    }
  })

  button.addEventListener('pointerdown', function () {
    if (button.disabled) return
    sdk.input('TAP', 1)
    sdk.vibrate([15])
  })

  sdk.ready()
})()
