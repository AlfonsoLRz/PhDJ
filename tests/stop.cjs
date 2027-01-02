// Stopping PhDJ from the menu, against a fake companion. The backend side is in tests/companion.cjs.
const assert = require('node:assert/strict')
const { open } = require('./mock.cjs')
async function run(browser) {
  const { page, world, close } = await open({ browser })
  try {
    await page.evaluate(() => { window.close = () => { window.closing = true } })
    await page.getByLabel('Menu').click()
    await page.getByRole('menuitem', { name: 'Stop PhDJ' }).click()
    assert(!world.stopped, 'asks first')
    await page.getByRole('button', { name: 'Stop PhDJ' }).click()
    await page.getByText('PhDJ is stopped').waitFor()
    assert(await page.evaluate(() => window.closing))
    world.stopped = false
    await page.locator('main[data-online=true]').waitFor()
    assert.deepEqual([world.acts, world.errors], [[], []])
    console.log(browser, 'stop passed')
  } finally { await close() }
}
Promise.all(['msedge', 'webkit'].map(run)).catch((e) => { console.error(e); process.exit(1) })
