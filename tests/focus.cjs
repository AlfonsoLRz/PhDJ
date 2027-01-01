const {chromium}=require('../frontend/node_modules/playwright')
const {spawn}=require('node:child_process')
const assert=require('node:assert/strict')

const form=spawn('powershell.exe',['-NoProfile','-Command',[
 'Add-Type -AssemblyName System.Windows.Forms',
 '$a=New-Object Windows.Forms.Form;$b=New-Object Windows.Forms.Form',
 '$a.Text="Deck focus A";$b.Text="Deck focus B"',
 '$a.Show(); $a.WindowState="Minimized"; $b.Show();$b.Activate()',
 '$t=New-Object Windows.Forms.Timer;$t.Interval=14000;$t.add_Tick({$a.Close();$b.Close()});$t.Start()',
 '[Windows.Forms.Application]::Run($b)'
].join(';')],{windowsHide:true})
;(async()=>{
 const b=await chromium.launch({channel:'msedge'})
 try{
 const p=await b.newPage()
 p.setDefaultTimeout(4500)
 await p.goto('http://127.0.0.1:5180')
 await p.locator('main[data-online=true]').waitFor()
 const read=async()=> (await (await p.request.get('http://127.0.0.1:5180/api/state')).json()).windows
 for(const target of Array(5).fill(['Deck focus A','Deck focus B']).flat()){
 const w=(await read()).find(x=>x.title===target)
 assert(w,'Test window unavailable')
 // The test forms share one PowerShell process, so its icon asks which window to use.
 await p.locator('.rail .app').filter({has:p.locator(`img[src$="${w.icon}"]`)}).locator('button').first().click({button:'right'})
 const before=Date.now()
 await p.getByRole('menuitem',{name:target,exact:true}).click()
 let ok=false
 while(Date.now()-before<900){
   ok=(await read()).some(x=>x.id===w.id&&x.active)
   if(ok)break
   await p.waitForTimeout(25)
 }
 console.log(target,ok,Date.now()-before,await p.locator('output').allTextContents())
 if(!ok)process.exitCode=1
 }
 }finally{await b.close();form.kill()}
})()
