const catalyst=require('zcatalyst-sdk-node')
const {empty,check}=require('./domain')
const {gzipSync,gunzipSync}=require('node:zlib')
// This release cannot publish cloud changes even if a remote variable is set.
const writesEnabled=false
const EXPECTED_PROJECT_ID='61518000000112001'
const EXPECTED_ENV='development'
let cachedStatus
function assertTarget(app){
 const target=String(app.config.projectId)===EXPECTED_PROJECT_ID&&String(app.config.environment).toLowerCase()===EXPECTED_ENV
 check(target,'Invalid environment',503)
}
function isDuplicateError(err){
 const code=String(err?.code||'').toUpperCase()
 const msg=String(err?.message||'').toLowerCase()
 return code.includes('UNIQUE')||code.includes('DUPLICATE')||err?.statusCode===409||msg.includes('unique')||msg.includes('duplicate')||msg.includes('already exists')
}
function isAuthMissingError(err){
 const status=Number(err?.statusCode||err?.status||0)
 if(status===401||status===403)return true
 const code=String(err?.code||'').toLowerCase()
 const msg=String(err?.message||'').toLowerCase()
 return code==='auth/invalid_credential'||code==='invalid_credential'||code==='unauthenticated'||code==='invalid_session'||msg.includes('missing user credentials')||msg.includes('no user credentials')||msg.includes('user credential is not initialised')||msg.includes('not logged in')||msg.includes('invalid session')||msg.includes('unauthenticated')
}
async function health(req){
 let app
 try{
 app=catalyst.initialize(req,{scope:'admin'})
 }catch{
 try{
 app=catalyst.initialize(req)
 }catch{
 check(false,'Catalyst SDK unavailable',503)
 }
 }
 assertTarget(app)
 if(cachedStatus&&Date.now()<cachedStatus.until)return cachedStatus.result
 const tables=await app.datastore().getAllTables()
 const names=tables.map(t=>t.toJSON().table_name)
 const configured=['CampusParts','CampusRevisions'].every(n=>names.includes(n))
 const result={service:'campusync',environment:'Development',writesEnabled,sdk:'connected',storage:configured?'tables present':'setup required'}
 cachedStatus={until:Date.now()+60000,result}
 return result
}
// Publish immutable chunks through a single unique revision insert. Never overwrite an earlier revision.
function repository(app){
 const table=name=>app.datastore().table(name)
 return {
 async load(){
 const [row]=await app.zcql().executeZCQLQuery('SELECT * FROM CampusRevisions ORDER BY Revision DESC LIMIT 1')
 if(!row){
 const db=empty(),id=process.env.CAMPUSYNC_OWNER_ID
 check(/^\d{5,30}$/.test(id||''),'Missing owner',503)
 db.users.push({id,name:'Coordinator',role:'coordinator',active:true,groups:[],blocks:[]})
 return db
 }
 const {Revision,Parts}=row.CampusRevisions
 const rev=Number(Revision)
 check(Number.isInteger(rev)&&rev>=0,'Invalid revision',503)
 const ids=JSON.parse(Parts)
 check(Array.isArray(ids)&&ids.length>0&&ids.length<=20,'Invalid snapshot parts',503)
 const chunks=await Promise.all(ids.map(id=>table('CampusParts').getRow(id)))
 const db=JSON.parse(gunzipSync(Buffer.from(chunks.map(x=>x.Payload).join(''),'base64')).toString())
 check(db.version===rev,'Snapshot mismatch',503)
 return db
 },
 async save(db){
 check(writesEnabled&&process.env.CAMPUSYNC_WRITES==='verified','Cloud write gate closed',503)
 check(Number.isInteger(db.version)&&db.version>=0,'Invalid revision',400)
 const parts=gzipSync(JSON.stringify(db)).toString('base64').match(/.{1,9500}/g)||[]
 check(parts.length>0&&parts.length<=20,'Archive required',503)
 const ids=[]
 try{
 for(const Payload of parts)ids.push(String((await table('CampusParts').insertRow({Payload})).ROWID))
 await table('CampusRevisions').insertRow({Revision:Number(db.version),Parts:JSON.stringify(ids)})
 }catch(err){
 if(ids.length)await Promise.allSettled(ids.map(id=>table('CampusParts').deleteRow(id)))
 if(isDuplicateError(err))check(false,'Concurrent change. Refresh before retrying.',409)
 throw Object.assign(new Error('Storage write failed'),{status:503,code:err?.code})
 }
 }}
}
module.exports=require('./api')(async req=>{
 let session
 try{
 session=catalyst.initialize(req,{scope:'user'})
 }catch(err){
 if(isAuthMissingError(err))check(false,'Sign in required',401)
 throw Object.assign(new Error('Authentication initialization failed'),{status:503,code:err?.code})
 }
 assertTarget(session)
 let current
 try{
 current=await session.userManagement().getCurrentUser()
 }catch(err){
 if(isAuthMissingError(err))check(false,'Sign in required',401)
 throw Object.assign(new Error('Authentication service unavailable'),{status:503,code:err?.code})
 }
 check(current?.user_id,'Sign in required',401)
 const admin=catalyst.initialize(req,{scope:'admin'})
 assertTarget(admin)
 return {id:String(current.user_id),repo:repository(admin),readOnly:!writesEnabled}
},health)
