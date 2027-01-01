// The task list against a fake companion. The half-hour rule lives in the backend: see tests/companion.cjs.
const assert = require('node:assert/strict')
const { open } = require('./mock.cjs')
async function run(browser) {
  const { page, world, close } = await open({ browser })
  try {
    const box = (name) => page.getByRole('checkbox', { name })
    await page.locator('.tasks-head em', { hasText: '3' }).waitFor()
    await page.getByLabel('New task').fill('  Water the plants ')
    await page.keyboard.press('Enter')
    await box('Water the plants').waitFor()
    assert.equal(await page.getByLabel('New task').inputValue(), '')
    await box('Answer reviewer 2').click()
    await page.locator('.tasks .done', { hasText: 'Answer reviewer 2' }).getByText('30 min').waitFor()
    await box('Answer reviewer 2').click()
    await page.waitForFunction(() => document.querySelectorAll('.tasks .done').length === 1)
    await page.getByLabel('Delete Water the plants').click()
    await box('Water the plants').waitFor({ state: 'detached' })
    assert.deepEqual([world.acts, world.errors], [[['task', 'task0'], ['task', 'task0']], []])
    world.push({ tasks: [] })
    await page.getByText('Nothing to do. Add a task below.').waitFor()
    console.log(browser, 'tasks passed')
  } finally { await close() }
}
Promise.all(['msedge', 'webkit'].map(run)).catch((e) => { console.error(e); process.exit(1) })
