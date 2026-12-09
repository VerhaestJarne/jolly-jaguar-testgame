// Een kleine server om Tikrace lokaal te testen, zonder het platform: node dev/serve.mjs
// Dan http://localhost:5180/dev/harness.html (eerst de zip bouwen: dist/ moet bestaan).
// Bestanden in /dist/ krijgen dezelfde headers als bij het platform (game-files.controller.ts):
// de CSP met sandbox allow-scripts, dus een fout tegen de regels zie je hier al in de console.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const port = Number(process.env.PORT) || 5180

// Zoals game-file-rules.ts van het platform
const GAME_FILE_CSP = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  'sandbox allow-scripts',
].join('; ')

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
}

createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname)
  const file = normalize(join(root, path.endsWith('/') ? path + 'index.html' : path))
  if (!file.startsWith(root)) return void response.writeHead(403).end()
  const info = await stat(file).catch(() => null)
  if (!info?.isFile()) return void response.writeHead(404).end('Niet gevonden')
  const headers = {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': 'no-store',
  }
  if (path.startsWith('/dist/')) {
    Object.assign(headers, {
      'Content-Security-Policy': GAME_FILE_CSP,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Access-Control-Allow-Origin': '*',
    })
  }
  response.writeHead(200, headers).end(await readFile(file))
}).listen(port, () => {
  console.log(`Tikrace: http://localhost:${port}/dev/harness.html`)
})
