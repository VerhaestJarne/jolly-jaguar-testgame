// Gedeeld door het scherm en de gsm: de taal, de kleuren van de organisatie, plaatsen (2e, 2nd),
// geluid en confetti. Alles zonder iets van een ander domein: de CSP van het platform laat dat niet toe.
;(function () {
  'use strict'

  var LOCALES = ['nl', 'en', 'fr', 'es']
  var DEFAULT_BRAND = '#2447d8'
  var WHITE = [255, 255, 255]
  var INK = [21, 23, 28] // --color-ink
  var GROUND = [243, 242, 238] // --color-ground

  // --- Taal ---

  /** 'nl-BE' → 'nl'; een taal die de game niet kent, valt terug op nl. */
  function pickLocale(locale) {
    var base = String(locale || '')
      .toLowerCase()
      .split(/[-_]/)[0]
    return LOCALES.indexOf(base) >= 0 ? base : 'nl'
  }

  /** 'nog {s} s' + { s: 7 } → 'nog 7 s' */
  function format(template, values) {
    return String(template).replace(/\{(\w+)\}/g, function (match, key) {
      return values && key in values ? values[key] : match
    })
  }

  /** forms = ['{n} tik', '{n} tikken']; in het Frans is 0 ook enkelvoud. */
  function plural(locale, forms, n, values) {
    var one = n === 1 || (locale === 'fr' && n === 0)
    var all = { n: n }
    for (var key in values) all[key] = values[key]
    return format(one ? forms[0] : forms[1], all)
  }

  /** De plaats als rangtelwoord: 2e, 2nd, 2e (1er), 2.º */
  function ordinal(locale, n) {
    if (locale === 'en') {
      var tens = n % 100
      var suffix =
        tens >= 11 && tens <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'
      return n + suffix
    }
    if (locale === 'fr') return n === 1 ? '1er' : n + 'e'
    if (locale === 'es') return n + '.º'
    return n + 'e'
  }

  /** 4.25 → '4,3' (nl) of '4.3' (en) */
  function decimal(locale, value, digits) {
    try {
      return new Intl.NumberFormat(locale, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(value)
    } catch (error) {
      return value.toFixed(digits)
    }
  }

  // --- Kleuren van de organisatie ---

  /** Een CSS-kleur als [r, g, b], of null als de browser ze niet als rgb kan geven. */
  function toRgb(color) {
    var probe = document.createElement('span')
    probe.style.color = color
    if (!probe.style.color) return null
    probe.style.display = 'none'
    document.body.appendChild(probe)
    var value = getComputedStyle(probe).color
    probe.remove()
    var match = value.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/)
    return match ? [+match[1], +match[2], +match[3]] : null
  }

  function luminance(rgb) {
    var channel = rgb.map(function (value) {
      value /= 255
      return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)
    })
    return 0.2126 * channel[0] + 0.7152 * channel[1] + 0.0722 * channel[2]
  }

  /** Contrast volgens WCAG: 1 (geen) tot 21 (zwart op wit) */
  function contrast(a, b) {
    var la = luminance(a)
    var lb = luminance(b)
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
  }

  /**
   * De kleuren uit init.branding op :root: --color-brand en --color-on-brand (leeg = #2447d8 / wit).
   * Strong en tint rekent style.css zelf uit (color-mix), zoals main.css van het platform.
   * Een lichte merkkleur (bv. geel) krijgt inkt als tekstkleur, en --color-brand-text (de merkkleur
   * als tekst op de grond) wordt dan donkerder, zodat alles leesbaar blijft.
   */
  function applyBranding(branding) {
    var root = document.documentElement.style
    var brand = ((branding && branding.brand) || '').trim()
    var rgb = brand ? toRgb(brand) : null
    if (!brand || (!rgb && !CSS.supports('color', brand))) {
      brand = DEFAULT_BRAND
      rgb = toRgb(brand)
    }
    root.setProperty('--color-brand', brand)

    var onBrand = ((branding && branding.onBrand) || '').trim()
    var onRgb = onBrand ? toRgb(onBrand) : null
    if (rgb && (!onRgb || contrast(rgb, onRgb) < 3)) {
      onBrand = contrast(rgb, WHITE) >= contrast(rgb, INK) ? '#ffffff' : 'var(--color-ink)'
    } else if (!onBrand) {
      onBrand = '#ffffff'
    }
    root.setProperty('--color-on-brand', onBrand)

    root.setProperty(
      '--color-brand-text',
      !rgb || contrast(rgb, GROUND) >= 3
        ? 'var(--color-brand)'
        : 'color-mix(in srgb, var(--color-brand) 35%, var(--color-ink))',
    )
  }

  // --- Spelerkleuren (volgorde van binnenkomen), zoals de ingebouwde games ---

  var PLAYER_COLORS = ['blue', 'yellow', 'red', 'green', 'purple', 'orange']

  /** De kleur en de tekstkleur erop voor de n-de speler (0, 1, …) */
  function playerColor(index) {
    var name = PLAYER_COLORS[index % PLAYER_COLORS.length]
    return {
      fill: 'var(--color-game-' + name + ')',
      on: name === 'yellow' ? 'var(--color-ink)' : 'var(--color-on-fill)',
    }
  }

  // --- Beweging ---

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }

  /** Confetti in parent (dat afknipt met overflow: hidden). Niets bij prefers-reduced-motion. */
  function confetti(parent, count) {
    if (reducedMotion()) return
    var layer = document.createElement('div')
    layer.className = 'confetti'
    layer.setAttribute('aria-hidden', 'true')
    for (var i = 0; i < count; i++) {
      var piece = document.createElement('span')
      piece.className = 'confetto'
      piece.style.left = (Math.random() * 100).toFixed(1) + '%'
      piece.style.setProperty('--c', playerColor(i).fill)
      piece.style.setProperty('--r', Math.round(360 + Math.random() * 720) + 'deg')
      piece.style.animationDuration = (2.2 + Math.random() * 1.6).toFixed(2) + 's'
      piece.style.animationDelay = (Math.random() * 0.9).toFixed(2) + 's'
      layer.appendChild(piece)
    }
    parent.appendChild(layer)
    setTimeout(function () {
      layer.remove()
    }, 5000)
  }

  // --- Geluid (Web Audio: geen bestanden nodig) ---
  // Lukt afspelen niet (een laptop zonder tik, of geen Web Audio), dan blijft het stil, zonder fout.

  var audio = null

  function context() {
    if (!audio) {
      var Context = window.AudioContext || window.webkitAudioContext
      if (!Context) return null
      try {
        audio = new Context()
      } catch (error) {
        return null
      }
    }
    if (audio.state === 'suspended') {
      var resumed = audio.resume()
      if (resumed && resumed.catch) resumed.catch(function () {})
    }
    return audio.state === 'closed' ? null : audio
  }

  /** Eén toon: freq in Hz, ms lang, at ms van nu */
  function tone(freq, ms, options) {
    var ctx = context()
    if (!ctx) return
    options = options || {}
    try {
      var start = ctx.currentTime + (options.at || 0) / 1000
      var end = start + ms / 1000
      var osc = ctx.createOscillator()
      var gain = ctx.createGain()
      osc.type = options.type || 'sine'
      osc.frequency.setValueAtTime(freq, start)
      if (options.slideTo) osc.frequency.exponentialRampToValueAtTime(options.slideTo, end)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(options.volume || 0.2, start + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, end)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(end + 0.02)
    } catch (error) {
      // stil
    }
  }

  var sound = {
    /** Maakt de audio klaar (op de gsm: in de tik op de luidsprekerknop) */
    enable: function () {
      context()
    },
    beep: function () {
      tone(660, 180, { type: 'triangle', volume: 0.35 })
    },
    start: function () {
      tone(880, 520, { type: 'triangle', volume: 0.35 })
      tone(1320, 520, { type: 'sine', volume: 0.2 })
    },
    tick: function (high) {
      tone(high ? 1400 : 950, 45, { type: 'square', volume: 0.08 })
    },
    fanfare: function () {
      ;[523, 659, 784].forEach(function (freq, i) {
        tone(freq, 160, { type: 'triangle', volume: 0.3, at: i * 140 })
      })
      ;[523, 659, 784, 1047].forEach(function (freq) {
        tone(freq, 900, { type: 'triangle', volume: 0.18, at: 440 })
      })
    },
    click: function () {
      tone(1800, 40, { type: 'sine', volume: 0.12, slideTo: 900 })
    },
  }

  window.Tikrace = {
    pickLocale: pickLocale,
    format: format,
    plural: plural,
    ordinal: ordinal,
    decimal: decimal,
    applyBranding: applyBranding,
    playerColor: playerColor,
    reducedMotion: reducedMotion,
    confetti: confetti,
    sound: sound,
  }
})()
