import {useState} from 'react'
import {Download} from 'lucide-react'
import {local,type State} from './core'
import {Input} from './Editor'
export function metrics(s:State,now=new Date().toISOString()){
 const booked=s.events.filter(e=>e.status==='Scheduled')
 const active=booked.filter(e=>e.start<=now&&e.end>now)
 return {'Total events':s.events.length,Upcoming:booked.filter(e=>e.start>now).length,Active:active.length,Completed:booked.filter(e=>e.end<=now).length,Cancelled:s.events.length-booked.length,Occupied:active.length,Pending:s.requests.filter(r=>r.status==='Pending').length,Conflicts:s.requests.filter(r=>r.issues.length).length}
}
function csvCell(v:string|number){
 const str=String(v??'')
 return /[",\r\n]/.test(str)?`"${str.replace(/"/g,'""')}"`:str
}
function Bars({values}:{values:[string,number,string?][]}){
 const max=Math.max(1,...values.map(v=>v[1]))
 return <>{values.map(([name,n,key],i)=><div key={key||`${i}:${name}`}><p>{name} · {n}</p><div className="track"><div style={{width:(n/max)*100+'%'}}/></div></div>)}</>
}
export default function Reports({s}:{s:State}){
 const [min,a]=useState(''),[max,b]=useState(''),[dept,c]=useState('')
 const events=s.events.filter(e=>{
  const day=local(e.start).slice(0,10)
  return !!day&&(!min||day>=min)&&(!max||day<=max)&&(!dept||e.department===dept)&&e.status==='Scheduled'
 })
 const seats=events.reduce((sum,e)=>sum+(s.venues.find(v=>v.id===e.venue)?.capacity||0),0)
 const demand=seats>0?Math.round(events.reduce((n,e)=>n+e.people,0)*100/seats)+'%':'N/A'
 const closed=s.requests.filter(r=>r.closed)
 const hours=Array.from({length:24},(_,h)=>events.filter(e=>Number(local(e.start).slice(11,13))===h).length)
 const peak=Math.max(...hours)
 function exportCsv(){
  const header=['Title','Department','Venue','Organizer','Start (IST)','End (IST)','People','Category','Status']
  const rows=events.map(e=>[e.title,e.department,s.venues.find(v=>v.id===e.venue)?.name||e.venue,e.organizer,local(e.start).replace('T',' '),local(e.end).replace('T',' '),e.people,e.category,e.status||'Scheduled'])
  const csv=[header,...rows].map(r=>r.map(csvCell).join(',')).join('\r\n')
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8'})
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a')
  link.href=url;link.download='campusync-report.csv';link.click()
  URL.revokeObjectURL(url)
 }
 return <><div className="row filters print-hide"><Input name="From" type="date" value={min} on={a}/><Input name="Through" type="date" value={max} on={b}/><Input name="Department" choices={['',...s.departments]} value={dept} on={c}/><button type="button" className="secondary" disabled={!events.length} onClick={exportCsv}><Download/>Export CSV</button><button type="button" onClick={()=>window.print()}>Print report</button></div>
 {!events.length?<p>No bookings in this range.</p>:<div className="bento"><article><h3>Seat demand · {demand}</h3><p>Expected attendance divided by total booked seats, for events starting in the selected dates (IST).</p><b>Peak start · {hours.indexOf(peak)}:00 IST</b><div className="bars">{hours.map((n,i)=><i key={i} title={i+'h · '+n} style={{height:(peak>0?n/peak*100:0)+'%'}}/>)}</div></article>
 <article><h3>Booked hours</h3><Bars values={s.venues.map(v=>[v.name,+events.filter(x=>x.venue===v.id).reduce((n,x)=>n+(Date.parse(x.end)-Date.parse(x.start))/3600000,0).toFixed(1),v.id])}/></article>
 <article><h3>Staff assignments</h3><Bars values={s.users.filter(u=>u.role!=='student').map(u=>[u.name,events.filter(x=>x.staff.includes(u.id)).length,u.id])}/></article>
 <article><h3>Department events</h3><Bars values={s.departments.map((d,i)=>[d,events.filter(x=>x.department===d).length,`${i}:${d}`])}/></article></div>}
 <article><h3>All-time operations</h3><p>{closed.length?'Mean review time · '+Math.round(closed.reduce((n,r)=>n+Date.parse(r.closed!)-Date.parse(r.created),0)/60000/closed.length)+' min':'No reviewed requests'}</p><p>{s.audit.filter(x=>x.action==='Change').length} moves · {s.audit.filter(x=>x.action==='sync').length} SYNC queries · {metrics(s).Conflicts} currently conflicting requests</p></article></>
}
