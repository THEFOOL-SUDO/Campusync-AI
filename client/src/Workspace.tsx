import {lazy,Suspense,useState,useEffect,useRef} from 'react'
import {Bell,Plus,LogOut,Search,Sparkles,Home,CalendarDays,MapPin,Users,ChartNoAxesColumn,ClipboardList,Settings,History,Clock,CheckCircle,ChevronRight} from 'lucide-react'
import {Brand,ErrorBoundary,Modal} from './main'
import {call,demo,fresh,fmt,formatCountdown,iso,local,readStorage,writeStorage,type Booking,type State,type User,type Venue,type Plan,type Request} from './core'
import {Editor,Member,VenueEdit,Options,Input,Blocks,blank} from './Editor'
import Reports,{metrics} from './Reports'
import Papa from 'papaparse'
const Calendar=lazy(()=>import('./Calendar'))
const icons={Overview:Home,Calendar:CalendarDays,Requests:ClipboardList,Venues:MapPin,People:Users,Reports:ChartNoAxesColumn,SYNC:Sparkles,Inbox:Bell,Audit:History,Settings}
type Page=keyof typeof icons
type Panel={title:string,edit?:Booking,target?:string,r?:Request,v?:Venue,u?:User,e?:Booking}
function SimpleForm({label,initial='',disabled=false,resetOnSave=true,onSubmit}:{label:string,initial?:string,disabled?:boolean,resetOnSave?:boolean,onSubmit:(val:string)=>Promise<boolean>}){
 const [val,setVal]=useState(initial)
 useEffect(()=>{setVal(initial)},[initial])
 return <form className="row" onSubmit={async e=>{e.preventDefault();const trimmed=val.trim();if(!trimmed)return;const ok=await onSubmit(trimmed);if(ok&&resetOnSave)setVal('')}}><input aria-label={label} placeholder={label} required disabled={disabled} value={val} onChange={e=>setVal(e.target.value)}/><button disabled={disabled}>{label}</button></form>
}
export default function Workspace({s,refresh,logout}:{s:State,refresh:()=>Promise<State>,logout:()=>void}){
 const [page,set]=useState<Page>('Overview'),[q,search]=useState(''),[searchQ,setSearchQ]=useState(''),[dept,filter]=useState(''),[group,pick]=useState(''),[mine,personal]=useState(false),[today,day]=useState(false),[reqStatus,setReqStatus]=useState('All')
 const [modal,show]=useState<Panel>(),[msg,tell]=useState(''),[error,fail]=useState(''),[busy,wait]=useState(false),[prompt,ask]=useState(''),[externalConsent,setExternalConsent]=useState(false),[seats,min]=useState(0)
 const [batch,queue]=useState<string[]>([]),[batchResult,propose]=useState<{feasible:boolean,results:(Plan&{event:Booking,selected?:Booking})[]}>()
 const [blocks,block]=useState(s.me.blocks),[weights,weight]=useState(s.weights)
 const [theme,paint]=useState(()=>readStorage('theme','Light')),[quality,qualitySet]=useState(()=>readStorage('quality','Balanced')),[zone,setZone]=useState(()=>readStorage('zone','Asia/Kolkata'))
 const [rows,preview]=useState<Venue[]>([]),[closure,simulate]=useState<(Plan&{event:Booking})[]>([])
 const lock=useRef(false),revision=useRef(s.version)
 const admin=s.me.role==='coordinator',student=s.me.role==='student'
 const pages=(Object.keys(icons) as Page[]).filter(x=>admin||!['People','Reports','Audit'].includes(x)&&(!student||!['Requests','Venues'].includes(x)))
 const now=iso(Date.now()),venue=(id:string)=>s.venues.find(v=>v.id===id)?.name||id,who=(id:string)=>s.users.find(x=>x.id===id)?.name||id
 const matchesQuery=(e:Booking,term:string)=>[e.title,e.department,e.description,venue(e.venue),e.organizer].join(' ').toLowerCase().includes(term.toLowerCase())
 const events=s.events.filter(e=>(!mine||e.staff.includes(s.me.id))&&(!dept||e.department===dept)&&(!group||e.groups.includes(group))&&(!today||local(e.start).slice(0,10)===local(now).slice(0,10))&&matchesQuery(e,q)).sort((a,b)=>a.start.localeCompare(b.start))
 const commandEvents=s.events.filter(e=>matchesQuery(e,searchQ)).sort((a,b)=>a.start.localeCompare(b.start))
 const active=events.filter(e=>e.end>now&&e.status==='Scheduled')
 const kpi=metrics(s,now),unread=s.alerts.filter(a=>!a.read).length
 const open=(p?:Panel)=>{fail('');revision.current=s.version;show(p)}
 const go=(p:Page)=>{open();search('');setSearchQ('');filter('');pick('');day(false);personal(false);set(p)}
 const edit=(e=fresh(s),target?:string,r?:Request)=>open({title:target?'Change booking':admin?'New event':'Event request',edit:e,target,r})
 const detail=(e:Booking)=>open({title:e.title,e})
 useEffect(()=>{
  const isDark=theme==='Dark'
  document.documentElement.classList.toggle('Dark',isDark)
  document.body.classList.toggle('Dark',isDark)
  const meta=document.querySelector('meta[name="theme-color"]')
  if(meta)meta.setAttribute('content',isDark?'#101d1b':'#f5f9ef')
  return()=>{
   document.documentElement.classList.remove('Dark')
   document.body.classList.remove('Dark')
   if(meta)meta.setAttribute('content','#f5f9ef')
  }
 },[theme])
 const blocksSig=JSON.stringify(s.me.blocks),weightsSig=JSON.stringify(s.weights)
 useEffect(()=>{block(JSON.parse(blocksSig))},[blocksSig])
 useEffect(()=>{weight(JSON.parse(weightsSig))},[weightsSig])
 useEffect(()=>{
  const pendingIds=new Set(s.requests.filter(x=>x.status==='Pending'&&x.kind==='Create').map(x=>x.id))
  queue(prev=>{const next=prev.filter(id=>pendingIds.has(id));return next.length===prev.length?prev:next})
 },[s.requests])
 useEffect(()=>{
  const key=(ev:KeyboardEvent)=>{
   if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='k'){
    ev.preventDefault();setSearchQ('');fail('');revision.current=s.version;show({title:'Search'})
   }
  }
  window.addEventListener('keydown',key)
  return()=>window.removeEventListener('keydown',key)
 },[])
 useEffect(()=>{if(msg){const id=setTimeout(()=>tell(''),3200);return()=>clearTimeout(id)}},[msg])
 async function save(op:string,b:object,keepOpen=false):Promise<boolean>{
  if(s.readOnly){fail('Development is read-only. No changes were made.');return false}
  if(lock.current)return false
  lock.current=true;wait(true);fail('')
  try{
   await call(op,{...b,version:modal?revision.current:s.version})
   const next=await refresh()
   if(keepOpen&&op==='tasks'){
    const updated=next.events.find(x=>x.id===(b as {id?:string}).id)
    if(updated){revision.current=next.version;show(prev=>prev?{...prev,e:updated}:prev)}
   }else{
    open()
   }
   tell(op==='sync'?'Response ready':'Saved')
   if(op==='sync')ask('')
   if(op==='venues')preview([])
   return true
  }catch(err){
   fail(err instanceof Error?err.message:String(err))
   await refresh().catch(()=>{})
   return false
  }finally{wait(false);lock.current=false}
 }
 function downloadTemplate(){
  const csv='name,type,location,capacity,facilities\r\nMain Seminar Hall,Seminar hall,Block A,120,Projector|Microphone\r\n'
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8'})
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a')
  link.href=url;link.download='campusync-venues-template.csv';link.click()
  URL.revokeObjectURL(url)
 }
 const controls=<div className="row filters"><input aria-label="Search events" value={q} placeholder="Search events" onChange={e=>search(e.target.value)}/><Input name="Department" choices={['',...s.departments]} value={dept} on={filter}/><Input name="Group" choices={['',...s.groups]} value={group} on={pick}/>{!student&&<button className={mine?'':'secondary'} onClick={()=>personal(!mine)}>Assigned to me</button>}<button className={today?'':'secondary'} onClick={()=>day(!today)}>Today</button></div>
 const card=(e:Booking)=><button className="event secondary" key={e.id} onClick={()=>detail(e)}><span className="date">{local(e.start).slice(8,10)}<small>{new Date(e.start).toLocaleString('en',{month:'short',timeZone:'Asia/Kolkata'})}</small></span><span><b>{e.title}</b><small>{fmt(e.start,zone)} · {venue(e.venue)}</small></span><span className="pill">{e.status==='Cancelled'?'Cancelled':e.category}</span><ChevronRight/></button>
 const e=modal?.e,r=modal?.r
 const manage=e&&(admin||(!student&&(e.staff.includes(s.me.id)||e.owner===s.me.id)))&&e.status==='Scheduled'&&e.end>now
 const warning=error&&<p className="danger" role="alert">{error}</p>
 const modalKey=modal?[modal.title,modal.target,modal.r?.id,modal.v?.id,modal.u?.id,modal.e?.id].filter(Boolean).join(':'):''
 const statusTabs=['All',...new Set(['Pending','Approved','Rejected','Cancelled',...s.requests.map(x=>x.status)])]
 const filteredRequests=[...s.requests].filter(x=>reqStatus==='All'||x.status===reqStatus).sort((a,b)=>(s.weights[b.data.category]||0)-(s.weights[a.data.category]||0))
 const blocksInvalid=blocks.some(b=>!b.start||!b.end||Date.parse(b.end)<=Date.parse(b.start))
 return <div className={'app '+theme+' '+quality}>
 <aside><Brand onClick={()=>go('Overview')}/><div className="identity">{demo?'Local demo · ':''}{s.me.role}</div><nav>{pages.map(p=>{const Icon=icons[p];return <button key={p} aria-current={p===page?'page':undefined} onClick={()=>go(p)}><Icon/>{p}{p==='Inbox'&&unread?' ('+unread+')':''}</button>})}</nav><button aria-label="Sign out" onClick={logout}><LogOut/>Sign out</button></aside>
 <main className="desk"><div className="row spread toolbar"><button className="secondary" onClick={()=>{setSearchQ('');open({title:'Search'})}}><Search/>Search <kbd>Ctrl K</kbd></button><div className="row"><button className="quiet" onClick={()=>go('Inbox')} aria-label={unread?`Notifications (${unread} unread)`:'Notifications'}><Bell/>{unread||''}</button><button className="avatar" aria-label="Profile and settings" onClick={()=>go('Settings')}>{s.me.name.slice(0,1)}</button></div></div>
 <div className="row spread"><h1>{page==='Overview'?'Hello, '+s.me.name.split(' ')[0]:page}</h1>{!student&&<button onClick={()=>edit()}><Plus/>{admin?'New event':'New request'}</button>}</div>
 {s.readOnly&&<p className="notice" role="status">Development · Read-only mode. Simulations are available. Changes and SYNC chat are disabled.</p>}{!modal&&warning}{msg&&<div className="toast" role="status"><CheckCircle/>{msg}</div>}
 <section className="page" key={page}>
 {page==='Overview'&&<>
 <div className="stats">{Object.entries(student?{Upcoming:kpi.Upcoming,'In progress':kpi.Active,Unread:unread}:admin?kpi:{Assigned:s.events.filter(x=>x.staff.includes(s.me.id)).length,Pending:kpi.Pending,Conflicts:kpi.Conflicts}).map(([k,v])=><article key={k}><small>{k}</small><strong>{v}</strong></article>)}</div>
 <div className="columns"><div><h2>On the calendar</h2>{controls}{active.slice(0,10).map(card)}{!active.length&&<p>No upcoming matches.</p>}<button className="quiet" onClick={()=>go('Calendar')}>Full calendar →</button></div>
 <div><article className="forest"><Sparkles/><h3>Ask SYNC</h3><p>{student?'See what’s coming up.':'Compare room options and check for clashes.'}</p><button className="secondary" onClick={()=>go('SYNC')}>Open assistant</button></article><h3>Latest updates</h3>{s.alerts.slice(0,4).map(x=><p key={x.id}>{x.text}</p>)}{!s.alerts.length&&<p>No updates yet.</p>}</div></div></>}
 {page==='Calendar'&&<>{controls}<ErrorBoundary><Suspense fallback={<p>Loading calendar…</p>}><Calendar admin={admin} events={events} detail={detail} edit={ev=>edit(ev,ev.id)}/></Suspense></ErrorBoundary><h2>Event history</h2>{events.map(card)}{!events.length&&<p>No events match the current filters.</p>}</>}
 {page==='Requests'&&<>{admin&&<article><h2>Compare pending events</h2><p>Select up to eight requests. The simulation allocates one slot at a time in priority order and leaves confirmed events unchanged.</p>
<button disabled={!batch.length} onClick={async()=>{try{propose(await call('simulate',{batch:s.requests.filter(x=>x.status==='Pending'&&batch.includes(x.id)).sort((a,b)=>(s.weights[b.data.category]||0)-(s.weights[a.data.category]||0)).map(x=>x.data)}));open({title:'Combined simulation'})}catch(err){fail(err instanceof Error?err.message:String(err))}}}>Simulate selection ({batch.length})</button></article>}
 <div className="row tabs" role="tablist" aria-label="Filter requests by status">{statusTabs.map(st=><button key={st} role="tab" aria-selected={reqStatus===st} className={reqStatus===st?'':'secondary'} onClick={()=>setReqStatus(st)}>{st}</button>)}</div>
 {!filteredRequests.length&&<p>No requests found.</p>}{filteredRequests.map(req=><article key={req.id}>{admin&&req.kind==='Create'&&req.status==='Pending'&&<label className="check"><input type="checkbox" checked={batch.includes(req.id)} disabled={batch.length>=8&&!batch.includes(req.id)} onChange={ev=>queue(ev.target.checked?[...batch,req.id]:batch.filter(id=>id!==req.id))}/>Include in simulation</label>}<small>{req.status} · {req.kind} · Priority {s.weights[req.data.category]??0}</small><h3>{req.data.title}</h3><p>{venue(req.data.venue)} · {fmt(req.data.start,zone)} – {fmt(req.data.end,zone)} · {req.data.weeks} week(s)</p><p>{req.data.description} {req.data.priorityNote} {req.reason}</p><p>Submitted {fmt(req.created,zone)}{req.closed?' → '+req.status+' '+fmt(req.closed,zone):''}</p>
 {req.issues.map((x,i)=><p key={i} className="danger">{x.reason}</p>)}
 {req.status==='Pending'&&<div className="row">{admin?<button onClick={()=>open({title:'Review request',r:req})}>Review</button>:req.kind!=='Cancel'&&<button onClick={()=>edit(req.data,req.target,req)}>Edit request</button>}{admin&&req.kind!=='Cancel'&&<button className="secondary" onClick={()=>edit(req.data,req.target,req)}>Adjust and approve</button>}</div>}</article>)}</>}
 {page==='Venues'&&<><div className="row"><Input name="Search location or equipment" value={q} on={search}/><Input name="Minimum seats" type="number" min={0} value={seats} on={x=>min(Math.max(0,+x||0))}/>{admin&&<><button disabled={s.readOnly} onClick={()=>open({title:'New venue',v:blank})}>Add venue</button><button className="secondary" disabled={s.readOnly} onClick={()=>open({title:'Import venues'})}>Import CSV</button></>}</div>
 <div className="bento">{s.venues.filter(v=>v.capacity>=seats&&[v.location,v.name,v.type,...v.facilities].join(' ').toLowerCase().includes(q.toLowerCase())).map(v=><article key={v.id}><small>{v.type} · {v.capacity} seats · {v.active?'Active':'Inactive'}</small><h3>{v.name}</h3><p>{v.location} · {v.floor} · {v.access}</p><p>{v.open} – {v.close} IST · {v.facilities.join(', ')}</p><details><summary>Bookings and closures</summary>{v.blocks.map(b=><p key={b.start}>Closed {fmt(b.start,zone)} – {fmt(b.end,zone)}</p>)}{s.events.filter(ev=>ev.venue===v.id).map(card)}</details>
 <div className="row"><button onClick={()=>edit({...fresh(s),venue:v.id})}>Check a slot</button>{admin&&<><button className="secondary" disabled={s.readOnly} onClick={()=>open({title:'Edit venue',v})}>Edit</button><button className="quiet" onClick={async()=>{try{simulate(await call('simulate',{closed:v.id}));open({title:'Simulated closure'})}catch(err){fail(err instanceof Error?err.message:String(err))}}}>Simulate closure</button></>}</div></article>)}</div></>}
 {page==='People'&&<><article><h2>Departments</h2><p>{s.departments.join(' · ')||'None configured'}</p><SimpleForm label="Add department" disabled={busy||s.readOnly} onSubmit={name=>save('departments',{name})}/><h2>Groups</h2><p>{s.groups.join(' · ')||'None configured'}</p><SimpleForm label="Add group" disabled={busy||s.readOnly} onSubmit={name=>save('groups',{name})}/></article><button disabled={s.readOnly} onClick={()=>open({title:'Approve member'})}>Approve member</button>{s.users.map(u=><button key={u.id} className="role secondary" onClick={()=>open({title:'Member access',u})}><b>{u.name} · {u.role}</b>{u.active?'Active':'Inactive'} · {u.groups.join(', ')}</button>)}</>}
 {page==='Reports'&&<Reports s={s}/>}
 {page==='SYNC'&&<><article className="forest"><Sparkles/><h2>What are you planning?</h2><p>{s.external?'Gemini will receive your prompt only when consent is checked below. Exclude private information.':'Local language tools'} · Proposals require review</p><div className="row">{['Upcoming events',...student?[]:['Schedule a workshop for 80 students tomorrow from 10 AM to 12 PM','Explain the recommendation'],...admin?['Show conflicts']:[]].map(x=><button key={x} type="button" className="secondary" onClick={()=>ask(x)}>{x}</button>)}</div></article><form className="row" onSubmit={ev=>{ev.preventDefault();if(s.external&&!externalConsent){fail('Confirm external AI processing before sending.');return}save('sync',{prompt,external:s.external&&externalConsent})}}><input required maxLength={500} disabled={busy||s.readOnly} value={prompt} onChange={ev=>ask(ev.target.value)} placeholder="Ask SYNC" aria-label="Ask SYNC"/><button disabled={busy||s.readOnly||(s.external&&!externalConsent)}>Ask SYNC</button></form>
 {s.external&&<label className="check"><input type="checkbox" checked={externalConsent} onChange={ev=>setExternalConsent(ev.target.checked)}/>Allow sending this prompt to Gemini (exclude private information)</label>}
 {!s.chats.length&&<p>No conversations yet.</p>}{s.chats.map((c,i)=><article key={`${i}:${c.time}:${c.prompt.slice(0,20)}`}><b>{c.prompt}</b><p>{c.text}</p>{c.events?.map((x,j)=><p key={`${x.id||j}:${x.title}:${x.start}`}>{x.title} · {fmt(x.start,zone)}</p>)}<small>✓ {c.tools.join(' → ').replaceAll('_',' ')}</small>{c.data&&<Options s={s} p={c} choose={x=>edit({...c.data!,start:x.start,end:x.end,venue:x.venue},c.target)}/>}</article>)}</>}
 {page==='Inbox'&&<>{admin&&<SimpleForm label="Post announcement" disabled={busy||s.readOnly} onSubmit={text=>save('announce',{text})}/>}<button disabled={!unread||busy||s.readOnly} onClick={()=>save('read',{})}>Mark all read</button>{s.alerts.map(a=><article key={a.id}><small>{!a.read&&'● New · '}{fmt(a.time,zone)}</small><p>{a.text}</p></article>)}{!s.alerts.length&&<p>No notifications yet.</p>}</>}
 {page==='Audit'&&<>{!s.audit.length&&<p>No audit records yet.</p>}{s.audit.map((a,i)=><details key={`${i}:${a.time}:${a.action}`}><summary>{fmt(a.time,zone)} · {who(a.actor)} · {a.action}</summary><pre>{JSON.stringify(a,null,2)}</pre></details>)}</>}
 {page==='Settings'&&<><article><h2>My profile</h2><SimpleForm label="Update name" initial={s.me.name} resetOnSave={false} disabled={busy||s.readOnly} onSubmit={name=>save('profile',{name})}/><div className="grid"><Input name="Theme" choices={['Light','Dark']} value={theme} on={x=>{writeStorage('theme',x);paint(x)}}/><Input name="Graphics" choices={['Performance','Balanced','Immersive']} value={quality} on={x=>{writeStorage('quality',x);qualitySet(x)}}/><Input name="Display time zone" choices={['Asia/Kolkata','UTC','Europe/London','America/New_York']} value={zone} on={x=>{writeStorage('zone',x);setZone(x)}}/></div><p>Calendar grid and forms always use Indian Standard Time.</p></article>
 {!student&&<article><Blocks blocks={blocks} disabled={busy||s.readOnly} on={block}/><button disabled={busy||s.readOnly||blocksInvalid} onClick={()=>save('availability',{blocks})}>Save availability</button></article>}
 {admin&&<article><h2>Priority weights</h2><div className="grid">{Object.entries(weights).map(([k,v])=><Input key={k} name={k} type="number" disabled={busy||s.readOnly} value={v} on={x=>weight({...weights,[k]:+x})}/>)}</div><button disabled={busy||s.readOnly} onClick={()=>save('policy',{weights})}>Update policy</button></article>}</>}
 </section></main>
 {modal&&<Modal title={modal.title} close={()=>open()} key={modalKey}>{warning}
 {modal.edit&&<Editor s={s} initial={modal.edit} target={modal.target} requestId={modal.r?.id} save={save} busy={busy} readOnly={s.readOnly}/>}
 {modal.v&&<VenueEdit v={modal.v} departments={s.departments} save={save} busy={busy} readOnly={s.readOnly}/>}
 {(modal.u||modal.title==='Approve member')&&<Member s={s} u={modal.u} save={save} busy={busy} readOnly={s.readOnly}/>}
 {modal.title==='Search'&&<><input autoFocus aria-label="Search" placeholder="Search pages or events" value={searchQ} onChange={ev=>setSearchQ(ev.target.value)}/><div className="row">{pages.filter(p=>p.toLowerCase().includes(searchQ.toLowerCase())).map(p=><button key={p} onClick={()=>go(p)}>{p}</button>)}</div>{commandEvents.map(card)}{!commandEvents.length&&<p>No matching events.</p>}</>}
 {modal.title==='Import venues'&&<><p>CSV headers · name,type,location,capacity,facilities. Separate equipment with |. Defaults 08:00–18:00 IST.</p><button type="button" className="secondary" onClick={downloadTemplate}>Download template</button><input type="file" accept=".csv" aria-label="Venue CSV" disabled={s.readOnly} onChange={async ev=>{preview([]);const f=ev.target.files?.[0];if(!f||f.size>100000)return fail('Use a CSV below 100 KB');const result=Papa.parse<Record<string,string>>(await f.text(),{header:true,skipEmptyLines:true});const list=result.data.map(x=>({...blank,name:(x.name||'').trim(),type:(x.type||'').trim(),location:(x.location||'').trim(),capacity:Number((x.capacity||'').trim()),facilities:(x.facilities||'').split('|').map(t=>t.trim()).filter(Boolean)}));if(result.errors.length||!list.length||list.length>100||list.some((x,i)=>!x.name||!x.type||!x.location||!Number.isInteger(x.capacity)||x.capacity<1||[...s.venues,...list.slice(0,i)].some(v=>v.name.toLowerCase()===x.name.toLowerCase())))return fail('Invalid or duplicate venue. Check headers, seats and 100-row limit.');fail('');preview(list)}}/>{rows.map(v=><p key={v.name}>{v.name} · {v.type} · {v.location} · {v.capacity} · {v.facilities.join(', ')}</p>)}<button disabled={!rows.length||busy||s.readOnly} onClick={()=>save('venues',{rows})}>Import {rows.length} venues</button></>}
 {modal.title==='Combined simulation'&&batchResult&&<><p>{batchResult.feasible?'All selected requests fit in this plan.':'No complete fit found in the searched slots.'} Simulation only.</p>{batchResult.results.map((x,i)=><article key={`${i}:${x.event.title}`}><b>{x.event.title}</b><p>Requested · {venue(x.event.venue)} · {fmt(x.event.start,zone)}</p>{x.selected?<p>Proposed · {venue(x.selected.venue)} · {fmt(x.selected.start,zone)} – {fmt(x.selected.end,zone)} · {x.options?.[0]?.why||'Available slot'}</p>:<p>{x.issues.map(c=>c.reason).join(', ')||'No time available'}</p>}</article>)}</>}
 {modal.title==='Simulated closure'&&<><p>{closure.length} affected events · No changes saved</p>{closure.map(x=><article key={x.event.id}><h3>{x.event.title}</h3><p>{fmt(x.event.start,zone)} · {x.event.staff.map(who).join(', ')} · {x.event.groups.join(', ')}</p><Options s={s} p={x} choose={o=>edit({...x.event,start:o.start,end:o.end,venue:o.venue},x.event.id)}/></article>)}</>}
 {r&&!modal.edit&&<><h3>{r.kind} · {r.data.title}</h3><p>{who(r.owner)} · {r.data.department} · {r.data.people} people · {r.data.weeks} week(s)</p><p>{venue(r.data.venue)} · {fmt(r.data.start,zone)} – {fmt(r.data.end,zone)}</p><p>{r.data.staff.map(who).join(', ')} · {r.data.groups.join(', ')} · {r.data.facilities.join(', ')}</p><p>{r.reason||r.data.description}</p>{r.issues.length>0&&<p className="danger" role="alert">Resolve conflicts via Adjust and approve before confirming.</p>}<button disabled={busy||s.readOnly||r.issues.length>0} onClick={()=>save('approve',{requestId:r.id})}>Confirm approval</button><form className="row" onSubmit={ev=>{ev.preventDefault();save('reject',{requestId:r.id,reason:new FormData(ev.currentTarget).get('reason')})}}><input name="reason" placeholder="Reason for rejection" aria-label="Reason for rejection" required disabled={busy||s.readOnly}/><button className="secondary" disabled={busy||s.readOnly}>Reject</button></form></>}
 {e&&<><p><Clock size={16}/> {fmt(e.start,zone)} – {fmt(e.end,zone)} · {e.status==='Cancelled'?'Cancelled':e.end<=now?'Completed':e.start<=now?'In progress':formatCountdown(Date.parse(e.start),Date.now())}</p><h3>{venue(e.venue)}</h3><p>{s.venues.find(v=>v.id===e.venue)?.location} · {e.organizer} · {e.department}</p><p>{e.description} {e.reason}</p><p>{e.staff.map(who).join(', ')} · {e.groups.join(', ')}</p>
 {admin&&<button className="secondary" onClick={()=>edit({...e,id:undefined})}>Duplicate</button>}
 {manage&&<><button onClick={()=>edit(e,e.id)}>{admin?'Edit booking':'Request change'}</button><form className="row" onSubmit={ev=>{ev.preventDefault();save(admin?'book':'request',{target:e.id,kind:'Cancel',reason:new FormData(ev.currentTarget).get('reason')})}}><input required name="reason" aria-label="Cancellation reason" placeholder="Cancellation reason" disabled={busy||s.readOnly}/><button className="secondary" disabled={busy||s.readOnly}>{admin?'Cancel booking':'Request cancellation'}</button></form></>}
 {manage&&(admin||e.staff.includes(s.me.id))&&<><h3>Preparation checklist</h3>{e.tasks?.map((t,i)=><label key={`${i}:${t.name}`} className="check"><input type="checkbox" checked={t.done} disabled={busy||s.readOnly} onChange={()=>save('tasks',{id:e.id,tasks:e.tasks?.map(x=>x===t?{...x,done:!x.done}:x)},true)}/>{t.name}</label>)}<form className="row" onSubmit={async ev=>{ev.preventDefault();const form=ev.currentTarget;const name=String(new FormData(form).get('name')||'').trim();if(!name)return;const ok=await save('tasks',{id:e.id,tasks:[...e.tasks||[],{name,done:false}]},true);if(ok)form.reset()}}><input required name="name" aria-label="Task" placeholder="Add preparation task" disabled={busy||s.readOnly}/><button disabled={busy||s.readOnly}>Add task</button></form></>}</>}
 </Modal>}</div>
}
