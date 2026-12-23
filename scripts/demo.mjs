import {DatabaseSync} from 'node:sqlite'
import domain from '../functions/campusync_api/domain.js'
import api from '../functions/campusync_api/api.js'
import {randomUUID} from 'node:crypto'
export function seed(){
 const db=domain.empty()
 db.departments=['Computer Science','Design','Student Affairs']
 db.groups=['Year 1','Robotics Club','Design Society']
 db.users=['coordinator','staff','student'].map((role,i)=>({id:role,role,name:['Mira Rao','Arun Shah','Tara Das'][i],active:true,groups:i===2?['Year 1']:[],blocks:[]}))
 db.venues=['Orchid Auditorium','Maple Hall','Studio 04','Innovation Lab','Central Lawn'].map((name,i)=>({name,id:'v'+i,type:['Auditorium','Seminar hall','Classroom','Laboratory','Open ground'][i],location:['Main Building','East Wing','Arts Block','Tech Block','North Gate'][i],floor:'Ground',capacity:[420,160,60,80,800][i],access:'Step-free entry',active:true,open:'07:00',close:'21:00',facilities:i===4?['Speakers']:['Projector','Internet',i===3?'Computers':'Microphone'],blocks:[],department:db.departments[i%3]}))
 const day=new Date(Date.now()+19800000).toISOString().slice(0,10)
 const at=(i,h)=>new Date(Date.parse(day+'T00:00:00+05:30')+(i*24+h)*3600000).toISOString()
 db.events=['Design systems workshop','Robotics open house','Campus founders forum','Creative coding lab','Spring music festival','Research roundtable','Alumni panel','Open studio'].map((title,i)=>({id:'e'+i,title,start:at([0,0,1,2,3,5,-2,-5][i],i===1?15:10),end:at([0,0,1,2,3,5,-2,-5][i],i===1?17:12),category:['Academic','Club','Placement','Department'][i%4],department:db.departments[i%3],organizer:'Arun Shah',owner:'staff',staff:['staff'],groups:i===1?['Robotics Club']:[],description:'An open session with talks, activities and time for questions.',people:[40,120,280,50,360,100,210,35][i],venue:'v'+[2,1,0,3,4,1,0,2][i],mandatory:false,facilities:[],buffer:10,weeks:1,status:'Scheduled',tasks:[],created:at(-10,8),modified:at(-10,8)}))
 domain.apply(db,db.users[1],'request',{data:{...db.events[2],title:'Debate finals',category:'Club'}},randomUUID())
 domain.apply(db,db.users[0],'announce',{text:'Welcome to the sample campus. Explore the calendar and try a booking.'},randomUUID())
 return db
}
export function demo(path=':memory:'){
 const sql=new DatabaseSync(path)
 sql.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS snapshots(version INTEGER PRIMARY KEY, data TEXT NOT NULL)')
 sql.prepare('INSERT OR IGNORE INTO snapshots VALUES(0,?)').run(JSON.stringify(seed()))
 const repo={load:()=>JSON.parse(sql.prepare('SELECT data FROM snapshots ORDER BY version DESC LIMIT 1').get().data),save:db=>{
 const result=sql.prepare('INSERT OR IGNORE INTO snapshots VALUES(?,?)').run(db.version,JSON.stringify(db))
 domain.check(result.changes===1,'Concurrent change. Refresh and review.',409)
 }}
 const sessions=new Map()
 const app=api(async req=>{
 const token=req.get('cookie')?.match(/(?:^|;\s*)demo=([^;]+)/)?.[1]
 domain.check(sessions.has(token),'Choose a demo role',401)
 return {id:sessions.get(token),repo}
 })
 return {app,repo,login(req,res){
 if(req.get('X-Campusync')!=='1'||req.get('sec-fetch-site')==='cross-site')return res.sendStatus(403)
 const role=req.params.role
 const old=req.get('cookie')?.match(/(?:^|;\s*)demo=([^;]+)/)?.[1]
 sessions.delete(old)
 if(role==='logout')return res.clearCookie('demo').json({})
 if(!['student','staff','coordinator'].includes(role))return res.sendStatus(400)
 const key=randomUUID();sessions.set(key,role)
 res.cookie('demo',key,{httpOnly:true,sameSite:'strict'}).json({})
 }}
}
