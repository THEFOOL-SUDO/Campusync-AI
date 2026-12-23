export type Role='student'|'coordinator'|'staff'
export type Block={start:string,end:string}
export type User={id:string,name:string,role:Role,groups:string[],active:boolean,blocks:Block[]}
export type Venue={id:string,name:string,type:string,capacity:number,open:string,close:string,location:string,floor:string,access:string,department:string,facilities:string[],active:boolean,blocks:Block[]}
export type Booking=Block&{id?:string,title:string,description:string,organizer:string,department:string,category:string,venue:string,people:number,mandatory:boolean,groups:string[],staff:string[],facilities:string[],weeks:number,buffer:number,priorityNote?:string,status?:string,owner?:string,tasks?:{name:string,done:boolean}[],reason?:string}
export type Request={id:string,owner:string,kind:string,target?:string,created:string,closed?:string,data:Booking,reason?:string,status:string,issues:{reason:string}[]}
export type Plan={issues:{reason:string,week:number}[],options:(Block&{venue:string,why:string})[],affected:{id:string,title:string,venue:string,lower:boolean,staff?:string[],groups?:string[],alternative?:Block&{venue:string}}[]}
export type State={readOnly:boolean,external:boolean,me:User,users:User[],version:number,groups:string[],departments:string[],venues:Venue[],events:Booking[],requests:Request[],weights:Record<string,number>,alerts:{id:string,text:string,read:boolean,time:string}[],audit:{actor:string,action:string,time:string,resource:string,ms:number}[],chats:(Partial<Plan>&{prompt:string,text:string,data?:Booking,tools:string[],time:string,target?:string,events?:Booking[]})[]}
export type ApiError=Error&{status?:number,requestId?:string}
export const demo=import.meta.env?.DEV
export function readStorage(key:string,fallback=''){
 try{return localStorage.getItem(key)??fallback}catch{return fallback}
}
export function writeStorage(key:string,value:string){
 try{localStorage.setItem(key,value)}catch{}
}
export function uuid():string{
 if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID()
 if(typeof crypto!=='undefined'&&typeof crypto.getRandomValues==='function'){
  const b=crypto.getRandomValues(new Uint8Array(16))
  b[6]=(b[6]&0x0f)|0x40;b[8]=(b[8]&0x3f)|0x80
  const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('')
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`
 }
 return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return (c==='x'?r:(r&0x3)|0x8).toString(16)})
}
export function authRedirectUrl():string{
 if(typeof location==='undefined')return '/app/index.html'
 return location.pathname==='/app'||location.pathname.startsWith('/app/')?'/app/index.html':(location.pathname||'/')
}
export async function call(path:string,body?:unknown){
 const url=path.startsWith('/')?path:(demo?'':'/server/campusync_api')+'/api/v1/'+path
 const r=await fetch(url,body!==undefined?{method:'POST',headers:{'Content-Type':'application/json','X-Campusync':'1','Idempotency-Key':uuid()},body:JSON.stringify(body)}:{})
 if(!r.ok){
  const payload=await r.json().catch(()=>null) as {error?:string,requestId?:string}|null
  const err=new Error(payload?.error||'Cannot load workspace') as ApiError
  err.status=r.status
  err.requestId=payload?.requestId||r.headers.get('X-Request-ID')||undefined
  throw err
 }
 return r.json()
}
export const iso=(ms:number)=>Number.isFinite(ms)?new Date(ms).toISOString():''
export const local=(s:string)=>{const ms=Date.parse(s);return Number.isNaN(ms)?'':iso(ms+19800000).slice(0,16)}
export const utc=(s:string)=>{
 const m=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::(\d{2}))?$/.exec(s.trim())
 if(!m)return ''
 const d=new Date(`${m[1]}:${m[2]||'00'}+05:30`)
 return Number.isNaN(d.getTime())?'':d.toISOString()
}
export const fmt=(s:string,zone?:string)=>{
 const ms=Date.parse(s)
 if(Number.isNaN(ms))return 'Invalid date'
 const tz=zone||readStorage('zone','Asia/Kolkata')||'Asia/Kolkata'
 try{return new Date(ms).toLocaleString('en-IN',{timeZone:tz,month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}
 catch{return new Date(ms).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}
}
export function formatCountdown(startMs:number,nowMs:number):string{
 const mins=Math.max(1,Math.ceil((startMs-nowMs)/60000))
 if(mins<60)return `Starts in ${mins} min`
 const hrs=Math.floor(mins/60)
 if(hrs<24)return `Starts in ${hrs}h${mins%60?` ${mins%60}m`:''}`
 const days=Math.floor(hrs/24)
 return `Starts in ${days}d${hrs%24?` ${hrs%24}h`:''}`
}
export function isAuthError(e:unknown):boolean{
 const err=e as ApiError|undefined
 if(err&&typeof err.status==='number')return err.status===401||err.status===403
 return /sign in|choose a demo|active membership/i.test(String(e))
}
export function fresh(s:State):Booking{
 const start=(local(iso(Date.now()+86400000))||iso(Date.now()+86400000)).slice(0,10)
 return {title:'',description:'',category:'Academic',organizer:s.me.name,department:s.departments[0]||'',groups:[],staff:s.me.role==='staff'?[s.me.id]:[],mandatory:false,facilities:[],venue:s.venues.find(v=>v.active)?.id||'',people:40,start:utc(start+'T10:00')||iso(Date.now()+86400000),end:utc(start+'T11:00')||iso(Date.now()+90000000),weeks:1,buffer:0}
}
