const {chromium}=require('../frontend/node_modules/playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'msedge'})
 try{
  const p=await b.newPage({viewport:{width:1024,height:690},hasTouch:true,deviceScaleFactor:0.85})
  p.setDefaultTimeout(4500)
  p.on('pageerror',console.error)
  const base='http://127.0.0.1:5180'
  const apps=await (await p.request.get(base+'/api/apps')).json()
  const clicks=[]
  await p.routeWebSocket('**/hub/deck*',ws=>{
    const server=ws.connectToServer()
    ws.onMessage(msg=>{
      if(typeof msg==='string' && msg.includes('"event"')){
        const command=JSON.parse(msg.split('\x1e')[0])
        clicks.push(command.arguments[1])
        ws.send(JSON.stringify({type:3,invocationId:command.invocationId,result:null})+'\x1e')
      }else server.send(msg)
    })
    server.onMessage(msg=>ws.send(typeof msg==='string'?msg.replace(/"favorites":\[[^\]]*\]/g,'"favorites":'+JSON.stringify(apps.slice(0,16).map(a=>a.id))):msg))
  })
  await p.route('**/api/research',r=>r.fulfill({json:{status:'linked',mail:[],events:['Weekly research group meeting with visiting scholars','Seminar','Review manuscript revisions'].map((title,i)=>({id:'demo'+i,title,start:new Date(Date.now()+i*86400000).toISOString()}))}}))
  await p.addInitScript(()=>localStorage.setItem('focusMinutes','240'))
  await p.goto(base)
  const tap=name=>p.getByRole('button',{name,exact:true}).tap()
  const slot=p.locator('.slot-calendar')
  await p.locator('.pins').waitFor()
  await p.getByText('240:00').waitFor()
  await p.evaluate(()=>document.fonts.ready)
  await p.screenshot({path:'.data/manual.png'})
  for(const note of await slot.locator('.paper').all())await note.tap()
  await p.waitForTimeout(150)
  assert.deepEqual(clicks,['demo0','demo1','demo2'])
  const edit=async()=>{await tap('Plugins and layout');await tap('Edit on dashboard');await p.locator('.editing').waitFor()}
  const drag=async(selector,x,y)=>{
   const box=await slot.locator(selector).boundingBox()
   const px=box.x+box.width/2,py=box.y+box.height/2
   await p.mouse.move(px,py);await p.mouse.down();await p.mouse.move(px+x,py+y,{steps:5});await p.mouse.up()
  }
  const first=await slot.boundingBox()
  await edit()
  await drag('[data-action=both]',-62,-40)
  await drag('.manipulate',24,20)
  await tap('Save layout')
  await p.reload()
  await p.locator('.pins').waitFor()
  const second=await slot.boundingBox()
  console.log(first,second)
  assert(Math.abs(first.width-second.width-62)<2 && Math.abs(first.x-second.x+24)<2)
  await edit()
  await drag('[data-action=width]',-20,0)
  await drag('[data-action=height]',0,-15)
  const third=await slot.boundingBox()
  assert(Math.abs(second.width-third.width-20)<2 && Math.abs(second.height-third.height-15)<2)
  await tap('Cancel')
  assert.deepEqual(await slot.boundingBox(),second)
  await edit()
  const session=await p.context().newCDPSession(p)
  const touch=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
  const box=await slot.locator('[data-action=width]').boundingBox()
  const x=box.x+box.width/2,y=box.y+box.height/2
  await touch('touchStart',x,y)
  await touch('touchMove',x-34,y)
  await touch('touchEnd')
  await p.waitForTimeout(180)
  assert(Math.abs((await slot.boundingBox()).width-second.width+34)<2)
  async function fingerTap(name){
    const r=await p.getByRole('button',{name,exact:true}).boundingBox()
    await touch('touchStart',r.x+r.width/2,r.y+r.height/2)
    await touch('touchEnd')
    await p.waitForTimeout(350)
  }
  await fingerTap('Cancel')
  await fingerTap('Edit')
  await p.locator('.editing').waitFor()
  const inbox=await p.locator('.slot-inbox').boundingBox()
  await touch('touchStart',second.x+second.width/2,second.y+second.height/2)
  await touch('touchMove',inbox.x+inbox.width/2,inbox.y+inbox.height/2)
  await touch('touchEnd')
  await fingerTap('Save layout')
  await p.locator('.editing').waitFor({state:'hidden'})
  assert.deepEqual(await slot.boundingBox(),inbox)
  assert.equal(await p.locator('.agenda').evaluate(el=>getComputedStyle(el).scrollbarWidth),'none')
  console.log('Touch swap passed')
  console.log('Touch resize and individual event commands passed')
  for(const [width,height] of [[1180,720],[1024,650],[768,600]]){
    await p.setViewportSize({width,height})
    const ok=await p.evaluate(()=>{
      const svg=document.querySelector('.ring')
      const rail=document.querySelector('.pins')
      rail.scrollTop=100
      const hidden=['.pins','.dashboard>header','.board','.stack','.agenda'].every(selector=>{
        const node=document.querySelector(selector)
        return getComputedStyle(node).scrollbarWidth==='none' && getComputedStyle(node,'::-webkit-scrollbar').display==='none'
      })
      return hidden && rail.scrollTop>0 && rail.offsetWidth===58 && rail.scrollHeight>rail.clientHeight && [...svg.querySelectorAll('text')].every(el=>{
        const {x,y,width:w,height:h}=el.getBBox()
        return Math.hypot(Math.max(60-x,x+w-60),Math.max(60-y,y+h-60))<51
      })
    })
    assert(ok)
  }
  console.log('Manual positions, dimensions, cancel, timer clearance and fixed pin rail passed')
 }finally{await b.close()}
})()
