// The real backend on a throwaway data folder: pairing, the Windows lock and the task list.
// Stop PhDJ first. Launches nothing, and never reads or changes your own settings.
// DECK_BUILD points to another backend build folder.
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const root = path.join(__dirname, '..')
const build = process.env.DECK_BUILD || path.join(root, 'backend/bin/Debug/net10.0-windows10.0.19041.0')
const sdk = path.join(root, '.sdk/dotnet.exe')
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-test-'))
const lock = path.join(data, 'locked')
const list = path.join(data, 'tasks.json')
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

function call(route, { method = 'GET', body, cookie = '', pc = false, origin } = {}) {
  const host = pc ? '127.0.0.1:5180' : 'deck.test'
  return new Promise((resolve, reject) => {
    const request = http.request({ hostname: '127.0.0.1', port: pc ? 5180 : 5182, path: route, method, headers: {
      Host: host, Origin: origin || (pc ? 'http://' : 'https://') + host, Cookie: cookie, 'Content-Type': 'application/json',
    } }, (response) => {
      let text = ''
      response.on('data', (d) => (text += d))
      response.on('end', () => resolve({ status: response.statusCode, text, cookie: response.headers['set-cookie']?.[0], json: () => JSON.parse(text) }))
    })
    request.on('error', reject)
    request.end(body === undefined ? undefined : JSON.stringify(body))
  })
}
/** A paired device on the live channel. Node's WebSocket cannot set headers, so this uses long polling. */
async function channel(cookie) {
  const { connectionToken } = (await call('/hub/deck/negotiate?negotiateVersion=1', { method: 'POST', cookie })).json()
  const url = '/hub/deck?id=' + connectionToken
  const inbox = [], results = []
  let open = true
  const send = (message) => new Promise((resolve, reject) => {
    const request = http.request({ hostname: '127.0.0.1', port: 5182, path: url, method: 'POST', headers: { Host: 'deck.test', Origin: 'https://deck.test', Cookie: cookie, 'Content-Type': 'text/plain' } }, (r) => { r.resume(); r.on('end', resolve) })
    request.on('error', reject)
    request.end(JSON.stringify(message) + '\x1e')
  })
  await call(url, { cookie })
  await send({ protocol: 'json', version: 1 })
  const polling = (async () => {
    while (open) {
      const { status, text } = await call(url, { cookie })
      if (status !== 200) return
      for (const part of text.split('\x1e').filter(Boolean)) {
        const m = JSON.parse(part)
        if (m.target === 'state') inbox.push(m.arguments[0])
        if (m.type === 3) results.push(m)
      }
    }
  })().catch(() => {})
  const until = async (test, what) => {
    for (let i = 0; i < 60; i++, await wait(100)) if (inbox.length && test(inbox.at(-1))) return inbox.at(-1)
    throw Error('Timed out: ' + what)
  }
  return {
    until, inbox,
    async act(...args) {
      const count = results.length
      await send({ type: 1, invocationId: String(count), target: 'Act', arguments: args })
      for (let i = 0; i < 60 && results.length === count; i++) await wait(100)
      return results[count]?.result ?? null
    },
    async close() { open = false; await call(url, { method: 'DELETE', cookie }); await polling },
  }
}
let server
async function start() {
  server = spawn(fs.existsSync(sdk) ? sdk : 'dotnet', [path.join(build, 'Deck.dll')], { cwd: path.join(root, 'backend'), stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, DECK_DATA: data, DECK_HOST: 'deck.test', DECK_TEST_LOCK: lock, DECK_WIFI: undefined, DECK_SUBNET: undefined } })
  for (let i = 0; i < 150; i++, await wait(200)) {
    if (server.exitCode !== null) throw Error('The backend stopped')
    if (await call('/api/apps', { pc: true }).then((r) => r.status === 200, () => false)) return
  }
  throw Error('The backend did not start')
}
const stop = () => new Promise((done) => { if (!server || server.exitCode !== null) return done(); server.on('exit', done); server.kill() })

