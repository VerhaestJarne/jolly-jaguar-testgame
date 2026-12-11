// Maakt de schermafbeeldingen voor de README (docs/*.png) met Chrome zonder venster, via de harness.
// Eerst de zip bouwen en de testserver starten (node dev/serve.mjs), dan: node dev/screenshots.mjs
// Elke opname speelt een echte game in de harness (bots tikken) en neemt een foto op een vast moment.
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const CHROME =
  process.env.CHROME ??
  (process.platform === 'win32'
    ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
    : process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : 'google-chrome')
const BASE = process.env.HARNESS ?? 'http://localhost:5180/dev/harness.html'
const PORT = 9333

// Tijdlijn van een game: 3 s aftellen, 10 s tikken, na ± 14 s de eindstand
const SHOTS = [
  { name: 'tv-spelen', query: 'shot=tv&players=6', size: [1920, 1080], at: 9500 },
  { name: 'tv-eindstand', query: 'shot=tv&players=6&topbar=0', size: [1920, 1080], at: 16500 },
  { name: 'gsm-aftellen', query: 'shot=phone&players=6&self=bot', size: [390, 724], at: 1800 },
  { name: 'gsm-spelen', query: 'shot=phone&players=6&self=bot', size: [390, 724], at: 9000 },
  { name: 'gsm-eindstand', query: 'shot=phone&players=6&self=bot', size: [390, 724], at: 15500 },
]

const wait = ms => new Promise(done => setTimeout(done, ms))

async function devtools() {
  for (let i = 0; i < 50; i++) {
    try {
      const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      const page = pages.find(entry => entry.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch {
      // Chrome start nog
    }
    await wait(200)
  }
  throw new Error('Chrome start niet')
}

function client(url) {
  const socket = new WebSocket(url)
  let id = 0
  const pending = new Map()
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data)
    if (message.id && pending.has(message.id)) {
      const { done, fail } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) fail(new Error(message.error.message))
      else done(message.result)
    }
  })
  const ready = new Promise(done => socket.addEventListener('open', done))
  return {
    ready,
    send: (method, params = {}) =>
      new Promise((done, fail) => {
        pending.set(++id, { done, fail })
        socket.send(JSON.stringify({ id, method, params }))
      }),
    close: () => socket.close(),
  }
}

const profile = await mkdtemp(join(tmpdir(), 'tikrace-shots-'))
const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  '--mute-audio',
  '--hide-scrollbars',
  'about:blank',
])
try {
  const cdp = client(await devtools())
  await cdp.ready
  await mkdir(join(root, 'docs'), { recursive: true })
  for (const shot of SHOTS) {
    const [width, height] = shot.size
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: shot.name.startsWith('gsm') ? 2 : 1,
      mobile: false,
    })
    await cdp.send('Page.navigate', { url: `${BASE}?${shot.query}&latency=40&practice=0` })
    await wait(shot.at)
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(root, 'docs', `${shot.name}.png`), Buffer.from(data, 'base64'))
    console.log(`docs/${shot.name}.png`)
  }
  cdp.close()
} finally {
  chrome.kill()
  await wait(500)
  await rm(profile, { recursive: true, force: true }).catch(() => {})
}
