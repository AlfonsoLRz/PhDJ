// A fake companion for UI tests. Nothing here reaches the PC: no app is launched and no setting changes.
// DECK_UI points to the built dashboard. The default is the published one.
const fs = require('node:fs')
const path = require('node:path')
const playwright = require('../frontend/node_modules/playwright')
const ui = process.env.DECK_UI || path.join(__dirname, '../backend/wwwroot')
const base = 'http://deck.test:5180'
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' }
const hours = (n) => new Date(Date.now() + n * 3600000).toISOString()

const names = ['Command Prompt', 'Code', 'Microsoft Edge', 'Zotero', 'Word', 'Blender', 'Photoshop', 'Acrobat']
const apps = names.map((name, i) => ({ id: 'app' + i, name, icon: 'app' + i, title: '', active: false, target: 'exe' + i }))
const win = (n, title, active = false) => ({ id: 'win-' + title, name: names[n].toLowerCase(), icon: 'exe' + n, title, active })
const mail = ['Ada Lovelace', 'Alex Kim', 'Jess Moreno', 'IEEE VIS', 'Library', 'Sam Ortiz', 'Overleaf', 'Grants office'].map((sender, i) => ({
  id: 'mail' + i, sender, subject: ['Draft of section 3, comments inside', 'Point cloud dataset', 'Lunch on Thursday?', 'Your review is due soon', 'A book you requested is available', 'GPU queue', 'Project shared with you', 'Call for proposals'][i],
  time: Date.now() - i * 3900000, unread: i % 3 === 0,
}))
const events = ['Weekly research group meeting with visiting scholars', 'Seminar', 'Review manuscript revisions', 'Dentist', 'Thesis committee', 'Conference deadline'].map((title, i) => ({ id: 'event' + i, title, start: i === 5 ? hours(200).slice(0, 10) : hours(1 + i * 20) }))

const tasks = ['Answer reviewer 2', 'Render the new point cloud figure', 'Book the train to the conference', 'Send the camera-ready version'].map((text, i) => ({ id: 'task' + i, text, left: i === 3 ? 22 : null }))

const defaults = () => ({
  apps,
  state: {
    desktop: 1, desktopCount: 3, favorites: ['app0', 'app1', 'app2', 'app3', 'app6'], volume: 40, muted: false, output: 'Headphones', headphones: true, playing: true, song: 'Te Perdí', artist: 'Andy Rivera', artwork: null,
    tasks: tasks.map((t) => ({ ...t })),
    windows: [win(1, 'Deck.tsx', true), win(2, 'Inbox - Edge'), win(2, 'arXiv - Edge'), win(4, 'Paper.docx')],
  },
  research: { status: 'linked', mail, events: events.slice(0, 3), mailError: false, calendarError: false },
  system: { cpu: 17, gpu: 5, memory: 51, used: 32.4, total: 63.7 },
  forecast: null,
})

