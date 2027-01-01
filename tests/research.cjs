// Mail banners, settings, weather and pairing screens against a fake companion.
const assert = require('node:assert/strict')
const { open, mail, forecast, city } = require('./mock.cjs')
const picture = require('node:path').join(__dirname, '../frontend/public/djresearch-32.png')

async function desk(browser) {
  const inbox = mail.slice(0, 3).map((m) => ({ ...m }))
  const { page, world, close } = await open({ browser, data: { research: { status: 'linked', mail: inbox, events: [], mailError: false, calendarError: false }, forecast: forecast() }, storage: { 'desk.city': city } })
  try {
    const menu = async (name) => { await page.getByLabel('Menu').click(); await page.getByText(name, { exact: true }).click() }
    const arrive = async (sender) => {
      inbox.unshift({ id: 'new' + sender, sender, subject: 'Hello', time: Date.now() + inbox.length, unread: true })
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      await page.getByText(sender, { exact: true }).waitFor()
    }
    await page.getByText('All clear').waitFor()
    await arrive('Grace')
    await page.getByText('New mail from Grace').waitFor()
    await menu('Mail banners')
    await page.keyboard.press('Escape')
    await arrive('Edsger')
    await page.waitForTimeout(200)
    assert.equal(await page.getByText('New mail from Edsger').count(), 0)
    assert.equal(await page.locator('.hours > div').count(), 5)
    await page.getByLabel('Choose weather city').click()
    await page.getByPlaceholder('City').fill('Madrid')
    await page.getByRole('button', { name: 'Search' }).click()
    await page.getByText('City lookup unavailable. Try again.').waitFor()
    await page.getByRole('button', { name: 'Clear city' }).click()
    await page.getByText('Choose a city').waitFor()
    await page.getByLabel('Set focus duration').click()
    await page.getByLabel('Minutes').fill('37')
    await page.getByText('Save duration').click()
    await menu('Background')
    await page.getByLabel('Choose image').setInputFiles(picture)
    await page.getByText('Background saved on this device.').waitFor()
    await page.reload()
    await page.getByText('37:00').waitFor()
    await page.getByLabel('Mail banners silenced').waitFor()
    await page.waitForFunction(() => document.querySelector('.wallpaper').style.backgroundImage.includes('blob:'))
    assert.deepEqual(world.errors, [])
    console.log(browser, 'banners, weather, timer and background passed')
  } finally { await close() }
}

async function pairing(browser) {
  let allowed = false, pending = null
  const { page, world, close } = await open({ browser, offline: true, data: { prepare: (p) => {
    p.route('**/api/apps', (r) => (allowed ? r.fulfill({ json: [] }) : r.fulfill({ status: 401 })))
    p.route('**/api/pair', (r) => (r.request().postDataJSON().code === '123456' ? r.fulfill({ json: { number: '654321' } }) : r.fulfill({ status: 401 })))
    p.route('**/admin/code', (r) => r.fulfill({ json: { remote: '192.0.2.1:5182', fingerprint: 'AB'.repeat(32), code: '123456' } }))
    p.route('**/admin/pending', (r) => r.fulfill({ json: { number: pending } }))
    p.route('**/admin/devices', (r) => r.fulfill({ json: [] }))
    p.route('**/admin/approve', (r) => r.fulfill({ status: r.request().postDataJSON().code === '654321' ? 200 : 400 }))
  } } })
  try {
    await page.getByText('Pair with DjResearch').waitFor()
    await page.getByLabel('Code').fill('000000')
    await page.getByRole('button', { name: 'Connect' }).click()
    await page.getByRole('alert').waitFor()
    await page.getByLabel('Code').fill('123456')
    await page.getByRole('button', { name: 'Connect' }).click()
    await page.getByText('654321').waitFor()
    allowed = true
    await page.locator('main[data-online=true]').waitFor()
    await page.getByLabel('Menu').click()
    await page.getByText('Connected devices').click()
    await page.getByRole('button', { name: 'Pair device' }).click()
    await page.getByText('123456').waitFor()
    await page.getByText('AB'.repeat(32)).waitFor()
    pending = '654321'
    await page.getByText('Does your iPad show 654321?').waitFor()
    await page.getByText('Approve matching device').click()
    await page.getByText('Device linked').waitFor()
    assert.deepEqual(world.errors, [])
    console.log(browser, 'pairing screens passed')
  } finally { await close() }
}
Promise.all(['msedge', 'webkit'].flatMap((b) => [desk(b), pairing(b)])).catch((e) => { console.error(e); process.exit(1) })
