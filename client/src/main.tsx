import {Component,lazy,Suspense,useState,useEffect,useRef,type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowUpRight,ArrowRight,ChevronDown,Sparkles,Layers,MapPin,ShieldCheck,CalendarDays,ChartColumn,Check,Users,Menu,X} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/space-grotesk/index.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import './style.css'
import Magnet from './Magnet'
import {demo,call,readStorage,authRedirectUrl,isAuthError,type Role,type State} from './core'
const Workspace=lazy(()=>import('./Workspace'))
const Pollen=lazy(()=>import('./Pollen'))
export class ErrorBoundary extends Component<{fallback?:ReactNode,children:ReactNode},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?(this.props.fallback??<p className="danger" role="alert">Something went wrong loading this view. Refresh and try again.</p>):this.props.children}
}
function useMedia(query:string){
 const [matches,set]=useState(()=>{try{return typeof matchMedia==='function'?matchMedia(query).matches:false}catch{return false}})
 useEffect(()=>{
  if(typeof matchMedia!=='function')return
  const mq=matchMedia(query)
  const on=(e:MediaQueryListEvent)=>set(e.matches)
  set(mq.matches)
  mq.addEventListener?.('change',on)
  return()=>mq.removeEventListener?.('change',on)
 },[query])
 return matches
}
export function Brand({onClick}:{onClick?:()=>void}){return <a className="brand" href="#" onClick={e=>{if(onClick){e.preventDefault();onClick()}}}><Layers size={31} strokeWidth={2.5}/>Campusync <span>AI</span></a>}
export function Modal({title,close,children}:{title:string,close:()=>void,children:React.ReactNode}){
const ref=useRef<HTMLDialogElement>(null)
useEffect(()=>{ref.current?.showModal()},[])
return <dialog ref={ref} aria-label={title} onCancel={close}><div className="row spread"><h2>{title}</h2><button type="button" className="quiet" aria-label="Close" onClick={close}><X/></button></div>{children}</dialog>}
const roles=['coordinator','staff','student'] as const
const descriptions=['Manage bookings, resolve conflicts and approve requests.','Find a room, request a slot and track preparations.','Follow your groups, find events and see changes.']
function Landing({enter}:{enter:(r?:Role)=>void}){
 const [choose,set]=useState(false),[menu,toggle]=useState(false),[tab,select]=useState(0)
 const start=()=>demo?set(true):enter()
 const reduced=useMedia('(prefers-reduced-motion: reduce)')
 const coarse=useMedia('(pointer: coarse)')
 const motion=!reduced&&!coarse&&readStorage('quality','Balanced')!=='Performance'
 useEffect(()=>{const ob=new IntersectionObserver(rows=>rows.forEach(r=>{if(r.isIntersecting)r.target.classList.add('show')}));document.querySelectorAll('.reveal').forEach(e=>ob.observe(e));return()=>ob.disconnect()},[])
 return <main className="landing">
 <header><Brand/><nav id="landing-nav" className={menu?'open':''} onClick={()=>toggle(false)}><a href="#platform">Platform</a><a href="#workflow">How it works</a><a href="#roles">For teams</a><a href="#faq">FAQ</a></nav><button onClick={start}>{demo?'Open demo':'Sign in'} <ArrowUpRight/></button><button className="hamb" aria-label="Navigation" aria-expanded={menu} aria-controls="landing-nav" onClick={()=>toggle(!menu)}><Menu/></button></header>
 <section className="hero"><img src="./campus.webp" fetchPriority="high" alt=""/>{motion&&<ErrorBoundary fallback={null}><Suspense fallback={null}><Pollen/></Suspense></ErrorBoundary>}
 <div className="intro"><div className="eyebrow"><Sparkles size={16}/> Intelligent campus scheduling</div>
 <h1><span>Right Event.</span> <span>Right Venue.</span><br/><em>Right Time.</em></h1>
 <p>Plan campus events, match venues and resolve scheduling conflicts with SYNC, your AI assistant.</p>
 <div className="row center"><Magnet disabled={!motion} magnetStrength={6} maxOffset={6}><button onClick={start}>{demo?'Explore demo':'Get started'} <ArrowRight/></button></Magnet><a className="btn secondary" href="#workflow">How it works <ChevronDown/></a></div></div></section>
 <section id="platform" className="section reveal"><small>THE PLATFORM</small><h2>One calendar for the whole campus.</h2><div className="bento">
 <article className="forest"><Sparkles/><h3>Meet SYNC</h3><p>Ask for a space in plain English. Compare times and see why each room fits.</p><div className="sample">“Find a hall for 120 students tomorrow from 10 to 11 AM.”<hr/><b>Maple Hall · 10 AM</b><br/>40 spare seats · Projector available</div><small>Illustrative proposal</small></article>
 <article><CalendarDays/><h3>Catch clashes early</h3><p>Check staff, student groups, room hours and setup buffers together.</p><div className="sample"><b>Illustrative schedule</b>{['09:00   Faculty forum','11:30   Design lab','14:00   Robotics demo'].map(t=><div className="row" key={t}><Check/>{t}</div>)}</div></article>
 <article><MapPin/><h3>Find a venue</h3><p>Filter by seats, location and equipment before sending a request.</p></article>
 <article><ChartColumn/><h3>See booking patterns</h3><p>Review demand across rooms and departments.</p><div className="bars">{[25,65,40,80,55,95,30].map(n=><i key={n} style={{height:n+'%'}}/>)}</div><small>Illustrative activity</small></article></div></section>
 <section id="workflow" className="section story"><h2>How it works</h2><div>{['Describe your event','Compare available slots','Review and confirm'].map((t,i)=><article key={t} className="reveal"><small>0{i+1}</small><h3>{t}</h3><p>{['Add expected attendance, groups, preferred time and equipment.','SYNC checks the calendar and ranks alternatives by fit and disruption.','A coordinator reviews changes. Affected users see updates in their inbox.'][i]}</p></article>)}</div></section>
 <section className="section reveal" id="roles"><Users/><h2>A space for every role.</h2><div className="row">{roles.map((r,i)=><button key={r} className={tab===i?'':'secondary'} onClick={()=>select(i)}>{r}</button>)}</div><h3>{descriptions[tab]}</h3><button onClick={()=>enter(demo?roles[tab]:undefined)}>{demo?'Try this role':'Sign in'} <ArrowRight/></button></section>
 <section id="faq" className="section"><ShieldCheck/><h2>Common questions</h2>{[['Who can confirm a booking?','Only a coordinator can confirm or change the official schedule. Staff submit requests and students have read-only access.'],['Can SYNC move a confirmed event?','SYNC suggests alternatives. A coordinator must explicitly confirm a change.'],['How are bookings checked?','Each occurrence is checked against venue, staff and mandatory group constraints before confirmation.']].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
 <footer><Brand/>CAMPUSYNC Experience 1.0<a href="#">Back to top ↑</a></footer>
 {demo&&choose&&<Modal title="Explore the demo" close={()=>set(false)}><p>Local sample data · Changes persist on this computer.</p>{roles.map((r,i)=><button key={r} className="role secondary" onClick={()=>enter(r)}><b>{r}</b>{descriptions[i]}<ArrowRight/></button>)}</Modal>}
 </main>
}
let authPromise:Promise<typeof import('@zcatalyst/auth/web')['zcAuth']>|undefined
async function getAuth(){
 if(!authPromise){
  authPromise=import('@zcatalyst/auth/web').then(async ({zcAuth})=>{
   await zcAuth.init()
   return zcAuth
  }).catch(err=>{authPromise=undefined;throw err})
 }
 return authPromise
}
function App(){
 const [state,update]=useState<State>(),[error,fail]=useState(''),[busy,setBusy]=useState(false)
 async function refresh(){
  try{const next=await call('state');update(next);return next as State}
  catch(e){if(isAuthError(e))update(undefined);throw e}
 }
 useEffect(()=>{refresh().catch(e=>{if(!isAuthError(e))fail(String(e?.message||e))})},[])
 useEffect(()=>{if(!state)return;const timer=setInterval(()=>{if(!document.hidden)refresh().catch(e=>fail(String(e?.message||e)))},30000);return()=>clearInterval(timer)},[!!state])
 useEffect(()=>{if(!demo)getAuth().catch(()=>{})},[])
 async function enter(role?:Role){
  try{
   setBusy(true);fail('')
   if(demo){
    await call('/demo/'+(role||'logout'),{})
    if(role)await refresh();else update(undefined)
   }else{
    const zcAuth=await getAuth()
    const redirect=authRedirectUrl()
    if(state){
     if(zcAuth.isIframeContext())await zcAuth.signOutViaPopup(redirect)
     else await zcAuth.signOut(redirect)
    }else{
     if(zcAuth.isIframeContext()){await zcAuth.signInViaPopup({redirectUrl:redirect,isHosted:true});await refresh()}
     else await zcAuth.hostedSignIn(redirect)
    }
   }
  }catch(e){fail(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
 }
 return <>{error.trim()&&<div role="alert" className="toast"><span>{error}</span><button type="button" className="quiet toast-close" aria-label="Dismiss error" onClick={()=>fail('')}><X size={16}/></button></div>}{!error.trim()&&busy&&<div role="status" className="toast">Connecting…</div>}{state?<ErrorBoundary><Suspense fallback={<p className="loading">Loading workspace…</p>}><Workspace s={state} refresh={refresh} logout={()=>enter()}/></Suspense></ErrorBoundary>:<Landing enter={enter}/>}</>
}
createRoot(document.getElementById('root')!).render(<App/>)