;(async () => {
  if (await call('/api/apps', { pc: true }).then(() => true, () => false)) throw Error('Stop PhDJ first: scripts/stop-local.ps1')
  await start()
  try {
    // Pairing needs the code and an approval on the PC.
    assert.equal((await call('/api/apps')).status, 401)
    const { code } = (await call('/admin/code', { method: 'POST', pc: true })).json()
    const paired = await call('/api/pair', { method: 'POST', body: { code } })
    assert.match(paired.cookie, /max-age=7776000/i, 'the device stays paired for 90 days')
    const cookie = paired.cookie.split(';')[0]
    assert.equal((await call('/api/state', { cookie })).status, 401)
    assert.equal((await call('/admin/approve', { method: 'POST', pc: true, body: { code: paired.json().number } })).status, 200)
    assert.equal((await call('/api/state', { cookie })).status, 200, 'an unlocked PC answers')
    console.log('pairing passed')

    // Only the PC writes tasks. Any paired device ticks them.
    const add = (text, options) => call('/admin/tasks', { method: 'POST', body: { text }, ...options })
    assert.equal((await add('From the tablet', { cookie })).status, 401)
    assert.equal((await add('Cross-site', { pc: true, origin: 'https://example.com' })).status, 403)
    assert.equal((await add('   ', { pc: true })).status, 400)
    assert.equal((await add('x'.repeat(201), { pc: true })).status, 400)
    assert.equal((await add(' First ', { pc: true })).status, 200)
    assert.equal((await add('Second', { pc: true })).status, 200)
    let tablet = await channel(cookie)
    const { tasks: [first, second] } = await tablet.until((s) => s.tasks?.length === 2, 'two tasks')
    assert.deepEqual([first.text, first.left, second.text], ['First', null, 'Second'])
    await tablet.act('task', first.id, 1)
    await tablet.until((s) => s.tasks[0].left === 30, 'ticked')
    await tablet.act('task', first.id, 0)
    await tablet.until((s) => s.tasks[0].left === null, 'ticked by accident')
    await tablet.act('task', first.id, 1)
    assert.equal(await tablet.act('task', 'nothing', 1), 'That task is gone')

    // Windows locked: nothing leaves, nothing runs. The PC itself is not affected.
    fs.writeFileSync(lock, '')
    assert.deepEqual(await tablet.until((s) => s.locked, 'the lock'), { locked: true })
    for (const route of ['/api/apps', '/api/state', '/api/research', '/api/system', '/api/icons/x', '/api/artwork/x']) assert.equal((await call(route, { cookie })).status, 423, route)
    assert.equal((await call('/api/favorites', { method: 'PUT', body: [], cookie })).status, 423)
    for (const command of ['task', 'launch', 'volume', 'mute', 'playpause', 'desktop', 'mail']) assert.equal(await tablet.act(command, second.id, 1), 'Your PC is locked', command)
    assert.equal((await call('/api/state', { pc: true })).json().tasks[1].left, null, 'a locked tablet changes nothing')
    const late = await channel(cookie)
    await late.until((s) => s.locked, 'connecting while locked')
    assert(late.inbox.every((s) => Object.keys(s).join() === 'locked'))
    await late.close()
    fs.unlinkSync(lock)
    await tablet.until((s) => s.tasks?.length === 2, 'the unlock')
    await tablet.close()
    console.log('Windows lock passed')

    // A ticked task goes half an hour later, also if the PC was off meanwhile. One ticked a moment less ago stays.
    const age = async (minutes) => {
      await stop()
      const saved = JSON.parse(fs.readFileSync(list))
      saved[0].Done = new Date(Date.now() - minutes * 60000).toISOString()
      fs.writeFileSync(list, JSON.stringify(saved))
      await start()
      return (await call('/api/state', { cookie })).json().tasks.map((t) => [t.text, t.left])
    }
    assert.deepEqual(await age(28.5), [['First', 2], ['Second', null]], 'pairing and tasks survive a restart')
    assert.deepEqual(await age(30.1), [['Second', null]])
    assert.equal(JSON.parse(fs.readFileSync(list)).length, 1)
    assert.equal((await call('/admin/tasks/' + second.id, { method: 'DELETE', cookie })).status, 401)
    assert.equal((await call('/admin/tasks/' + second.id, { method: 'DELETE', pc: true })).status, 200)
    assert.deepEqual((await call('/api/state', { pc: true })).json().tasks, [])
    console.log('tasks passed')

    // Only the PC can stop it, and it says so with its exit code.
    assert.equal((await call('/admin/stop', { method: 'POST', cookie })).status, 401)
    assert.equal((await call('/admin/stop', { method: 'POST', pc: true, origin: 'https://example.com' })).status, 403)
    const last = await channel(cookie)
    await last.until((s) => s.tasks, 'a connected device')
    const ended = new Promise((done) => server.on('exit', done)), from = Date.now()
    assert.equal((await call('/admin/stop', { method: 'POST', pc: true })).status, 200)
    assert.equal(await ended, 86)
    assert(Date.now() - from < 5000, 'stops promptly with a device connected')
    console.log('stop passed')
  } finally {
    await stop()
    fs.rmSync(data, { recursive: true, force: true })
  }
})().catch((e) => { console.error(e); process.exitCode = 1 })
