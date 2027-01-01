// The dashboard follows the Windows lock, against a fake companion.
const assert = require('node:assert/strict')
const { open } = require('./mock.cjs')
async function run(browser) {
  const { page, world, close } = await open({ browser, storage: { focusMinutes: '30' } })
  const gone = async () => {
    await page.getByText('Unlock your PC to continue').waitFor()
    await page.waitForTimeout(150)
    // Not only covered: the page no longer holds any of it.
    const html = await page.evaluate(() => document.body.innerHTML)
    for (const secret of ['Ada Lovelace', 'Draft of section', 'Seminar', 'arXiv', 'Te Perd', 'reviewer 2', 'Deck.tsx']) assert(!html.includes(secret), secret)
  }
  try {
    await page.getByText('Ada Lovelace').waitFor()
    await page.getByLabel('Start timer').click()
    await page.getByLabel('Microsoft Edge, open').click()
    await page.getByRole('menuitem', { name: 'arXiv - Edge' }).waitFor()
    world.locked = true
    world.push()
    await gone()
    const size = page.viewportSize()
    const top = await page.evaluate(([w, h]) => [[10, 10], [w / 2, h / 2], [30, 100], [w - 10, h - 10]].every(([x, y]) => document.elementFromPoint(x, y).closest('.lock')), [size.width, size.height])
    assert(top, 'the lock covers everything')
    if (process.env.DECK_SHOT && browser === 'webkit') await page.screenshot({ path: process.env.DECK_SHOT })
    await page.waitForTimeout(1200)
    world.locked = false
    world.push()
    await page.getByText('Ada Lovelace').waitFor()
    assert.equal(await page.locator('.lock').count(), 0)
    assert.match(await page.locator('.timer-time strong').innerText(), /^29:5\d$/, 'the timer kept running')
    // Connecting while the PC is already locked.
    world.locked = true
    await page.reload()
    await gone()
    world.locked = false
    world.push()
    await page.getByLabel('Zotero', { exact: true }).waitFor()
    await page.getByText('Ada Lovelace').waitFor()
    assert.deepEqual([world.acts, world.errors], [[], []])
    console.log(browser, 'lock passed')
  } finally { await close() }
}
Promise.all(['msedge', 'webkit'].map(run)).catch((e) => { console.error(e); process.exit(1) })
