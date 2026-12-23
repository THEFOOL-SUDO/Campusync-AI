const chrono=require('chrono-node'),{z}=require('zod')
const {plan,event,iso,conflicts,shift}=require('./scheduling')
const actions=['events','availability','conflicts','pending','explain','move']
const intent=z.object({action:z.enum(actions),people:z.number().int().min(1).max(1000000).optional(),title:z.string().max(100).optional()})
function escapeRegex(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}
function mentions(text,term){
 const t=term.trim().toLowerCase()
 if(!t)return false
 if(t.length<=4)return new RegExp('\\b'+escapeRegex(t)+'\\b','i').test(text)
 return text.toLowerCase().includes(t)
}
function local(prompt){
 const action=/explain|why/i.test(prompt)?'explain':/move|resched/i.test(prompt)?'move':/venue|book|hall|workshop|schedule a|available|find/i.test(prompt)?'availability':/conflict/i.test(prompt)?'conflicts':/pending|approvals/i.test(prompt)?'pending':'events'
 const people=Number(prompt.match(/(\d+)\s*(students|people|attendees|seats|participants)/i)?.[1])||undefined
 const rawTitle=prompt.replace(/^(schedule|book|find|prepare) (an? )?/i,'').split(/ for | tomorrow| next | from | with /i)[0].trim().slice(0,100)
 return {action,people,title:rawTitle||undefined}
}
module.exports=function sync(db,u,prompt,provider=local){
 const {check,visible}=require('./domain')
 const tools=['get_current_user_context']
 const parsed=intent.parse(provider(prompt))
 const {action,people}=parsed
 const title=parsed.title?.trim()||undefined
 const answer=(text,extra={})=>({tools,text,...extra})
 const events=visible(db,u).filter(e=>e.status==='Scheduled'&&Date.parse(e.end)>Date.now()).sort((a,b)=>a.start.localeCompare(b.start))
 if(action==='events'){
 tools.push('get_events')
 return answer(events.length?'Upcoming events':'No upcoming events',{events:events.slice(0,8).map(e=>({id:e.id,title:e.title,start:e.start,end:e.end,venue:e.venue}))})
 }
 check(u.role!=='student')
 if(action==='pending'||action==='conflicts'){
 check(u.role==='coordinator')
 tools.push('get_pending_approvals')
 const pending=db.requests.filter(r=>r.status==='Pending')
 if(action==='pending')return answer(pending.map(r=>`${r.data.title} (${r.id.slice(0,8)} · ${r.data.start})`).join(' · ')||'No pending requests',{requests:pending.map(r=>({id:r.id,title:r.data.title,start:r.data.start,end:r.data.end,venue:r.data.venue,kind:r.kind}))})
 tools.push('detect_scheduling_conflicts')
 const items=pending.filter(r=>r.kind!=='Cancel').flatMap(r=>Array.from({length:r.data.weeks},(_,i)=>{
 const occ=shift(r.data,i*10080)
 return conflicts(db,occ,r.target).map(c=>({requestId:r.id,title:r.data.title,week:i+1,start:occ.start,reason:c.reason,event:c.event}))
 }).flat())
 return answer(items.map(c=>`${c.title} (${c.requestId.slice(0,8)} · W${c.week} · ${c.start}) · ${c.reason}`).join('\n')||'No pending conflicts',{conflicts:items})
 }
 if(action==='explain'){
 tools.push('explain_recommendation')
 return answer(db.chats.find(c=>c.owner===u.id&&c.options?.length)?.options[0]?.why||'Generate a proposal first.')
 }
 tools.push('get_venue_details')
 const venues=db.venues.filter(v=>v.active)
 const base=action==='move'?events.find(e=>prompt.toLowerCase().includes(e.title.toLowerCase())):null
 if(action==='move'){
 if(!base)return answer('Include the exact event title and a proposed time.')
 check(u.role==='coordinator'||base.owner===u.id||base.staff.includes(u.id),'You can only plan moves for events you own or staff')
 }
 if(!venues.length||!db.departments.length)return answer('Add a venue and department before planning.')
 const date=chrono.parse(prompt,{instant:new Date(),timezone:330},{forwardDate:true})[0]
 const facilities=[...new Set(venues.flatMap(v=>v.facilities))].filter(f=>mentions(prompt,f))
 const match=venues.filter(v=>mentions(prompt,v.type)||mentions(prompt,v.name))
 const pool=match.length?match:venues
 if(!date?.start.isCertain('hour')||!date.end||(!people&&!base))return answer('Include attendance, date, start and end time to check availability. Matching rooms before time checks · '+pool.filter(v=>v.capacity>=(people||1)&&facilities.every(f=>v.facilities.some(x=>x.toLowerCase()===f.toLowerCase()))).map(v=>v.name).join(', '))
 const mergedFacilities=facilities.length?facilities:(base?.facilities||[])
 const mergedVenue=match.length?pool[0].id:(base?.venue||pool[0].id)
 const data=event.parse({title:title||base?.title||'Event',description:'',organizer:u.name,department:db.departments[0],category:'Academic',mandatory:false,buffer:0,staff:u.role==='staff'?[u.id]:[],groups:[],weeks:1,...base,facilities:mergedFacilities,venue:mergedVenue,people:people||base?.people,start:iso(date.start.date()),end:iso(date.end.date())})
 tools.push('check_venue_availability','rank_schedule_alternatives')
 const result=plan({...db,venues:pool},data,base?.id)
 return answer(result.options.length?'Review the times and assumptions before submitting. No booking made.':'No fit in the searched slots. Try another day or room type.',{data,target:base?.id,...result})
}
