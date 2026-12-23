const {z}=require('zod')
const {event,venue,interval,label,longText,list,weights,shift,conflicts,plan,iso}=require('./scheduling')
const uid=()=>crypto.randomUUID()
const now=()=>iso(Date.now())
function check(ok,message='Access denied',status=403){if(!ok)throw Object.assign(new Error(message),{status})}
function empty(){return {users:[],departments:[],groups:[],venues:[],events:[],requests:[],alerts:[],audit:[],weights:{...weights},version:0,keys:[],chats:[]}}
function user(db,id){const u=db.users.find(x=>x.id===id&&x.active);check(u,'Active membership required');return u}
function visible(db,u){return db.events.filter(x=>u.role!=='student'||!x.groups.length||x.groups.some(g=>u.groups.includes(g)))}
function view(db,u){
 const admin=u.role==='coordinator', student=u.role==='student'
 const events=visible(db,u).map(x=>student?pick(x,['id','title','start','end','venue','organizer','description','status','category','department','groups','reason']):x)
 const requests=db.requests.filter(r=>admin||r.owner===u.id).map(r=>({...r,issues:r.status==='Pending'&&r.kind!=='Cancel'?Array.from({length:r.data.weeks},(_,i)=>conflicts(db,shift(r.data,i*10080),r.target)).flat():[]}))
 const readSet=new Set(u.read||[])
 const reminders=events.filter(x=>x.status==='Scheduled'&&Date.parse(x.start)>Date.now()&&Date.parse(x.start)<Date.now()+86400000).map(x=>{const id='soon'+x.id+x.start;return {id,text:'Coming up · '+x.title,time:x.start,read:readSet.has(id)}})
 return {me:u,version:db.version,events,requests,venues:student?db.venues.map(v=>pick(v,['id','name','location','floor','access'])):db.venues,users:admin?db.users:student?[]:db.users.filter(x=>x.role!=='student').map(x=>pick(x,['id','name','role','active'])),departments:db.departments,groups:student?u.groups:db.groups,weights:db.weights,alerts:[...reminders,...db.alerts.filter(a=>a.to===u.id)],audit:admin?db.audit:[],chats:db.chats.filter(c=>c.owner===u.id)}
}
function pick(x,keys){return Object.fromEntries(keys.map(k=>[k,x[k]]))}
function assertSafe(db,time){for(const e of db.events)if(e.status==='Scheduled'&&e.end>time)check(!conflicts(db,e,e.id).length,'Move affected booking first · '+e.title,409)}
function apply(db,u,op,b,requestId,provider){
 const admin=u.role==='coordinator',staff=u.role==='staff', time=now()
 const alert=(text,filter=()=>true)=>{for(const x of db.users)if(x.active&&filter(x))db.alerts.unshift({id:uid(),to:x.id,text,time,read:false})}
 const log=(action,resource,before,after,reason)=>db.audit.unshift({actor:u.id,action,resource,time,requestId,before,after,reason,outcome:'Success'})
 const find=(rows,id)=>{const x=rows.find(x=>x.id===id);check(x,'Record missing',404);return x}
 if(op==='read'){u.read=visible(db,u).filter(e=>e.status==='Scheduled'&&e.start>time&&Date.parse(e.start)<Date.now()+86400000).map(e=>'soon'+e.id+e.start);for(const a of db.alerts)if(a.to===u.id)a.read=true;return}
 if(op==='profile'){const name=label.parse(b.name);log(op,u.id,u.name,name);u.name=name;return}
 if(op==='sync'){
 const prompt=longText(500).parse(b.prompt)
 const result=require('./sync')(db,u,prompt,provider)
 db.chats.unshift({owner:u.id,time,prompt,...result});log(op,u.id,null,result.tools);return result
 }
 check(admin||staff)
 if(op==='availability'){
 const blocks=z.array(interval).max(100).parse(b.blocks)
 const prev=u.blocks
 const candidate={...db,users:db.users.map(x=>x.id===u.id?{...x,blocks}:x)}
 assertSafe(candidate,time)
 u.blocks=blocks;log(op,u.id,prev,blocks);return
 }
 if(op==='tasks'){
 const e=find(db.events,b.id);check(admin||e.staff.includes(u.id));const tasks=z.array(z.object({name:label,done:z.boolean()})).max(50).parse(b.tasks)
 check(e.status==='Scheduled'&&e.end>time,'Event is closed',409)
 alert('Preparation updated · '+e.title,x=>x.id!==u.id&&e.staff.includes(x.id))
 log(op,e.id,e.tasks,tasks);e.tasks=tasks;return
 }
 if(op==='request'||op==='book'||op==='approve'||op==='reject'){
 const review=['approve','reject'].includes(op)
 if(op!=='request')check(admin)
 if(review)check(typeof b.requestId==='string'&&b.requestId.trim().length>0,'requestId required',400)
 const r=review||b.requestId?find(db.requests,b.requestId):null
 if(r)check(r.status==='Pending'&&(review||r.owner===u.id&&op==='request'),'Cannot change request',409)
 if(op==='reject'){
 const reason=longText(500).parse(b.reason)
 r.status='Rejected';r.reason=reason;r.closed=time;alert('Rejected · '+r.data.title+' · '+r.reason,x=>x.id===r.owner);log(op,r.id,'Pending',r.status,r.reason);return
 }
 const source=review?r:b
 const target=source.target?find(db.events,source.target):null
 if(target){
 check(admin||target.staff.includes(u.id)||target.owner===u.id)
 check(target.status==='Scheduled'&&target.end>time&&(!review||r.base===target.modified),'Schedule changed or closed',409)
 }
 const kind=source.kind==='Cancel'?'Cancel':target?'Change':'Create'
 check(kind!=='Cancel'||target,'Select a booking',400)
 const data=kind==='Cancel'?event.parse(target):event.parse(source.data)
 let revised=null
 if(op==='approve'&&b.revised){
 check(kind!=='Cancel','Cannot revise a cancellation',400)
 revised=event.parse(b.revised)
 Object.assign(data,revised)
 }
 const reason=kind==='Cancel'?longText(500).parse(source.reason):undefined
 check(!target||data.weeks===1,'Edit occurrences separately',400)
 if(kind!=='Cancel')check(data.start>time,'Choose a future time',400)
 if(op==='request'){
 const next={id:r?.id||uid(),owner:u.id,kind,target:target?.id,base:target?.modified,data,reason,created:r?.created||time,status:'Pending'}
 if(r)db.requests[db.requests.indexOf(r)]=next;else db.requests.unshift(next)
 const issue=kind==='Cancel'?null:Array.from({length:data.weeks},(_,i)=>conflicts(db,shift(data,i*10080),target?.id)).flat()[0]
 if(issue)next.firstConflict=r?.firstConflict||time
 alert((issue?'Conflict · '+issue.reason+' · ':'Request · ')+data.title,x=>x.role==='coordinator'||x.id===u.id)
 log(op,next.id,r,next);return
 }
 const series=target?.series||uid()
 const planned=[]
 const workDb={...db,events:[...db.events]}
 for(let i=0;i<data.weeks;i++){
 const next={...shift(data,i*10080),weeks:1,series,id:target?.id||uid(),tasks:target?.tasks||[],owner:target?.owner||r?.owner||u.id,created:target?.created||time,modified:time,status:kind==='Cancel'?'Cancelled':'Scheduled',reason}
 if(kind!=='Cancel'){
 const issues=conflicts(workDb,next,target?.id)
 check(!issues.length,'Week '+(i+1)+' · '+issues.map(x=>x.reason).join(', '),409)
 }
 planned.push(next)
 if(target)workDb.events[workDb.events.findIndex(x=>x.id===target.id)]=next
 else workDb.events.push(next)
 }
 if(revised){
 log('Revise proposal',r.id,r.data,revised,'Coordinator adjustment at approval')
 r.approvedData=revised
 }
 if(r){r.status='Approved';r.closed=time;log(op,r.id,'Pending','Approved')}
 for(const next of planned){
 if(target)db.events[db.events.indexOf(target)]=next;else db.events.push(next)
 log(kind,next.id,target,next,reason||data.priorityNote)
 alert((review?'Approved · ':'')+({Create:'Scheduled',Change:'Updated',Cancel:'Cancelled'}[kind])+' · '+next.title+(reason?' · '+reason:''),x=>x.role==='coordinator'||[next.owner,r?.owner,...next.staff,...(target?.staff||[])].includes(x.id)||x.role==='student'&&(!next.groups.length||target?.groups.length===0||x.groups.some(g=>next.groups.includes(g)||target?.groups.includes(g))))
 }
 return
 }
 check(admin)
 if(op==='announce'){const msg=longText(500).parse(b.text);alert('Announcement · '+msg);log(op,u.id,null,msg);return}
 if(op==='policy'){const next=z.object(Object.fromEntries(Object.keys(weights).map(k=>[k,z.number().int().min(0).max(1000)]))).parse(b.weights);log(op,'priority',db.weights,next);db.weights=next;return}
 if(['departments','groups'].includes(op)){const name=label.parse(b.name);check(!db[op].some(x=>x.toLowerCase()===name.toLowerCase()),'Already exists',409);db[op].push(name);log(op,name,null,name);return}
 if(op==='user'){
 const id=z.string().regex(/^[0-9]{5,30}$/).or(z.enum(db.users.map(x=>x.id))).parse(b.id)
 const old=db.users.find(x=>x.id===id)
 const next={id,name:label.parse(b.name),role:z.enum(['student','staff','coordinator']).parse(b.role),active:z.boolean().parse(b.active),groups:list.parse(b.groups),blocks:old?.blocks||[],read:old?.read||[]}
 check(next.groups.every(x=>db.groups.includes(x)),'Unknown group',400)
 check(id!==u.id||next.active&&next.role==='coordinator','Cannot remove own access')
 const nextUsers=old?db.users.map(x=>x.id===id?next:x):[...db.users,next]
 assertSafe({...db,users:nextUsers},time)
 if(old)db.users[db.users.indexOf(old)]=next;else db.users.push(next)
 log(op,id,old,next);return
 }
 if(op==='venues'){
 const rows=z.array(z.record(z.string(),z.unknown())).min(1).max(100).parse(b.rows)
 const staged=[...db.venues]
 const changes=[]
 for(const row of rows){
 if(row.id!==undefined&&row.id!==null&&row.id!=='')check(typeof row.id==='string','Invalid venue id',400)
 const v=venue.parse(row)
 const old=row.id?find(staged,row.id):null
 check(!staged.some(x=>x.id!==old?.id&&x.name.toLowerCase()===v.name.toLowerCase()),'Duplicate venue · '+v.name,409)
 const next={...v,id:old?.id||uid()}
 if(old)staged[staged.indexOf(old)]=next;else staged.push(next)
 assertSafe({...db,venues:staged},time)
 changes.push({old,next})
 }
 db.venues=staged
 for(const c of changes)log(op,c.next.id,c.old,c.next)
 return
 }
 check(false,'Unknown operation',404)
}
function simulate(db,u,b){
 check(u.role!=='student')
 if(b.batch){
 check(u.role==='coordinator')
 const batch=z.array(event).min(1).max(8).parse(b.batch)
 const snapshot={...db,events:[...db.events]}
 const results=batch.map((data,index)=>{
 const result=plan(snapshot,data)
 const selected=result.options[0]
 if(selected)for(let i=0;i<data.weeks;i++)snapshot.events.push({...shift({...data,venue:selected.venue,start:selected.start,end:selected.end},i*10080),status:'Scheduled',id:'proposal-'+index+'-'+i})
 return {event:data,selected,...result}
 })
 return {results,feasible:results.every(r=>!!r.selected)}
 }
 if(b.closed){
 check(u.role==='coordinator')
 const closedId=z.string().trim().min(1).max(100).parse(b.closed)
 check(db.venues.some(v=>v.id===closedId),'Venue missing',404)
 const altered={...db,venues:db.venues.map(v=>v.id===closedId?{...v,active:false}:v)}
 return db.events.filter(e=>e.status==='Scheduled'&&e.venue===closedId&&e.end>now()).map(e=>({event:e,...plan(altered,e,e.id)}))
 }
 const target=b.target===undefined?undefined:z.string().trim().min(1).max(100).parse(b.target)
 const result=plan(db,event.parse(b.data),target)
 if(u.role==='staff'){
 return {...result,affected:result.affected.map(({staff,groups,...rest})=>rest)}
 }
 return result
}
module.exports={empty,view,apply,simulate,check,user,visible}