async function open({ browser = 'msedge', width = 1024, height = 690, data = {}, storage = {}, css, offline = false, scale = 1 } = {}) {
  const engine = browser === 'webkit' ? await playwright.webkit.launch() : await playwright.chromium.launch({ channel: browser })
  const context = await engine.newContext({ viewport: { width, height }, hasTouch: true, deviceScaleFactor: scale, locale: 'en-GB' })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  const world = { ...defaults(), ...data, acts: [], saved: [], errors: [] }
  world.state = { ...defaults().state, ...data.state }
  page.on('pageerror', (e) => world.errors.push(e.message))
  const sockets = new Set()
  world.push = (change = {}) => {
    Object.assign(world.state, change)
    for (const ws of sockets) ws.send(JSON.stringify({ type: 1, target: 'state', arguments: [world.locked ? { locked: true } : world.state] }) + '\x1e')
  }
  await page.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const json = (body) => route.fulfill({ json: body })
    if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue()
    if (url.hostname === 'api.open-meteo.com' && world.forecast) return json(world.forecast)
    if (url.hostname !== 'deck.test') return route.abort()
    if (world.stopped && /^\/(api|hub)/.test(url.pathname)) return route.abort()
    if (world.locked && url.pathname.startsWith('/api/')) return route.fulfill({ status: 423 })
    if (url.pathname === '/api/apps') return offline ? route.abort() : json(world.apps)
    if (url.pathname === '/hub/deck/negotiate') return json({ connectionId: 'x', negotiateVersion: 0, availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text'] }] })
    if (url.pathname === '/api/research') return json(world.research)
    if (url.pathname === '/api/system') return json(world.system)
    if (url.pathname === '/api/favorites') {
      world.saved.push(request.postDataJSON())
      await route.fulfill({ status: 200 })
      return world.push({ favorites: request.postDataJSON() })
    }
    if (url.pathname.startsWith('/admin/tasks')) {
      const id = url.pathname.split('/')[3]
      const list = world.state.tasks
      await route.fulfill({ status: 200 })
      return world.push({ tasks: id ? list.filter((t) => t.id !== id) : [...list, { id: 'task' + Date.now(), text: request.postDataJSON().text, left: null }] })
    }
    if (url.pathname === '/admin/stop') {
      await route.fulfill({ status: 200 })
      world.stopped = true
      for (const ws of sockets) ws.close()
      return
    }
    if (url.pathname.startsWith('/api/icons/')) {
      const icon = world.icon?.(url.pathname.split('/').pop())
      return icon ? route.fulfill({ body: icon, contentType: 'image/png' }) : route.fulfill({ status: 404 })
    }
    const file = path.join(ui, url.pathname === '/' ? 'index.html' : url.pathname)
    if (!fs.existsSync(file)) return route.fulfill({ status: 404 })
    let body = fs.readFileSync(file)
    if (css && file.endsWith('.css')) body = css(body.toString())
    return route.fulfill({ body, contentType: types[path.extname(file)] })
  })
  await page.routeWebSocket('**/hub/deck*', (ws) => {
    ws.onMessage((raw) => {
      for (const part of String(raw).split('\x1e').filter(Boolean)) {
        const message = JSON.parse(part)
        if (message.protocol) {
          ws.send('{}\x1e')
          sockets.add(ws)
          world.push()
        } else if (message.type === 1) {
          const [command, id, value] = message.arguments
          if (world.locked) {
            ws.send(JSON.stringify({ type: 3, invocationId: message.invocationId, result: 'Your PC is locked' }) + '\x1e')
            continue
          }
          world.acts.push(id ? [command, id] : value ? [command, value] : [command])
          if (command === 'task') world.push({ tasks: world.state.tasks.map((t) => (t.id === id ? { ...t, left: value ? 30 : null } : t)) })
          if (command === 'desktop') world.push({ desktop: value })
          if (command === 'volume') world.push({ volume: value })
          if (command === 'mute') world.push({ muted: !world.state.muted })
          ws.send(JSON.stringify({ type: 3, invocationId: message.invocationId, result: null }) + '\x1e')
        }
      }
    })
    ws.onClose(() => sockets.delete(ws))
  })
  await page.addInitScript((values) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
  }, storage)
  world.prepare?.(page)
  await page.goto(base)
  if (!offline) await page.locator('main[data-online=true]').waitFor()
  await page.evaluate(() => document.fonts.ready)
  return { page, context, world, close: () => engine.close() }
}

const city = { name: 'Jaén', country: 'Spain', latitude: 37.77, longitude: -3.79 }
function forecast() {
  const pad = (n) => String(n).padStart(2, '0')
  const time = Array.from({ length: 48 }, (_, i) => `2027-01-0${1 + Math.floor(i / 24)}T${pad(i % 24)}:00`)
  const code = (i) => [0, 1, 3, 61, 0, 2][i % 6]
  return {
    current: { time: '2027-01-01T13:15', temperature_2m: 14.2, weather_code: 1, is_day: 1 },
    hourly: { time, temperature_2m: time.map((_, i) => 9 + 6 * Math.sin(((i % 24) - 8) / 4)), weather_code: time.map((_, i) => code(i)), is_day: time.map((_, i) => +(i % 24 > 7 && i % 24 < 19)) },
  }
}
module.exports = { open, base, apps, events, mail, win, city, forecast }
