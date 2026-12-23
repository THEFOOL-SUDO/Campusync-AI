const {z}=require('zod')
const label=z.string().trim().min(1).max(100)
const longText=(max=500)=>z.string().trim().min(1).max(max)
const list=z.array(label).max(60).refine(a=>new Set(a.map(x=>x.toLowerCase())).size===a.length,'Duplicate entries are not allowed')
const instant=z.iso.datetime().transform(t=>new Date(t).toISOString()), integer=z.number().int().positive().max(1000000)
const interval=z.object({start:instant,end:instant}).refine(x=>Date.parse(x.end)>Date.parse(x.start),'Check interval')
const hours=z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
const venue=z.object({name:label,type:label,location:label,floor:z.string().max(80),access:z.string().max(200),capacity:integer,facilities:list,open:hours,close:hours,department:z.string().max(100),active:z.boolean(),blocks:z.array(interval).max(100)}).refine(v=>v.open<v.close,'Check operating hours')
const weights={Institutional:100,Placement:85,Academic:70,Department:55,Club:40,Informal:20}
const event=z.object({title:label,description:z.string().max(2000),department:label,organizer:label,category:z.enum(Object.keys(weights)),start:instant,end:instant,people:integer,staff:list,groups:list,facilities:list,venue:label,buffer:z.number().int().min(0).max(180),mandatory:z.boolean(),weeks:z.number().int().min(1).max(12),priorityNote:z.string().max(300).default('')}).refine(e=>Date.parse(e.start)<Date.parse(e.end)&&Date.parse(e.end)-Date.parse(e.start)<=86400000,'Use a positive duration within one day')
const iso=t=>new Date(t).toISOString(),minute=60000
function shift(e,m){return {...e,start:iso(Date.parse(e.start)+m*minute),end:iso(Date.parse(e.end)+m*minute)}}
function span(e){return [Date.parse(e.start)-(e.buffer||0)*minute,Date.parse(e.end)+(e.buffer||0)*minute]}
function overlaps(a,b){const [s,t]=span(a),[u,v]=span(b);return s<v&&u<t}
function conflicts(db,e,exclude){
 const v=db.venues.find(v=>v.id===e.venue),errors=[]
 const add=(reason,other)=>errors.push({reason,event:other?.id})
 if(!v?.active)add('Venue unavailable')
 if(v){
 if(v.capacity<e.people)add('Capacity short by '+(e.people-v.capacity))
 for(const f of e.facilities)if(!v.facilities.some(x=>x.toLowerCase()===f.toLowerCase()))add('Missing '+f)
 const [a,b]=span(e).map(t=>iso(t+330*minute))
 if(a.slice(0,10)!==b.slice(0,10)||a.slice(11,16)<v.open||b.slice(11,23)>v.close+':00.000')add('Outside operating hours including buffers')
 if(v.blocks.some(x=>overlaps(e,x)))add('Venue maintenance')
 }
 if(!db.departments.includes(e.department))add('Unknown department')
 for(const id of e.staff){const u=db.users.find(u=>u.id===id);if(!u?.active||u.role==='student'||u.blocks.some(x=>overlaps(e,x)))add('Staff unavailable '+(u?.name||''))}
 for(const g of e.groups)if(!db.groups.includes(g))add('Unknown group '+g)
 for(const x of db.events){
 if(x.id===exclude||x.status!=='Scheduled'||!overlaps(e,x))continue
 if(x.venue===e.venue)add('Venue booked',x)
 if(e.staff.some(s=>x.staff.includes(s)))add('Staff overlap',x)
 if(e.mandatory&&x.mandatory&&e.groups.some(g=>x.groups.includes(g)))add('Mandatory group overlap',x)
 }
 return errors
}
function warnings(db,e,exclude){
 const notes=[]
 for(const x of db.events){
 if(x.id===exclude||x.status!=='Scheduled'||!overlaps(e,x))continue
 if(!(e.mandatory&&x.mandatory)){
 const shared=e.groups.filter(g=>x.groups.includes(g))
 if(shared.length)notes.push({reason:'Optional group overlap ('+shared.join(', ')+')',event:x.id,severity:'warning'})
 }
 }
 return notes
}
function plan(db,e,exclude){
 const issues=[],advisories=[],options=[]
 for(let i=0;i<e.weeks;i++){
 const occ=shift(e,i*10080)
 for(const c of conflicts(db,occ,exclude))issues.push({...c,week:i+1})
 for(const w of warnings(db,occ,exclude))advisories.push({...w,week:i+1})
 }
 for(const delta of [0,30,-30,60,-60,120,-120,180,240,1440,2880,4320,10080]){
 for(const v of db.venues){
 const x={...shift(e,delta),venue:v.id}
 if(Date.parse(x.start)<=Date.now())continue
 let ok=true
 for(let i=0;i<e.weeks;i++)if(conflicts(db,shift(x,i*10080),exclude).length){ok=false;break}
 if(!ok)continue
 const spare=v.capacity-e.people,home=v.department===e.department
 options.push({venue:v.id,start:x.start,end:x.end,score:Math.abs(delta)*2+100*spare/v.capacity+(home?0:10)+(v.id===e.venue?0:15),why:[spare+' spare seats',delta?delta+' min shift':'requested time',home?'department match':'shared access',e.weeks+' occurrence(s) checked'].join(' · ')})
 }}
 const affected=db.events.filter(x=>issues.some(c=>c.event===x.id)).map(x=>({id:x.id,title:x.title,venue:x.venue,staff:x.staff,groups:x.groups,lower:db.weights[x.category]<db.weights[e.category],alternative:planMove(db,x,e)}))
 return {issues,warnings:advisories,options:options.sort((a,b)=>a.score-b.score).slice(0,6),affected}
}
function planMove(db,x,e){
 const next={...db,events:[...db.events,...Array.from({length:e.weeks},(_,i)=>({...shift(e,i*10080),id:'candidate',status:'Scheduled'}))]}
 const nowMs=Date.now()
 for(const d of [0,60,120,1440,2880])for(const v of db.venues){
 const y={...shift(x,d),venue:v.id}
 if(Date.parse(y.start)<=nowMs)continue
 if(!conflicts(next,y,x.id).length)return {start:y.start,end:y.end,venue:v.id}
 }
 return null
}
module.exports={event,venue,interval,label,longText,list,weights,shift,conflicts,warnings,plan,iso,overlaps}
