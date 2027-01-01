import {useEffect,useState} from "react"
import {Plus} from "lucide-react"

type Device={
  id:string
  name:string
  online:boolean
  paired:string
  expires:string
  lastSeen:string|null
}
function date(value:string){
  return new Date(value).toLocaleString(undefined,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})
}
export function Devices({pair}:{pair:()=>void}){
  const [list,set]=useState<Device[]>()
  const [error,warn]=useState("")
  async function refresh(){
    try{
      const response=await fetch("/admin/devices")
      if(!response.ok)throw Error()
      set(await response.json())
      warn("")
    }catch{warn("Could not refresh devices. Retrying…")}
  }
  useEffect(()=>{
    refresh()
    const timer=setInterval(refresh,2000)
    return ()=>clearInterval(timer)
  },[])
  async function revoke(id?:string){
    if(!confirm(id?"Remove access for "+id+"? This browser will need to pair again.":"Remove all paired browsers? Each will need to pair again."))return
    try{
      const response=id?await fetch("/admin/devices/"+id,{method:"DELETE"}):await fetch("/admin/revoke",{method:"POST"})
      if(!response.ok)throw Error()
      await refresh()
    }catch{warn("Could not remove access. Check the list again.")}
  }
  return <>
    <p style={{whiteSpace:"normal"}}>Each linked browser has its own ID. Match it in Desk settings on the device.</p>
    {error&&<p role="alert">{error}</p>}
    {list?.map(d=><div key={d.id} className="device">
      <div>
        <b>{d.name} · <code>{d.id}</code></b>
        <p>{d.online?<small>● Connected</small>:d.lastSeen?"Offline · Last seen "+date(d.lastSeen):"Offline · Last seen unknown"}</p>
        <p>Paired {date(d.paired)}</p>
        <p>Expires {date(d.expires)}</p>
      </div>
      <button onClick={()=>revoke(d.id)}>Remove</button>
    </div>)}
    {!list?<p>Checking connections…</p>:list.length===0?<p>No linked devices</p>:null}
    <button className="add" onClick={pair}><Plus/> Pair device</button>
    {!!list?.length&&<button onClick={()=>revoke()}>Revoke all devices</button>}
  </>
}
