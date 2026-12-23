import FullCalendar from '@fullcalendar/react'
import month from '@fullcalendar/daygrid'
import time from '@fullcalendar/timegrid'
import drag from '@fullcalendar/interaction'
import year from '@fullcalendar/multimonth'
import {local,utc,type Booking} from './core'
export default function Calendar({events,admin,edit,detail}:{events:Booking[],admin:boolean,edit:(e:Booking)=>void,detail:(e:Booking)=>void}){
 const scheduled=events.filter(e=>e.status==='Scheduled'&&local(e.start)&&local(e.end))
 return <article><small>Campus time · IST</small><FullCalendar plugins={[month,time,year,drag]} initialView="dayGridMonth" timeZone="UTC" height="auto" slotMinTime="00:00" allDaySlot={false} headerToolbar={{left:'prev,next today',center:'title',right:'timeGridDay,timeGridWeek,dayGridMonth,multiMonthYear'}} editable={admin} eventAllow={x=>!x.allDay||(!!x.end&&!!x.start&&x.end.getTime()-x.start.getTime()<=86400000)} events={scheduled.map(e=>({id:e.id,title:e.title,start:local(e.start),end:local(e.end)}))} eventClick={x=>{
  const target=events.find(e=>e.id===x.event.id)
  if(target)detail(target)
 }} eventChange={x=>{
  x.revert()
  const original=events.find(e=>e.id===x.event.id)
  const start=x.event.start,end=x.event.end
  if(!original||!start)return
  if(x.event.allDay){
   const date=start.toISOString().slice(0,10)
   const localTime=local(original.start).slice(10)
   const newStart=utc(date+localTime)
   const duration=Date.parse(original.end)-Date.parse(original.start)
   if(!newStart||!Number.isFinite(duration)||duration<=0)return
   edit({...original,start:newStart,end:new Date(Date.parse(newStart)+duration).toISOString()})
  }else if(end){
   const newStart=utc(start.toISOString().slice(0,16))
   const newEnd=utc(end.toISOString().slice(0,16))
   if(!newStart||!newEnd||Date.parse(newEnd)<=Date.parse(newStart))return
   edit({...original,start:newStart,end:newEnd})
  }
 }}/></article>
}
