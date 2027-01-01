// Direct editing, pinned apps and opening items, against a fake companion. Run: node tests/layout.cjs [msedge|webkit]
// Edge uses real touch events. WebKit, the closest thing to the iPad, uses the mouse.
const assert = require('node:assert/strict')
const { open, events } = require('./mock.cjs')
const only = process.argv[2]
const key = 'desk.layout.v2'

async function scenario(browser) {
  const start = { agenda: { x: 0, y: 0, w: 7, h: 4 }, inbox: { x: 7, y: 0, w: 5, h: 4 }, weather: { x: 0, y: 4, w: 4, h: 2 }, system: { x: 4, y: 4, w: 3, h: 2 }, focus: { x: 7, y: 4, w: 5, h: 2 } }
  const { page, context, world, close } = await open({ browser, storage: { focusMinutes: '37', [key]: { landscape: start } } })
  try {
    const touch = browser === 'msedge'
    const cdp = touch && (await context.newCDPSession(page))
    const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    const down = (x, y) => (touch ? send('touchStart', x, y) : page.mouse.move(x, y).then(() => page.mouse.down()))
    const go = (x, y) => (touch ? send('touchMove', x, y) : page.mouse.move(x, y))
    const up = () => (touch ? send('touchEnd') : page.mouse.up())
    const settle = () => page.waitForTimeout(320)
    const cell = (name) => page.locator(`[data-widget=${name}]`)
    const center = async (locator) => { const b = await locator.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
    const layout = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null')?.landscape, key)
    const tap = async (name) => { const l = page.getByRole('button', { name, exact: true }); await (touch ? l.tap() : l.click()) }
    const drag = async (from, dx, dy, hold = 0) => {
      await down(...from)
      if (hold) await page.waitForTimeout(hold)
      for (let i = 1; i <= 6; i++) await go(from[0] + (dx * i) / 6, from[1] + (dy * i) / 6)
      await up()
      await settle()
    }
    const board = await page.locator('.board').boundingBox()
    const w = board.width / 12, h = board.height / 8

    // Taps open things on the PC. Each message and event opens itself.
    await tap('Open message from Jess Moreno on PC')
    await tap('Open Seminar on PC')
    await tap('Open Gmail on PC')
    assert.deepEqual(world.acts, [['mail', 'mail2'], ['event', events[1].id], ['gmail']])
    world.acts.length = 0

    // A short swipe over a widget does not start editing.
    await drag(await center(cell('inbox')), 0, -60)
    assert.equal(await page.locator('.board.editing').count(), 0)

    // Hold, then keep dragging with the same finger into free space.
    await drag(await center(cell('focus')), -5 * w, 2 * h, 650)
    assert.equal(await page.locator('.board.editing').count(), 1)
    assert.deepEqual((await layout()).focus, { x: 2, y: 6, w: 5, h: 2 })
    assert.deepEqual(world.acts, [], 'holding must not press the widget')

    // Swap by dropping on another widget.
    const before = await layout()
    const [ix, iy] = await center(cell('inbox'))
    const weather = await center(cell('weather'))
    await drag(weather, ix - weather[0], iy - weather[1])
    assert.deepEqual([(await layout()).weather, (await layout()).inbox], [before.inbox, before.weather])
    await tap('Undo')
    await settle()
    assert.deepEqual(await layout(), before)

    // Growing into a neighbour pushes it, then shrinks it.
    await drag(await center(cell('weather').locator('[data-edge=right]')), 4 * w, 0)
    let now = await layout()
    assert.deepEqual([now.weather, now.system], [{ x: 0, y: 4, w: 8, h: 2 }, { x: 8, y: 4, w: 3, h: 2 }])
    await drag(await center(cell('agenda').locator('[data-edge=corner]')), 0, -h)
    assert.deepEqual((await layout()).agenda, { x: 0, y: 0, w: 7, h: 3 })

    // Remove, then add in the tapped gap.
    await tap('Remove System')
    assert.equal(await cell('system').count(), 0)
    await tap('Add a widget at column 12, row 6')
    await page.locator('.sheet .list button', { hasText: 'System' }).click()
    now = await layout()
    assert(now.system.x + now.system.w === 12 && now.system.y <= 5 && now.system.y + now.system.h > 5, JSON.stringify(now.system))

    // Pinned apps reorder in place.
    await drag(await center(page.getByRole('button', { name: 'Command Prompt', exact: true })), 0, 104)
    assert.deepEqual(world.saved.at(-1), ['app1', 'app2', 'app0', 'app3', 'app6'])
    await tap('Unpin Zotero')
    await settle()
    assert.deepEqual(world.saved.at(-1), ['app1', 'app2', 'app0', 'app6'])
    await tap('Done')

    // Everything survives a reload.
    const saved = await layout()
    await page.reload()
    await page.locator('main[data-online=true]').waitFor()
    assert.deepEqual(await layout(), saved)
    const box = await cell('system').boundingBox()
    assert(Math.abs(box.x - board.x - saved.system.x * w) < 2)
    await page.getByText('37:00').waitFor()

    // Apps: open ones get focus, closed ones start, several windows ask.
    world.acts.length = 0
    await tap('Code, open')
    await tap('Command Prompt')
    await tap('Microsoft Edge, open')
    await page.getByRole('menuitem', { name: 'arXiv - Edge' }).click()
    assert.deepEqual(world.acts, [['focus', 'win-Deck.tsx'], ['launch', 'app0'], ['focus', 'win-arXiv - Edge']])
    await down(...(await center(page.getByRole('button', { name: 'word, open' }).or(page.getByRole('button', { name: 'Word, open' })))))
    await page.waitForTimeout(600)
    await up()
    await page.getByRole('menuitem', { name: 'Pin', exact: true }).click()
    await settle()
    assert.deepEqual(world.saved.at(-1).at(-1), 'app4')
    assert.equal(world.acts.length, 3, 'holding must not focus the window')

    // Bar: desktops, volume, mute, timer.
    await tap('Desktop 3')
    await page.locator('.desktops [aria-pressed=true]', { hasText: '3' }).waitFor()
    const slider = await page.getByLabel('Volume').boundingBox()
    await page.mouse.click(slider.x + slider.width / 2, slider.y + slider.height / 2)
    await settle()
    assert(Math.abs(world.state.volume - 50) < 4, 'volume ' + world.state.volume)
    await drag([slider.x + slider.width / 2, slider.y + 6], slider.width, 0)
    assert.equal(world.state.volume, 100, 'dragging from anywhere on the bar, past its end')
    for (const volume of [0, 3, 50, 97, 100]) {
      world.push({ volume })
      await page.waitForFunction((v) => document.querySelector('.slider-rail b').style.left === v + '%', volume)
      const [fill, knob] = await page.evaluate(() => [...document.querySelectorAll('.slider-rail > *')].map((e) => e.getBoundingClientRect()).map((r, i) => (i ? r.left + r.width / 2 : r.right)))
      assert(Math.abs(fill - knob) < 0.6, `the line ends under the knob at ${volume}`)
    }
    await page.locator('.slider small.private', { hasText: 'Headphones' }).waitFor()
    world.push({ output: 'PC speakers', headphones: false })
    await page.locator('.slider small:not(.private)', { hasText: 'PC speakers' }).waitFor()
    await page.getByLabel('Volume').focus()
    await page.keyboard.press('ArrowLeft')
    await settle()
    assert.equal(world.state.volume, 99, 'keyboard')
    await tap('Start timer')
    await page.getByText('36:59').waitFor()
    await tap('Pause timer')
    const paused = await page.locator('.timer-time strong').innerText()
    await page.waitForTimeout(1300)
    assert.equal(await page.locator('.timer-time strong').innerText(), paused)
    await tap('Start timer')
    await page.waitForFunction((t) => document.querySelector('.timer-time strong').innerText !== t, paused)
    assert.match(await page.locator('.timer-time strong').innerText(), /^36:5\d$/, 'goes on from where it was')
    await tap('Reset timer')
    await page.getByText('37:00').waitFor()
    assert.deepEqual(world.errors, [])
    console.log(browser, 'editing, apps, links and bar passed')
  } finally {
    await close()
  }
}

// Nothing may collapse, overflow or leave its card, in any browser generation or screen.
async function sizes(browser, width, height) {
  const mids = { landscape: { agenda: { x: 0, y: 0, w: 2, h: 2 }, inbox: { x: 2, y: 0, w: 3, h: 2 }, weather: { x: 5, y: 0, w: 2, h: 1 }, tasks: { x: 2, y: 2, w: 3, h: 2 }, system: { x: 7, y: 0, w: 2, h: 1 }, focus: { x: 9, y: 0, w: 2, h: 1 }, clock: { x: 5, y: 1, w: 2, h: 1 } } }
  for (const storage of [{ focusMinutes: '240' }, { focusMinutes: '240', [key]: mids }]) {
    // Old Safari ignores what it does not know, so break the newer syntax on purpose.
    const css = (text) => text.replace(/(\d)(cq\w+|dvh|svh)/g, '$1zz').replace(/@container/g, '@unknown').replace(/inset:/g, 'unknown:')
    const { page, world, close } = await open({ browser, width, height, storage, css })
    try {
      await page.locator('.timer').waitFor()
      const report = await page.evaluate(() => {
        const bad = []
        if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) bad.push('page scrolls')
        const inside = (a, b) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1
        for (const selector of ['.timer-time strong', '.timer-actions .play', '.weather-now', '.meters strong', '.inbox-head', '.tasks-head', '.tasks-add input', '.tasks-add button', '.clock time', '.note'])
          for (const el of document.querySelectorAll(selector)) {
            const r = el.getBoundingClientRect(), card = el.closest('.card').getBoundingClientRect()
            if (r.width < 8 || r.height < 8) bad.push(selector + ' collapsed')
            if (!inside(r, { left: card.left - 6, right: card.right + 6, top: card.top - 6, bottom: card.bottom + 6 })) bad.push(selector + ' leaves its card')
          }
        const time = document.querySelector('.timer-time').getBoundingClientRect(), play = document.querySelector('.timer-actions .play').getBoundingClientRect()
        if (time.right > play.left && time.bottom > play.top && time.top < play.bottom) bad.push('time under the button')
        const bar = [...document.querySelector('.topbar').children].map((e) => e.getBoundingClientRect())
        if (innerWidth >= 720) bar.forEach((r, i) => { if (i && r.left < bar[i - 1].right - 1) bad.push('bar overlaps at ' + i) })
        if (bar.some((r) => r.right > innerWidth)) bad.push('bar overflows')
        return bad
      })
      assert.deepEqual([...report, ...world.errors], [], `${browser} ${width}x${height}`)
    } finally {
      await close()
    }
  }
  console.log(browser, width + 'x' + height, 'sizes passed')
}

;(async () => {
  const jobs = []
  for (const browser of ['msedge', 'webkit'].filter((b) => !only || b === only)) {
    jobs.push(() => scenario(browser))
    for (const [w, h] of [[1024, 690], [1180, 820], [1366, 950], [768, 954], [810, 1080]]) jobs.push(() => sizes(browser, w, h))
  }
  let failed = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (jobs.length) await jobs.shift()().catch((e) => { failed++; console.error(e.stack.split('\n').slice(0, 14).join('\n')) })
  }))
  process.exitCode = failed ? 1 : 0
})()
