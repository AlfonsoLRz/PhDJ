import React,{useEffect,useState} from "react"
import {ArrowUp,ArrowDown,ArrowLeftRight,Plus,Minus,X,CloudSun,Cloud,Sun,Moon,CloudRain,Snowflake,CloudLightning,MapPin,CalendarDays,Mail,ChartNoAxesColumn,Timer,Clock,Star,LayoutGrid,SlidersHorizontal} from "lucide-react"
import "./plugins.css"
import {createPortal} from "react-dom"
import {editorTap,useManual} from "./Manual"

const plugins={
 calendar:["Calendar","Google events on sticky notes",CalendarDays],
 inbox:["Gmail","Recent messages and unread markers",Mail],
 weather:["Weather","Current conditions and hourly outlook",CloudSun],
 system:["System monitor","CPU, busiest GPU engine and RAM",ChartNoAxesColumn],
 focus:["Focus","Adjustable countdown with a progress ring",Timer],
 clock:["Clock","Local time, day and date",Clock],
 favorites:["Favorites","Launch your pinned shortcuts",Star],
 apps:["Running apps","Switch windows without opening the drawer",LayoutGrid]
} as const
type Key=keyof typeof plugins
type Slot={key:Key,column:number,size:number}
const initial:Slot[]=[
 {key:"calendar",column:0,size:2},{key:"weather",column:0,size:2},{key:"clock",column:0,size:1},
 {key:"inbox",column:1,size:2},{key:"system",column:1,size:1},{key:"focus",column:1,size:2}
]
type Widgets=Record<Key,React.ReactNode>
const read=(key:string,fallback:any)=>{try{return JSON.parse(localStorage.getItem(key)||"null")??fallback}catch{return fallback}}
export function useLayout(){
 const manual=useManual()
 const [slots,save]=useState<Slot[]>(()=>read("desk.widgets",initial))
 const [split,width]=useState<number>(()=>read("desk.split",57))
 const [edit,open]=useState(false)
 const update=(next:Slot[])=>{manual.sync(next.map(v=>v.key));save(next);localStorage.setItem("desk.widgets",JSON.stringify(next))}
 const resize=(n:number)=>{width(n);localStorage.setItem("desk.split",String(n))}
 function move(slot:Slot,step:number){
   const same=slots.filter(s=>s.column===slot.column)
   const other=same[same.indexOf(slot)+step]
   if(other)update(slots.map(s=>s===slot?other:s===other?slot:s))
 }
 const button=<><button ref={editorTap} className="direct-edit" disabled={manual.editing||!slots.length} onClick={manual.begin}>Edit</button><button disabled={manual.editing} aria-label="Plugins and layout" title="Plugins and layout" onClick={()=>open(true)}><SlidersHorizontal/></button></>
 const editor=edit&&<aside onClick={()=>open(false)}><section role="dialog" className="editor" onClick={e=>e.stopPropagation()}>
   <header><strong>Plugins & layout</strong><button aria-label="Done editing" onClick={()=>open(false)}><X/></button></header>
   <button className="manual-start" disabled={!slots.length} onClick={()=>{open(false);manual.begin()}}>Edit on dashboard</button>
   <p className="wide-hint">Use landscape orientation for manual positioning.</p>
   {manual.manual?<button onClick={manual.reset}>Return to columns</button>:<label>Left column · {split}% <input aria-label="Column width" type="range" min="38" max="65" value={split} onChange={e=>resize(+e.target.value)}/></label>}
   {[0,1].map(col=><div key={col}><h3>{manual.manual?(col?"":"On your desk"):(col?"Right column":"Left column")}</h3>
    {slots.filter(s=>s.column===col).map((s,i,array)=>{
     const [title,,Icon]=plugins[s.key]
     return <div key={s.key} className="pluginRow"><b><Icon size={18}/>{title}</b>
      {!manual.manual&&<><button aria-label={"Move "+title+" up"} disabled={!i} onClick={()=>move(s,-1)}><ArrowUp/></button>
      <button aria-label={"Move "+title+" down"} disabled={i===array.length-1} onClick={()=>move(s,1)}><ArrowDown/></button>
      <button aria-label={"Switch "+title+" column"} title="Switch column" onClick={()=>update(slots.map(v=>s===v?{...v,column:1-col}:v))}><ArrowLeftRight/></button>
      <button aria-label={"Resize "+title} onClick={()=>update(slots.map(v=>s===v?{...v,size:s.size%3+1}:v))}>{["","S","M","L"][s.size]}</button>
      </>}<button aria-label={"Hide "+title} onClick={()=>update(slots.filter(v=>v!==s))}><Minus/></button>
     </div>
    })}</div>)}
   <h3>Available plugins</h3>
   {(Object.keys(plugins) as Key[]).filter(key=>!slots.some(s=>s.key===key)).map(key=>{
    const [title,subtitle,Icon]=plugins[key]
    return <button key={key} className="available" onClick={()=>update([...slots,{key,column:slots.filter(s=>s.column===0).length>slots.length/2?1:0,size:2}])}>
    <Icon/><div><b>{title}</b><p>{subtitle}</p></div><Plus/></button>
   })}
   {slots.length===Object.keys(plugins).length&&<p>All plugins are on your desk.</p>}
   <button onClick={()=>{update(initial);resize(57);manual.reset()}}>Reset layout</button>
 </section></aside>
 function render(widgets:Widgets){
  return <div ref={manual.board} className={"board"+(manual.manual?" manual":"")+(manual.editing?" editing":"")} style={{gridTemplateColumns:slots.some(s=>s.column===0)&&slots.some(s=>s.column===1)?split+"fr "+(100-split)+"fr":"1fr"}}>
    {[0,1].map(col=>{
      const rows=slots.filter(s=>s.column===col)
      return rows.length?<div key={col} className="stack">{rows.map(s=>
       <div key={s.key} data-slot={s.key} className={"slot slot-"+s.key+(manual.collisions.has(s.key)?" collision":"")+(manual.target===s.key?" drop-target":"")} style={{flexGrow:s.size,...manual.style(s.key)}}>{widgets[s.key]}{manual.handle(s.key,plugins[s.key][0])}</div>
      )}</div>:null
    })}
    {!slots.length&&<button onClick={()=>open(true)}>Add plugins</button>}
  </div>
 }
 return {button,editor,render,toolbar:manual.toolbar}
}
type Load={cpu:number|null,gpu:number|null,memory:number|null,used:number,total:number}
export function SystemMonitor(){
 const [s,set]=useState<Load>()
 useEffect(()=>{
  let stopped=false
  async function refresh(){
   if(document.hidden)return
   try{
    const response=await fetch("/api/system")
    if(!response.ok)throw Error()
    const sample=await response.json()
    if(!stopped)set(sample)
   }catch{if(!stopped)set(undefined)}
  }
  refresh()
  const t=setInterval(refresh,2000)
  return ()=>{stopped=true;clearInterval(t)}
 },[])
 return <div className="meters">{(["cpu","gpu","memory"] as const).map((k,i)=>{
  const n=s?.[k]
  return <div key={k} style={{color:["#48dfb3","#bda9ff","#ffce70"][i]}}>
    <label>{["CPU","GPU · peak","RAM"][i]}</label>
    <strong>{n==null?"—":n+"%"}</strong>
    <div><i style={{width:(n||0)+"%"}}/></div>
    {k==="memory"&&s?.total&&<small>{s.used} / {s.total} GiB</small>}
  </div>
 })}</div>
}
type City={name:string,country:string,admin1?:string,latitude:number,longitude:number}
function condition(code:number,day:number){
 if(code===0)return day?["Clear",Sun] as const:["Clear",Moon] as const
 if(code<3)return ["Partly cloudy",CloudSun] as const
 if(code<50)return [code>=45?"Fog":"Cloudy",Cloud] as const
 if(code>=95)return ["Thunderstorms",CloudLightning] as const
 if(code>=71&&code<=77||code>=85)return ["Snow",Snowflake] as const
 return ["Rain",CloudRain] as const
}
type Point={time:string,temperature_2m:number,weather_code:number,is_day:number}
type Forecast={current:Point,hourly:{[K in keyof Point]:Point[K][]}}
export function Weather(){
 const [city,choose]=useState<City|null>(()=>read("desk.city",null))
 const [picker,open]=useState(false),[query,search]=useState(""),[cities,list]=useState<City[]>([]),[info,tell]=useState("")
 const [news,forecast]=useState<Forecast>(),[error,fail]=useState(false)
 async function find(e:React.FormEvent){
   e.preventDefault();tell("Looking up cities…");list([])
   try{
    const r=await fetch("https://geocoding-api.open-meteo.com/v1/search?count=5&name="+encodeURIComponent(query.trim()),{referrerPolicy:"no-referrer"})
    if(!r.ok)throw Error()
    const data=await r.json();list(data.results||[]);tell(data.results?.length?"":"No cities found")
   }catch{tell("City lookup unavailable. Try again.")}
 }
 useEffect(()=>{
   forecast(undefined);fail(false)
   if(!city)return
   const c=city
   const abort=new AbortController()
   async function load(){
     try{
      const fields="temperature_2m,weather_code,is_day"
      const r=await fetch("https://api.open-meteo.com/v1/forecast?latitude="+c.latitude+"&longitude="+c.longitude+"&timezone=auto&forecast_days=2&current="+fields+"&hourly="+fields,{signal:abort.signal,referrerPolicy:"no-referrer"})
      if(!r.ok)throw Error()
      const f=await r.json()
      if(!f.current||!f.hourly?.time)throw Error()
      forecast(f);fail(false)
     }catch{if(!abort.signal.aborted)fail(true)}
   }
   load();const t=setInterval(load,900000)
   return ()=>{abort.abort();clearInterval(t)}
 },[city])
 const [label,Icon]=condition(news?.current.weather_code??0,news?.current.is_day??1)
 const start=news?news.hourly.time.findIndex(t=>t>news.current.time):0
 return <>
 <button className="forecast" onClick={()=>open(true)} aria-label="Choose weather city">
   <div><Icon/><strong>{news?Math.round(news.current.temperature_2m)+"°":"Weather"}</strong>
    <div><b>{city?city.name:"Choose a city"}</b><span>{error?"Forecast unavailable":news?label:city?"Loading…":"Local forecast"}</span></div><MapPin size={20}/></div>
   {news&&<section>{[0,1,2,3,4,5].map(i=>{
    const n=start+i*2
    const h=news.hourly
    const [,Glyph]=condition(h.weather_code[n],h.is_day[n])
    return <div key={n}><b>{Math.round(h.temperature_2m[n])}°</b><Glyph size={19}/><small>{h.time[n]?.slice(-5)}</small></div>
   })}</section>}
 </button>
 {picker&&createPortal(<aside className="city-picker" onClick={()=>open(false)}><section role="dialog" onClick={e=>e.stopPropagation()}>
   <header><strong>Weather</strong><button aria-label="Close weather" onClick={()=>open(false)}><X/></button></header>
   <p>City searches and selected city coordinates go to <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>. Saved on this device.</p>
   <form onSubmit={find}><input required minLength={2} placeholder="City" value={query} onChange={e=>search(e.target.value)}/><button>Search</button></form>
   {info&&<p>{info}</p>}
   {cities.map(c=><button key={c.latitude+":"+c.longitude} onClick={()=>{choose(c);localStorage.setItem("desk.city",JSON.stringify(c));open(false)}}>{[c.name,c.admin1,c.country].filter(Boolean).join(", ")}</button>)}
   {city&&<button onClick={()=>{choose(null);localStorage.removeItem("desk.city");open(false)}}>Clear city</button>}
 </section></aside>,document.body)}
 </>
}
