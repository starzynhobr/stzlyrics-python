// node scripts/film.mjs <out.mp4> [lang] [from] [seconds] : renders frontend/film.html frame by frame (needs Chrome, ffmpeg and `npm run dev:web`)
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [out, lang = 'pt', from = '0', seconds = '15'] = process.argv.slice(2)
const FPS = 60
const port = 9400 + Math.floor(Math.random() * 400)
const chrome = spawn(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'film-'))}`, '--window-size=1920,1080',
  '--hide-scrollbars', '--force-device-scale-factor=1', '--run-all-compositor-stages-before-draw', 'about:blank'], { stdio: 'ignore' })
let page
while (!page) {
  await new Promise((r) => setTimeout(r, 200))
  page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page'), () => null)
}
const socket = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => (socket.onopen = r))
let id = 0
const calls = new Map()
const events = new Map()
socket.onmessage = ({ data }) => {
  const m = JSON.parse(data)
  if (m.id) { calls.get(m.id)(m.result ?? m); calls.delete(m.id) } else { events.get(m.method)?.(m.params); events.delete(m.method) }
}
const send = (method, params = {}) => new Promise((r) => { calls.set(++id, r); socket.send(JSON.stringify({ id, method, params })) })
const once = (name) => new Promise((r) => events.set(name, r))
const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value

await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
await send('Page.navigate', { url: `http://localhost:1427/film.html?wait&lang=${lang}&at=${from}` })
while (!(await run("typeof start === 'function' && document.title"))) await new Promise((r) => setTimeout(r, 200))
console.log(await run('document.title'))

const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
const advance = async (ms) => {
  const spent = once('Emulation.virtualTimeBudgetExpired')
  await send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: ms })
  await spent
}
await send('Emulation.setVirtualTimePolicy', { policy: 'pause' })
await run('start()')
const began = Date.now()
const frames = Math.round(seconds * FPS)
for (let i = 0; i < frames; i++) {
  await advance(1000 / FPS)
  const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 96, optimizeForSpeed: true })
  if (!ffmpeg.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ffmpeg.stdin.once('drain', r))
}
ffmpeg.stdin.end()
await new Promise((r) => ffmpeg.on('close', r))
console.log(`${frames} frames in ${((Date.now() - began) / 1000).toFixed(0)} s`)
socket.close()
chrome.kill()
