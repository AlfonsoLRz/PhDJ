import React,{useEffect,useRef,useState} from "react"
import {Bell,BellOff,CalendarDays,Mail,Settings,X} from "lucide-react"
type Message={sender:string,subject:string,time:number,unread:boolean}
type Data={status:string,mail:Message[],events:{id:string,title:string,start:string}[],mailError:boolean,calendarError:boolean}
type Notify=(msg:string)=>void
const local=location.port==="5180"
const blank:Data={status:"offline",mail:[],events:[],mailError:false,calendarError:false}
const formatTime=(time:number)=>new Date(time).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})
function eventTime(start:string){
 const day=start.length===10
 const d=new Date(day?start+"T12:00:00":start)
 const today=new Date().toDateString()===d.toDateString()
 return (today?"Today":d.toLocaleDateString([],{month:"short",day:"numeric"}))+(day?" · All day":" · "+formatTime(+d))
}
async function wallpaper(value?:File|null):Promise<File|undefined>{
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open("deck-appearance",1)
  request.onupgradeneeded=()=>request.result.createObjectStore("images")
  request.onerror=()=>reject(request.error)
  request.onsuccess=()=>{
    const db=request.result
    const tx=db.transaction("images",value===undefined?"readonly":"readwrite")
    const store=tx.objectStore("images")
    const op=value===undefined?store.get("background"):value?store.put(value,"background"):store.delete("background")
    tx.oncomplete=()=>{db.close();resolve(value===undefined?op.result:value||undefined)}
    tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
export function useResearch(online:boolean,tell:Notify){
 const [quiet,silence]=useState(localStorage.getItem("quiet")==="1")
 const [data,set]=useState<Data>(blank)
 const [bg,setBg]=useState<File>()
 const [url,setUrl]=useState("")
 const last=useRef<number|null>(null)
 const settings=useRef<HTMLDialogElement>(null)
 const [busy,working]=useState(false)
 const [info,notice]=useState("")
 const [device,identify]=useState("")
 useEffect(()=>{
   if(online&&!local)fetch("/api/device").then(r=>r.json()).then(d=>identify(d.id)).catch(()=>{})
 },[online])
 useEffect(()=>{wallpaper().then(setBg).catch(()=>{})},[])
 useEffect(()=>{
   if(!bg){setUrl("");return}
   const src=URL.createObjectURL(bg);setUrl(src)
   return ()=>URL.revokeObjectURL(src)
 },[bg])
 useEffect(()=>{
  if(!online){set(blank);return}
  let closed=false
  async function update(){
    try{
     const response=await fetch("/api/research")
     if(!response.ok)return
     const next:Data=await response.json()
     if(closed)return
     set(next)
     if(next.status==="offline")last.current=null
     if(next.status==="linked"&&!next.mailError){
       const previous=last.current
       const incoming=next.mail.filter(m=>m.unread&&previous!==null&&m.time>previous)
       last.current=Math.max(previous||0,...next.mail.map(m=>m.time))
       if(!quiet&&!document.hidden&&incoming.length)tell(incoming.length>1?incoming.length+" new emails":"New mail from "+incoming[0].sender)
     }
    }catch{}
  }
  update()
  const t=setInterval(update,10000)
  document.addEventListener("visibilitychange",update)
  return ()=>{closed=true;clearInterval(t);document.removeEventListener("visibilitychange",update)}
 },[online,quiet])
 async function connect(file:File){
   working(true)
   try{
    const client=JSON.parse(await file.text()).installed
    if(!client?.client_id||!client.client_secret)throw Error()
    notice("Finish Google sign-in in your PC browser.")
    const r=await fetch("/admin/google/connect",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({clientId:client.client_id,clientSecret:client.client_secret})})
    if(!r.ok)throw Error()
    notice("Connected. Checking mail and calendar…")
   }catch{notice("Could not connect. Select a Google Desktop OAuth JSON file and approve both permissions.")}
   finally{working(false)}
 }
 async function background(file:File|null){
  try{
   if(file){
    const src=URL.createObjectURL(file)
    try{const img=new Image();img.src=src;await img.decode()}finally{URL.revokeObjectURL(src)}
   }
   setBg(await wallpaper(file));notice(file?"Background saved on this device.":"Background removed.")
  }catch{notice("Could not save this image. Try a smaller JPEG or PNG.")}
 }
 const tools=<>
   <button aria-pressed={quiet} aria-label={quiet?"Resume mail notifications":"Silence mail notifications"} title={quiet?"Resume mail notifications":"Silence mail notifications"} onClick={()=>{
     silence(!quiet);localStorage.setItem("quiet",quiet?"0":"1");tell(quiet?"Mail notifications on":"Mail notifications silenced")
   }}>{quiet?<BellOff/>:<Bell/>}</button>
   <button aria-label="Desk settings" title="Desk settings" onClick={()=>{notice("");settings.current?.showModal()}}><Settings/></button>
 </>
 const modal=<dialog className="settings" ref={settings}>
  <header><strong>Desk settings</strong><button aria-label="Close settings" onClick={()=>settings.current?.close()}><X/></button></header>
  {device&&<p>Device ID · <code>{device}</code></p>}
  <h3>Background</h3>
  <p>Stored only on this device.</p>
  <label>Choose image<input type="file" accept="image/jpeg,image/png,image/webp,image/heic" onChange={e=>{const file=e.target.files?.[0];if(file)background(file);e.target.value=""}}/></label>
  {bg&&<button onClick={()=>background(null)}>Remove background</button>}
  <h3>Gmail and Calendar</h3>
  {local?<><p>All linked devices can see senders, subjects, times, unread status and upcoming event titles and times. No message bodies.</p>
  <p>Enable Gmail and Calendar APIs in Google Cloud. Choose your Desktop OAuth client JSON to sign in.</p>
  <label>Google client JSON<input type="file" accept=".json" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(file)connect(file);e.target.value=""}}/></label>
  {data.status!=="offline"&&<button disabled={busy} onClick={async()=>{
    if((await fetch("/admin/google/disconnect",{method:"POST"})).ok){set(blank);notice("Google credentials removed from DjResearch.")}
  }}>Disconnect Google</button>}</>:<p>Connect or remove Google in Desk settings on the PC.</p>}
  {data.status==="error"&&<p>Reconnect Google on the PC.</p>}
  <p role="status">{info}</p>
 </dialog>
 return {data,tools,modal,url}
}
export function Previews({type,data,act}:{type:"mail"|"calendar",data:Data,act:(command:string,id?:string)=>void}){
 const linked=data.status==="linked"
 if(type==="calendar")return <div className="agenda" aria-label="Calendar events">
   {linked&&!data.calendarError&&data.events.length?data.events.map(ev=><div className="paper" key={ev.id}>
    <div className="ink"><small>{eventTime(ev.start)}</small><b title={ev.title}>{ev.title}</b></div>
    <button className="event-link" onClick={()=>act("event",ev.id)} aria-label={"Open "+ev.title+" on PC"}/>
   </div>):<button className="paper" onClick={()=>act("calendar")}><CalendarDays/><b>{data.calendarError?"Calendar unavailable":linked?"All clear":"Google Calendar"}</b><small>{linked?"Open calendar":"Connect in PC settings"}</small></button>}
 </div>
 return <button className="inbox" aria-label="Open Gmail on PC" onClick={()=>act("gmail")}>
   <header><Mail size={21}/><strong>Inbox</strong><small>Gmail</small></header>
   {data.mailError?"Inbox unavailable":data.mail.length?data.mail.map((m,i)=><div className={m.unread?"unread":""} key={i}>
      <small>{formatTime(m.time)}</small><b>{m.sender}</b><p>{m.subject||"(No subject)"}</p>
   </div>):linked?"Inbox empty":"Connect Gmail in PC settings"}
 </button>
}

