import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { HubConnectionBuilder } from "@microsoft/signalr";
import { QRCodeSVG } from "qrcode.react";
import {

  TabletSmartphone,
  Plus,
  Volume2,
  VolumeX,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  X,
  AudioLines,
  Sun,
  RotateCcw,
  Star,
  Mail,
  CalendarDays,
} from "lucide-react";
import "./style.css";
import "@fontsource/kalam/latin-400.css";
import "@fontsource/kalam/latin-700.css";
import "./dashboard.css";
import {useResearch,Previews} from "./Research";
import {SystemMonitor,Weather,useLayout} from "./Plugins";
import {Devices} from "./Devices";
type App = {
  name: string;
  id: string;
  title: string;
  icon: string;
  active: boolean;
};
type Data = {
  desktop: number;
  desktopCount: number;
  windows: App[];
  favorites: string[];
  volume: number;
  muted: boolean;
  playing: boolean;
  song: string;
  artist: string;
  artwork?: string;
};
const hub = new HubConnectionBuilder().withUrl("/hub/deck").build();
const post = (path: string, data?: unknown, method = "POST") =>
  fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
function icon(a: App) {
  return (
    <img
      alt=""
      src={"/api/icons/" + a.icon}
      onError={(e) => (e.currentTarget.hidden = true)}
    />
  );
}
const colors=["#5761c9","#237767","#94448b","#a94355","#386592","#944d27","#54469b","#276983"]
function paint(id:string){
  return {backgroundColor:colors[parseInt(id.slice(-4),16)%colors.length]}
}
function Focus(){
  const [minutes,setMinutes]=useState(()=>{
    const saved=Number(localStorage.getItem("focusMinutes"))
    return Number.isInteger(saved)&&saved>=1&&saved<=240?saved:25
  })
  const [draft,setDraft]=useState(String(minutes))
  const dialog=React.useRef<HTMLDialogElement>(null)
  const [end,setEnd]=useState(0),[left,setLeft]=useState(minutes*60)
  useEffect(()=>{
    if(!end)return
    const timer=setInterval(()=>{
      const secs=Math.max(0,Math.ceil((end-Date.now())/1000))
      setLeft(secs)
      if(!secs)setEnd(0)
    },250)
    return ()=>clearInterval(timer)
  },[end])
  return <div className="focus">
    <button className="duration" aria-label="Set focus duration" onClick={()=>{setDraft(String(minutes));dialog.current?.showModal()}}>
      <svg viewBox="0 0 120 120" className="ring" aria-hidden="true">
        <defs><linearGradient id="arc" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#52ebad"/><stop offset=".5" stopColor="#47cfee"/><stop offset="1" stopColor="#c397ff"/></linearGradient></defs>
        <circle cx="60" cy="60" r="55" fill="none" stroke="#363640" strokeWidth="7"/>
        <circle cx="60" cy="60" r="55" fill="none" stroke="url(#arc)" strokeWidth="7" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1-left/(minutes*60)} transform="rotate(-90 60 60)"/>
        <text x="60" y="48" textAnchor="middle" fill="#67e8bf" fontSize="11" fontWeight="600">{left?"Focus":"Break"}</text>
        <text x="60" y="77" textAnchor="middle" fill="white" fontSize={left>=6000?20:24} fontWeight="600" style={{fontVariantNumeric:"tabular-nums"}}>{String(Math.floor(left/60)).padStart(2,"0")}:{String(left%60).padStart(2,"0")}</text>
      </svg>
    </button>
    <dialog ref={dialog}>
      <form onSubmit={e=>{
        e.preventDefault()
        const n=Number(draft)
        if(!Number.isInteger(n)||n<1||n>240)return
        localStorage.setItem("focusMinutes",String(n))
        setMinutes(n);setEnd(0);setLeft(n*60);dialog.current?.close()
      }}>
        <header><strong>Focus duration</strong><button type="button" aria-label="Cancel" onClick={()=>dialog.current?.close()}><X/></button></header>
        <div>{[15,25,45,60,90].map(n=><button type="button" aria-pressed={draft===String(n)} key={n} onClick={()=>setDraft(String(n))}>{n}</button>)}</div>
        <label>Minutes <input required type="number" inputMode="numeric" min="1" max="240" value={draft} onChange={e=>setDraft(e.target.value)}/></label>
        <button type="submit">{end||left!==minutes*60?"Save and reset timer":"Save duration"}</button>
      </form>
    </dialog>
    <div className="focus-actions"><button aria-label="Reset timer" onClick={()=>{setEnd(0);setLeft(minutes*60)}}><RotateCcw/></button>
    <button aria-label={end?"Pause timer":"Start timer"} onClick={()=>setEnd(end?0:Date.now()+(left||minutes*60)*1000)}>{end?<Pause/>:<Play/>}</button></div>
  </div>
}
function Deck() {
  const layout=useLayout()
  const [switching, setSwitching] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  useEffect(() => {
    // SignalR reconnects without replacing the JavaScript already running in Safari.
    const selector = 'script[type="module"][src]';
    const loaded = document.querySelector(selector)?.getAttribute("src");
    let checking = false;
    async function checkBuild() {
      if (!loaded || document.hidden || checking) return;
      checking = true;
      try {
        const response = await fetch("/", { cache: "no-store" });
        if (!response.ok) return;
        const page = new DOMParser().parseFromString(await response.text(), "text/html");
        const latest = page.querySelector(selector)?.getAttribute("src");
        if (latest) setUpdateReady(latest !== loaded);
      } catch {
        // The companion may still be restarting. Retry on the next interval.
      } finally {
        checking = false;
      }
    }
    const timer = setInterval(checkBuild, 60000);
    document.addEventListener("visibilitychange", checkBuild);
    window.addEventListener("pageshow", checkBuild);
    hub.onreconnected(checkBuild);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", checkBuild);
      window.removeEventListener("pageshow", checkBuild);
    };
  }, []);
  const [s, state] = useState<Data>(),
    [apps, catalog] = useState<App[]>([]),
    [online, connected] = useState(false);
  const [panel, show] = useState(""),
    [query, search] = useState(""),
    [message, tell] = useState(""),
    [time, clock] = useState(new Date());
  const research=useResearch(online,tell)
  const linked=research.data.status==="linked"
  const [held,setHeld]=useState(false)
  const [pairing, pair] = useState<{ remote: string; code: string; fingerprint?:string }>(),
    [pin, input] = useState(""),
    [needs, auth] = useState(false);
  const [match, setMatch] = useState("");
  useEffect(()=>{
    if(panel!=="Pair device") return;
    const timer=setInterval(async()=>{
      const response=await fetch("/admin/pending");
      if(response.ok)setMatch((await response.json()).number||"");
    },900);
    return ()=>clearInterval(timer);
  },[panel]);
  const [volume, drag] = useState<number>(),
    [awake, wake] = useState(false);
  useEffect(() => {
    let busy = false;
    async function connect() {
      if (busy || hub.state !== "Disconnected") return;
      busy = true;
      try {
        const r = await fetch("/api/apps");
        if (r.status === 401) {
          auth(true);
          return;
        }
        catalog(await r.json());
        await hub.start();
        auth(false);
      } catch {
        connected(false);
      } finally {
        busy = false;
      }
    }
    hub.on("state", (data: Data) => {
      state(data);
      connected(true);
    });
    hub.onclose(() => {
      connected(false);
      show("");
      drag(undefined);
    });
    connect();
    setInterval(() => {
      clock(new Date());
      connect();
    }, 2000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) connect();
    });
  }, []);
  useEffect(() => {
    const t = setTimeout(() => tell(""), 3500);
    return () => clearTimeout(t);
  }, [message]);
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let disposed=false
    async function hold() {
      if (awake && !document.hidden)
        try {
          lock = await navigator.wakeLock.request("screen");
          if(disposed){await lock.release();return}
          setHeld(!lock.released)
          lock.addEventListener("release",()=>{if(!disposed)setHeld(false)})
          tell("Keeping the screen awake")
        } catch {
          wake(false);
          tell("Keep awake unavailable");
        }
    }
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      document.removeEventListener("visibilitychange", hold);
      disposed=true
      setHeld(false)
      void lock?.release();
    };
  }, [awake]);
  async function act(cmd: string, id = "", value = 0) {
    if (!online) return;
    try {
      tell((await hub.invoke("Act", cmd, id, value)) || "");
    } catch {
      tell("Connection interrupted");
    }
  }
  async function save(id: string) {
    const ids = s!.favorites;
    const favorites = ids.includes(id)
      ? ids.filter((i) => i !== id)
      : [...ids, id];
    if (!(await post("/api/favorites", favorites, "PUT")).ok)
      tell("Could not save. Maximum 20 favorites.");
  }
  if (needs)
    return (
      <main>
        <img src="/djresearch-180.png" style={{width:88,borderRadius:20}} alt=""/>
        <h1>Pair with DjResearch</h1>
        {match ? <><h1>{match}</h1><p>Approve this number on your PC within two minutes.</p>
        <button onClick={()=>{setMatch("");input("")}}>Start over</button></> : <>
        <p>Enter the six digits shown on your PC.</p>
        <input
          aria-label="Code"
          inputMode="numeric"
          maxLength={6}
          value={pin}
          onChange={(e) => input(e.target.value)}
        />
        <button
          onClick={async () => {
            const response=await post("/api/pair", { code: pin });
            if (response.ok) setMatch((await response.json()).number);
            else tell("Check the code or generate a new one.");
          }}
        >
          Connect
        </button>
        </>}
        {message}
      </main>
    );
  const groups = new Map<string, App[]>();
  for (const w of [...(s?.windows || [])].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id)))
    groups.set(w.icon, [...(groups.get(w.icon) || []), w]);
  const favorites =
    s?.favorites
      .map((id) => apps.find((a) => a.id === id))
      .filter((a): a is App => !!a) || [];
  const running=<section className="running">
          <h2>
            Running <span>{groups.size}</span>
          </h2>
          <div className="row">
            {[...groups].map(([key, list]) => (
              <button
                key={key}
                style={paint(key)}
                className={
                  "tile " + (list.some((w) => w.active) ? "active" : "")
                }
                onClick={() =>
                  list.length === 1 ? (show(""),act("focus", list[0].id)) : show(key)
                }
              >
                {icon(list[0])}
                <b>{list[0].name}</b>
                {list.length > 1 && <em>{list.length}</em>}
              </button>
            ))}
            {!groups.size && (
              <p>{online ? "No visible windows" : "Looking for your PC…"}</p>
            )}
          </div>
        </section>
  return (
    <main className={favorites.length?"dashboard has-pins":"dashboard"} style={research.url?{backgroundImage:"linear-gradient(#10101388,#101013bb),url("+research.url+")",backgroundSize:"cover",backgroundPosition:"center"}:undefined}>
      {research.modal}
      {layout.editor}
      {updateReady && (
        <button className="update-ready" onClick={() => location.reload()}>
          <RotateCcw /> Update DjResearch
        </button>
      )}
      <header>
        <button className="apps-toggle" title="DjResearch · Running apps" aria-label="Running apps" onClick={()=>show("Running apps")}><img alt="" src="/djresearch-180.png"/></button>
        {layout.button}
        <strong>DjResearch</strong>
        <small>{online ? "● Connected" : "○ Connecting"}</small>
        <nav className="desktops" aria-label="Windows desktops">
          {[1,2,3].map(n=><button key={n}
            aria-label={"Desktop "+n}
            aria-pressed={s?.desktop===n}
            disabled={!online || switching || n>(s?.desktopCount||0)}
            onClick={async()=>{
              if(n===s?.desktop)return;
              setSwitching(true);
              try{await act("desktop","",n)}finally{setSwitching(false)}
            }}>{n}</button>)}
        </nav>
        <button aria-label="Edit favorites" onClick={()=>{search("");show("Favorites")}} disabled={!online}><Star/></button>
        {research.tools}
        <button
          className="wake"
          title="Keep screen awake"
          aria-label="Keep screen awake"
          aria-pressed={held}
          onClick={() => {if(awake)tell("Normal screen sleep restored");wake(!awake)}}
        >
          <Sun />
          <label>{held?"Awake":"Keep on"}</label>
        </button>
        {location.port === "5180" && (
          <button
            aria-label="Connected devices"
            title="Connected devices"
            onClick={()=>show("Connected devices")}
          >
            <TabletSmartphone />
          </button>
        )}
      </header>
      {favorites.length>0&&<nav className="pins" aria-label="Pinned apps">
        {favorites.map(a=><button key={a.id} aria-label={a.name} title={a.name} disabled={!online} onClick={()=>act("launch",a.id)}>
          <span>{a.name.slice(0,1)}</span>{icon(a)}
        </button>)}
      </nav>}
      <fieldset disabled={!online}>
        {layout.render({
          apps:running,
          favorites:<section className="favorites"><div className="row">{favorites.map((a) => (
              <button key={a.id} style={paint(a.id)} onClick={() => act("launch", a.id)}>
                {icon(a)}
                <b>{a.name}</b>
              </button>
            ))}
            <button
              className="add"
              onClick={() => {
                show("Favorites");
                search("");
              }}
            >
              <Plus />
              {favorites.length ? "Edit" : "Add apps"}
            </button>
          </div>
        </section>,
          inbox:<Previews type="mail" data={research.data} act={act}/>,
          calendar:<Previews type="calendar" data={research.data} act={act}/>,
          clock:<div className="clock">
          <time><i>{String(time.getHours()).padStart(2,"0")}</i><span>:</span>{String(time.getMinutes()).padStart(2,"0")}</time>
          <div><b>{time.toLocaleDateString(undefined,{weekday:"long"})}</b>{time.toLocaleDateString(undefined,{month:"long",day:"numeric"})}</div>
        </div>,
          focus:<Focus/>,
          weather:<Weather/>,
          system:<SystemMonitor/>
        })}
        {layout.toolbar||<footer>
          <article>
            <AudioLines color="var(--mint)" size={36} />
            <div className="track">
              {s?.artwork && <img key={s.artwork} src={"/api/artwork/"+s.artwork} alt="" onError={e=>e.currentTarget.hidden=true}/>}
              <b>{s?.song || "Nothing playing"}</b>
              <p>{s?.artist || "Media controls"}</p>
            </div>
            <button aria-label="Previous" onClick={() => act("prev")}>
              <SkipBack />
            </button>
            <button
              className="play"
              aria-label="Play or pause"
              onClick={() => act("play")}
            >
              {s?.playing ? <Pause /> : <Play />}
            </button>
            <button aria-label="Next" onClick={() => act("next")}>
              <SkipForward />
            </button>
          </article>
          <article>
            <button aria-label="Mute" onClick={() => act("mute")}>
              {s?.muted ? <VolumeX /> : <Volume2 />}
            </button>
            <div>
              <b>Master volume</b>
              <p>
                {s?.muted
                  ? "Muted"
                  : (s?.volume ?? -1) < 0
                    ? "No output"
                    : (volume ?? s?.volume) + "%"}
              </p>
            </div>
            <input
              type="range"
              aria-label="Volume"
              disabled={(s?.volume ?? -1) < 0}
              value={volume ?? s?.volume ?? 0}
              onChange={(e) => drag(+e.target.value)}
              onPointerUp={(e) => {
                act("volume", "", +e.currentTarget.value);
                drag(undefined);
              }}
              onPointerCancel={() => drag(undefined)}
              onKeyUp={(e) => {
                act("volume", "", +e.currentTarget.value);
                drag(undefined);
              }}
            />
          </article>
        </footer>}
      </fieldset>
      {panel && (
        <aside onClick={() => show("")}>
          <section role="dialog" onClick={(e) => e.stopPropagation()}>
            <header>
              <strong>{groups.get(panel)?.[0].name || panel}</strong>
              <button aria-label="Close" onClick={() => show("")}>
                <X />
              </button>
            </header>
            {panel === "Running apps" ? running : panel === "Connected devices" ? <Devices pair={async()=>{
              pair(await (await post("/admin/code")).json());
              setMatch("");show("Pair device");
            }}/> : panel === "Pair device" ? (
              <>
                {pairing?.remote ? (
                  <>
                    <QRCodeSVG
                      value={"https://" + pairing.remote}
                      marginSize={3}
                    />
                    <p>https://{pairing.remote}</p>
                    {match ? <>
                      <strong>Does your iPad show {match}?</strong>
                      <button className="add" onClick={async()=>{
                        const ok=(await post("/admin/approve",{code:match})).ok;
                        show("");tell(ok?"Device linked":"Request expired");
                      }}>Approve matching device</button>
                    </>:<>
                      {pairing.fingerprint && <div style={{overflowWrap:"anywhere"}}>Verify the certificate SHA-256 before pairing<br/>{pairing.fingerprint}</div>}
                      <h1>{pairing.code}</h1>
                      <p>Valid for two minutes</p>
                    </>}
                    <button onClick={async()=>{pair(await (await post("/admin/code")).json());setMatch("")}}>Reset pairing code</button>
                  </>
                ) : (
                  <p>
                    Local mode. Start DjResearch with the private sharing script to
                    connect your iPad.
                  </p>
                )}
                <button onClick={()=>show("Connected devices")}>Back to devices</button>
              </>
            ) : panel === "Favorites" ? (
              <>
                <input
                  placeholder="Search Start menu"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                {apps
                  .filter((a) =>
                    a.name.toLowerCase().includes(query.toLowerCase()),
                  )
                  .map((a) => (
                    <button key={a.id} onClick={() => save(a.id)}>
                      {icon(a)}
                      {a.name}
                      <small>
                        {s?.favorites.includes(a.id) ? "Pinned" : "Add"}
                      </small>
                    </button>
                  ))}
              </>
            ) : (
              groups.get(panel)?.map((w) => (
                <button
                  key={w.id}
                  onClick={() => {
                    show("");
                    act("focus", w.id);
                  }}
                >
                  {w.title}
                </button>
              )) || <p>Window closed</p>
            )}
          </section>
        </aside>
      )}
      {message && <output>{message}</output>}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Deck />);

