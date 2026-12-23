import {useRef,useState} from 'react'
import {call,fmt,local,utc,type Block,type Booking,type State,type Plan,type Venue,type User} from './core'
export type Save=(op:string,b:object)=>Promise<boolean>
export function Input({name,value,on,type='text',choices,required=false,min,max,placeholder,disabled=false}:{name:string,value:string|number,on:(v:string)=>void,type?:string,choices?:string[],required?:boolean,min?:number,max?:number,placeholder?:string,disabled?:boolean}){
 return <label>{name}{choices?<select value={value} required={required} disabled={disabled} onChange={e=>on(e.target.value)}>{choices.map(c=><option key={c} value={c}>{c||'All'}</option>)}</select>:<input type={type} required={required} min={min} max={max} placeholder={placeholder} disabled={disabled} value={value} onChange={e=>on(e.target.value)}/>}</label>
}
export function Pick({name,values,selected,on}:{name:string,values:string[]|User[],selected:string[],on:(a:string[])=>void}){
 return <fieldset><legend>{name}</legend>{values.map(v=>{const id=typeof v==='string'?v:v.id;return <label className="check" key={id}><input type="checkbox" checked={selected.includes(id)} onChange={e=>on(e.target.checked?[...selected,id]:selected.filter(x=>x!==id))}/>{typeof v==='string'?v:v.name}</label>})}{!values.length&&<p>None configured</p>}</fieldset>
}
export function Times({b,on}:{b:Block,on:(v:Block)=>void}){return <div className="grid">{(['start','end'] as const).map(k=><Input key={k} type="datetime-local" name={k+' · IST'} value={local(b[k])} on={x=>{const iso=utc(x);if(iso)on({...b,[k]:iso})}}/>)}</div>}
export function Blocks({blocks,on,disabled=false}:{blocks:Block[],on:(b:Block[])=>void,disabled?:boolean}){
 const keysRef=useRef<WeakMap<Block,number>>(new WeakMap())
 const nextKey=useRef(1)
 const getKey=(b:Block)=>{
  let k=keysRef.current.get(b)
  if(!k){k=nextKey.current++;keysRef.current.set(b,k)}
  return k
 }
 const replace=(i:number,v:Block)=>{keysRef.current.set(v,getKey(blocks[i]));on(blocks.map((x,j)=>j===i?v:x))}
 const invalid=blocks.some(b=>!b.start||!b.end||Date.parse(b.end)<=Date.parse(b.start))
 return <><h3>Unavailable periods</h3>{blocks.map((b,i)=>{
  const bad=!b.start||!b.end||Date.parse(b.end)<=Date.parse(b.start)
  return <div key={getKey(b)}><Times b={b} on={v=>replace(i,v)}/>{bad&&<p className="danger" role="alert">End time must be after start time.</p>}<button type="button" className="quiet" disabled={disabled} onClick={()=>on(blocks.filter((_,j)=>j!==i))}>Remove period</button></div>
 })}{invalid&&<small>Fix invalid periods before saving.</small>}<button type="button" className="secondary" disabled={disabled} onClick={()=>{const now=Date.now();on([...blocks,{start:new Date(now).toISOString(),end:new Date(now+3600000).toISOString()}])}}>Add period</button></>
}
export function Options({p,s,choose}:{p:Partial<Plan>,s:State,choose:(v:Block&{venue:string})=>void}){
 const venue=(id:string)=>s.venues.find(x=>x.id===id)?.name||id
 return <>{p.issues?.map((a,i)=><p className="danger" key={`${i}:${a.week}:${a.reason}`}>Week {a.week} · {a.reason}</p>)}{p.affected?.map(x=>{const people=[...(x.staff||[]).map(id=>s.users.find(u=>u.id===id)?.name||id),...(x.groups||[])].join(', ');return <article key={x.id}><b>{x.title} · {venue(x.venue)}</b>{people&&<p>{people}</p>}<p>{x.lower?'Lower priority. ':''}{x.alternative?'Consider moving to '+venue(x.alternative.venue)+' · '+fmt(x.alternative.start):'No simple move found.'} Coordinator review required.</p></article>})}{p.options?.map((x,i)=><button key={`${i}:${x.venue}:${x.start}`} type="button" className="role secondary" onClick={()=>choose(x)}><b>{venue(x.venue)} · {fmt(x.start)}</b>{x.why}</button>)}{p.options?.length===0&&<p>No fit in the slots checked. Change time or requirements.</p>}</>
}
export function Editor({s,initial,target,requestId,save,busy=false,readOnly=false}:{s:State,initial:Booking,target?:string,requestId?:string,save:Save,busy?:boolean,readOnly?:boolean}){
 const [d,set]=useState(initial),[plan,show]=useState<Plan>(),[error,fail]=useState(''),[step,next]=useState(0),[checking,setChecking]=useState(false)
 const patch=(x:Partial<Booking>)=>{set({...d,...x});show(undefined);fail('')}
 const old=s.events.find(e=>e.id===target)
 const admin=s.me.role==='coordinator'
 const badTime=!d.start||!d.end||Date.parse(d.end)<=Date.parse(d.start)
 const venueOptions=s.venues.filter(x=>x.active||x.id===d.venue)
 async function preview(){
  if(badTime){fail('End time must be after start time.');return}
  if(checking)return
  setChecking(true);fail('')
  try{show(await call('simulate',{data:d,target}));next(1)}catch(e){fail(e instanceof Error?e.message:String(e))}finally{setChecking(false)}
 }
 const v=s.venues.find(x=>x.id===d.venue)
 return <form onSubmit={e=>{
  e.preventDefault()
  if(!step){preview();return}
  if(readOnly){fail('Development is read-only. Simulations are available, changes are disabled.');return}
  if(admin&&requestId)save('approve',{revised:d,requestId})
  else save(admin?'book':'request',{data:d,target,requestId})
 }}>
 <small>{step?'02 / Review':'01 / Event details'}</small>
 {!step?<><Input name="Event title" value={d.title} on={title=>patch({title})} required/><Input name="Purpose" value={d.description} on={description=>patch({description})}/>
 <div className="grid"><Input name="Department" choices={s.departments} value={d.department} on={department=>patch({department})} required/><Input name="Organizer" value={d.organizer} on={organizer=>patch({organizer})} required/>
 <Input name="Category" choices={Object.keys(s.weights)} value={d.category} on={category=>patch({category})}/><Input type="number" min={1} name="Participants" value={d.people} on={x=>patch({people:Math.max(0,+x||0)})} required/></div>
 <Times b={{start:d.start,end:d.end}} on={patch}/>
 {badTime&&<p className="danger" role="alert">End time must be after start time.</p>}
 <label>Preferred venue<select required value={d.venue} onChange={e=>patch({venue:e.target.value})}>{venueOptions.map(x=><option key={x.id} value={x.id}>{x.name} · {x.capacity} seats{x.active?'':' (Inactive)'}</option>)}</select></label>
 <div className="grid"><Input name="Buffer each side (min)" type="number" min={0} value={d.buffer} on={x=>patch({buffer:Math.max(0,+x||0)})}/>{!target&&<Input name="Weekly occurrences (1–12)" type="number" min={1} max={12} value={d.weeks} on={x=>patch({weeks:Math.max(1,Math.min(12,+x||1))})}/>}</div>
 <Pick name="Facilities" values={[...new Set(s.venues.flatMap(x=>x.facilities))]} selected={d.facilities} on={facilities=>patch({facilities})}/>
 <Pick name="Staff" values={s.users.filter(x=>x.active&&x.role!=='student')} selected={d.staff} on={staff=>patch({staff})}/>
 <Pick name="Groups" values={s.groups} selected={d.groups} on={groups=>patch({groups})}/>
 <label className="check"><input type="checkbox" checked={d.mandatory} onChange={e=>patch({mandatory:e.target.checked})}/>Mandatory for groups</label>
 <Input name="Priority justification" value={d.priorityNote||''} on={priorityNote=>patch({priorityNote})}/></>:<>
 <h3>{d.title}</h3>{admin&&requestId&&<p>Requested · {initial.title} · {s.venues.find(x=>x.id===initial.venue)?.name} · {fmt(initial.start)} – {fmt(initial.end)}</p>}{old&&<p>Before · {s.venues.find(x=>x.id===old.venue)?.name} · {fmt(old.start)} – {fmt(old.end)}</p>}
 <p>Proposed · {v?.name} · {fmt(d.start)} – {fmt(d.end)} · {d.weeks} occurrence(s)</p>
 <p>{d.people} of {v?.capacity} seats · Priority {s.weights[d.category]}</p>
 <small>Simulation only · select an alternative to edit</small>
 {plan&&<Options s={s} p={plan} choose={x=>{patch({venue:x.venue,start:x.start,end:x.end});next(0)}}/>}
 <button type="button" className="secondary" disabled={busy} onClick={()=>next(0)}>Back</button> </>}
 {error&&<p className="danger" role="alert">{error}</p>}<button disabled={checking||busy||(!step&&badTime)||!!(step&&(readOnly||(admin&&plan?.issues.length)))}>{!step?(checking?'Checking…':'Check availability'):admin?(requestId?'Approve revised booking':'Confirm booking'):'Submit for approval'}</button></form>
}
export const blank:Venue={id:'',name:'',location:'',type:'Seminar hall',department:'',capacity:80,facilities:[],active:true,open:'08:00',close:'18:00',floor:'',access:'',blocks:[]}
export function VenueEdit({v=blank,departments=[],save,busy=false,readOnly=false}:{v?:Venue,departments?:string[],save:Save,busy?:boolean,readOnly?:boolean}){
 const [d,set]=useState(v),[fac,f]=useState(d.facilities.join(', ')),[error,fail]=useState('')
 const deptChoices=[...new Set(['',...departments,...(d.department?[d.department]:[])])]
 const badHours=!!d.open&&!!d.close&&d.open>=d.close
 const badBlocks=d.blocks.some(b=>!b.start||!b.end||Date.parse(b.end)<=Date.parse(b.start))
 return <form onSubmit={e=>{
  e.preventDefault()
  if(badHours){fail('Closing time must be after opening time.');return}
  if(badBlocks){fail('Fix invalid unavailable periods before saving.');return}
  if(d.capacity<1){fail('Capacity must be at least 1.');return}
  fail('')
  save('venues',{rows:[{...d,facilities:fac.split(',').map(x=>x.trim()).filter(Boolean)}]})
 }}><div className="grid">
 <Input name="name" value={d.name} on={name=>set({...d,name})} required disabled={readOnly}/>
 <Input name="type" value={d.type} on={type=>set({...d,type})} required disabled={readOnly}/>
 <Input name="capacity" type="number" min={1} value={d.capacity} on={x=>set({...d,capacity:Math.max(1,+x||1)})} required disabled={readOnly}/>
 <Input name="department" value={d.department} choices={deptChoices} on={department=>set({...d,department})} disabled={readOnly}/>
 <Input name="location" value={d.location} on={location=>set({...d,location})} required disabled={readOnly}/>
 <Input name="floor" value={d.floor} on={floor=>set({...d,floor})} disabled={readOnly}/>
 <Input name="access" value={d.access} on={access=>set({...d,access})} disabled={readOnly}/>
 <Input name="open" type="time" value={d.open} on={open=>set({...d,open})} required disabled={readOnly}/>
 <Input name="close" type="time" value={d.close} on={close=>set({...d,close})} required disabled={readOnly}/>
 </div>
 {badHours&&<p className="danger" role="alert">Closing time must be after opening time.</p>}
 <Input name="Facilities, comma separated" value={fac} on={f} disabled={readOnly}/><label className="check"><input type="checkbox" checked={d.active} disabled={readOnly} onChange={e=>set({...d,active:e.target.checked})}/>Active</label><Blocks blocks={d.blocks} disabled={readOnly} on={blocks=>set({...d,blocks})}/>{error&&<p className="danger" role="alert">{error}</p>}<hr/><button disabled={busy||readOnly||badHours||badBlocks}>Save venue</button></form>
}
export function Member({u,s,save,busy=false,readOnly=false}:{u?:User,s:State,save:Save,busy?:boolean,readOnly?:boolean}){
 const [d,set]=useState<User>(u||{id:'',role:'student',name:'',groups:[],active:true,blocks:[]})
 return <form onSubmit={e=>{e.preventDefault();save('user',d)}}>{!u&&<Input name="Approved Catalyst user ID" value={d.id} on={id=>set({...d,id})} required disabled={readOnly}/>}<Input name="Name" value={d.name} on={name=>set({...d,name})} required disabled={readOnly}/><Input name="Role" value={d.role} choices={['student','staff','coordinator']} on={role=>set({...d,role:role as User['role']})} disabled={readOnly}/><Pick name="Membership" values={s.groups} selected={d.groups} on={groups=>set({...d,groups})}/><label className="check"><input type="checkbox" checked={d.active} disabled={readOnly} onChange={e=>set({...d,active:e.target.checked})}/>Active</label><button disabled={busy||readOnly}>Save access</button></form>
}
