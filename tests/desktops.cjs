const {chromium}=require('../frontend/node_modules/playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'msedge'})
 try{
  const p=await b.newPage({viewport:{width:1024,height:690},hasTouch:true,deviceScaleFactor:.65})
  p.setDefaultTimeout(4000)
  const base='http://127.0.0.1:5180'
  const current=async()=>(await (await p.request.get(base+'/api/state')).json()).desktop
  await p.goto(base)
  await p.locator('main[data-online=true]').waitFor()
  const {desktop:origin,desktopCount:count}=await (await p.request.get(base+'/api/state')).json()
  assert(origin>=1)
  assert.equal(await p.locator('.desktops button').count(),count)
  async function go(n){
    await p.getByLabel('Desktop '+n,{exact:true}).tap()
    await p.locator('.desktops button[aria-pressed=true]').filter({hasText:String(n)}).waitFor()
    await p.waitForTimeout(500)
    assert.equal(await current(),n)
    console.log('Desktop confirmed',n)
  }
  try{
    for(const n of [count,1])if(n!==await current())await go(n)
  }finally{if(await current()!==origin)await go(origin)}
 }finally{await b.close()}
})()
