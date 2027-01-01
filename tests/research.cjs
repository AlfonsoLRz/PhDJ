const {chromium}=require('../frontend/node_modules/playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'msedge'})
 try{
  const p=await b.newPage({viewport:{width:1024,height:690},hasTouch:true,deviceScaleFactor:.7})
  p.setDefaultTimeout(4000)
  p.on('pageerror',console.error)
  const base='http://127.0.0.1:5180'
  let time=Date.now()
  await p.route('**/api/research',r=>r.fulfill({json:{
    status:'linked',mail:['Ada','Alex','Jess'].map((sender,i)=>({sender,time:time-i*60000,unread:i!==1,subject:'Research notes '+i})),
    events:['Lab meeting','Seminar','Review'].map((title,i)=>({title,start:new Date(time+(i+1)*3600000).toISOString()}))
  }}))
  await p.goto(base)
  await p.getByText('Research notes 0').waitFor()
  await p.getByLabel('Running apps').click()
  await p.locator('.tile img').first().waitFor()
  console.log('icon dimensions',await p.locator('.tile img').evaluateAll(imgs=>imgs.map(i=>i.naturalWidth)))
  await p.getByRole('button',{name:'Close',exact:true}).click()
  console.log('artwork',await p.locator('.track img').evaluateAll(imgs=>imgs.map(i=>i.naturalWidth)))
  await p.screenshot({path:'.data/previews.png'})
  const refresh=async()=>{
    time+=60000
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    await p.waitForTimeout(300)
  }
  await refresh()
  await p.getByText('New mail from Ada').waitFor()
  await p.getByLabel('Silence mail notifications').tap()
  await refresh()
  assert.equal(await p.getByText('New mail from Ada').count(),0)
  await p.getByLabel('Set focus duration').tap()
  await p.getByLabel('Minutes').fill('37')
  await p.getByText('Save duration').tap()
  await p.getByLabel('Desk settings').tap()
  await p.getByLabel('Choose image').setInputFiles({name:'image.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')})
  await p.getByText('Background saved on this device.').waitFor()
  await p.reload()
  await p.getByLabel('Resume mail notifications').waitFor()
  await p.getByText('37:00').waitFor()
  await p.waitForFunction(()=>document.querySelector('.dashboard')?.style.backgroundImage.includes('blob:'))
  await p.getByLabel('Start timer').tap()
  await p.getByText('36:59').waitFor()
  await p.getByLabel('Reset timer').tap()
  await p.getByText('37:00').waitFor()
  console.log('Research dashboard passed')
 }finally{await b.close()}
})()
