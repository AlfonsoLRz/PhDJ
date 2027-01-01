import React,{useRef,useState} from "react"
import {Move,MoveDiagonal2,ArrowLeftRight,ArrowUpDown} from "lucide-react"
import "./manual.css"

type Rect={x:number,y:number,w:number,h:number}
type Layout=Record<string,Rect>
type Gesture={id:number,key:string,action:string,x:number,y:number,rect:Rect,width:number,height:number,scroll:number}
const storage="desk.positions.v1"
// Some touch browsers suppress the compatibility click immediately after a drag.
export function editorTap(button:HTMLButtonElement|null){
 if(!button)return
 function end(e:TouchEvent){
   const point=e.changedTouches[0]
   if(!point||e.touches.length||!e.cancelable||button?.disabled)return
   if(button?.contains(document.elementFromPoint(point.clientX,point.clientY))){
     e.preventDefault()
     button.click()
   }
 }
 button.addEventListener("touchend",end,{passive:false})
 return ()=>button.removeEventListener("touchend",end)
}
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(v,hi))

export function useManual(){
 const board=useRef<HTMLDivElement>(null)
 const gesture=useRef<Gesture|null>(null)
 const [saved,persist]=useState<Layout|null>(()=>{
   try{return JSON.parse(localStorage.getItem(storage)||"null")}catch{return null}
 })
 const [draft,set]=useState<Layout|null>(null)
 const [active,select]=useState("")
 const [target,highlight]=useState("")
 const destination=useRef("")
 const positions=draft||saved
 function commit(next:Layout|null){
   if(next)localStorage.setItem(storage,JSON.stringify(next))
   else localStorage.removeItem(storage)
   persist(next);set(null);select("");gesture.current=null
 }
 function sync(keys:string[]){
   if(!saved)return
   const next:Layout={}
   for(const k of keys)if(saved[k])next[k]=saved[k]
   for(const k of keys)if(!next[k]){
     const y=Math.max(0,...Object.values(next).map(r=>r.y+r.h))
     next[k]={x:0,y:y+.02,w:1,h:.34}
   }
   commit(next)
 }
 function begin(){
   const el=board.current
   if(!el)return
   if(saved){set(saved);return}
   const bounds=el.getBoundingClientRect()
   const layout:Layout={}
   for(const slot of el.querySelectorAll<HTMLElement>("[data-slot]")){
     const r=slot.getBoundingClientRect()
     layout[slot.dataset.slot!]={x:(r.left-bounds.left)/bounds.width,y:(r.top-bounds.top+slot.parentElement!.scrollTop)/bounds.height,w:r.width/bounds.width,h:r.height/bounds.height}
   }
   set(layout)
 }
 function handle(key:string,title:string){
   if(!draft)return null
   function start(id:number,x:number,y:number,node:EventTarget){
     if(!board.current||!draft||gesture.current)return
     const el=board.current
     const action=(node as HTMLElement).closest<HTMLElement>("[data-action]")?.dataset.action||"move"
     gesture.current={key,action,id,x,y,rect:draft[key],width:el.clientWidth,height:el.clientHeight,scroll:el.scrollTop}
     select(key)
   }
   function drag(id:number,x:number,y:number){
     const g=gesture.current,el=board.current
     if(!g||g.id!==id||!el)return
     const dx=(x-g.x)/g.width,dy=(y-g.y+el.scrollTop-g.scroll)/g.height
     const box={...g.rect}
     const bottom=Math.max(1,...Object.values(positions!).map(r=>r.y+r.h))
     if(g.action==="move"){
       box.x=clamp(box.x+dx,0,1-box.w)
       box.y=clamp(box.y+dy,0,bottom-box.h)
       const bounds=el.getBoundingClientRect()
       const px=(x-bounds.left)/g.width,py=(y-bounds.top+el.scrollTop)/g.height
       destination.current=Object.entries(positions!).find(([k,r])=>k!==key&&px>r.x&&px<r.x+r.w&&py>r.y&&py<r.y+r.h)?.[0]||""
       highlight(destination.current)
     }else{
       if(g.action!=="height")box.w=clamp(box.w+dx,Math.min(190/g.width,1-box.x),1-box.x)
       if(g.action!=="width")box.h=clamp(box.h+dy,Math.min(104/g.height,bottom-box.y),bottom-box.y)
     }
     set(prev=>prev?{...prev,[key]:box}:null)
   }
   function finish(cancel=false){
     const g=gesture.current
     if(!g||g.key!==key)return
     const other=destination.current
     if(cancel||other)set(prev=>!prev?null:cancel?{...prev,[key]:g.rect}:{...prev,[key]:prev[other],[other]:g.rect})
     gesture.current=null;destination.current="";highlight("")
   }
   return <div className="manipulate" role="group" aria-label={"Move "+title}
     onPointerDown={e=>{
       if(e.pointerType==="touch"||!e.isPrimary)return
       e.preventDefault();start(e.pointerId,e.clientX,e.clientY,e.target)
       e.currentTarget.setPointerCapture(e.pointerId)
     }}
     onPointerMove={e=>{if(e.pointerType!=="touch")drag(e.pointerId,e.clientX,e.clientY)}}
     onPointerUp={e=>{if(e.pointerType!=="touch")finish()}}
     onLostPointerCapture={e=>{if(e.pointerType!=="touch")finish(true)}}
     onTouchStart={e=>{const t=e.touches[0];if(e.touches.length===1)start(t.identifier,t.clientX,t.clientY,e.target)}}
     onTouchMove={e=>{const t=e.touches[0];if(t)drag(t.identifier,t.clientX,t.clientY)}}
     onTouchEnd={()=>finish()} onTouchCancel={()=>finish(true)}>
     <b><Move size={17}/>{title}</b>
     <i data-action="width" aria-label="Width"><ArrowLeftRight/></i>
     <i data-action="height" aria-label="Height"><ArrowUpDown/></i>
     <i data-action="both" aria-label="Resize"><MoveDiagonal2/></i>
   </div>
 }
 function style(key:string):React.CSSProperties{
   const r=positions?.[key]
   if(!r)return {}
   return {left:r.x*100+"%",top:r.y*100+"%",width:r.w*100+"%",height:r.h*100+"%",zIndex:active===key?3:1}
 }
 const collisions=new Set<string>()
 if(draft)for(const [id,a] of Object.entries(draft))for(const [other,b] of Object.entries(draft)){
   if(id!==other&&Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>.002&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>.002)collisions.add(id)
 }
 return {board,begin,sync,handle,style,collisions,target,manual:!!positions,editing:!!draft,
   reset:()=>commit(null),
   toolbar:draft&&<div className="edit-tools">
     <b>{target?"Release to swap widgets":collisions.size?"Separate the highlighted widgets":"Drag to move or swap · Pull edges to resize"}</b>
     <button ref={editorTap} onClick={()=>{set(null);select("");gesture.current=null}}>Cancel</button>
     <button ref={editorTap} disabled={!!collisions.size} onClick={()=>commit(draft)}>Save layout</button>
   </div>}
}
