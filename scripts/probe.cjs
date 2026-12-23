// Local CLI emulator only. This file must never be included in the deployed function.
const catalyst=require('zcatalyst-sdk-node')
const {randomUUID}=require('node:crypto')
const assert=require('node:assert/strict')
let used=false
module.exports=async(req,res)=>{
 res.setHeader('Content-Type','application/json')
 if(used||req.method!=='POST'||req.headers['x-integrity-probe']!=='run'||req.headers.origin){
 res.statusCode=403;return res.end('{}')
 }
 used=true
 try{
 const app=catalyst.initialize(req,{scope:'admin'})
 assert.equal(String(app.config.projectId),'61518000000112001')
 assert.equal(app.config.environment.toLowerCase(),'development')
 const table=app.datastore().table('CampusIntegrityProbe')
 const columns=await table.getAllColumns()
 const unique=columns.find(x=>x.column_name==='Trial')
 assert.ok(unique?.is_unique&&unique?.is_mandatory,'Probe needs a unique mandatory field')
 const trials=[]
 for(let run=0;run<3;run++){
 const Trial=Date.now()*100+run
 assert.ok(Number.isSafeInteger(Trial))
 const results=await Promise.allSettled(Array.from({length:6},()=>table.insertRow({Trial})))
 const successes=results.filter(x=>x.status==='fulfilled').length
 const failures=results.filter(x=>x.status==='rejected').map(x=>String(x.reason.code||'unknown').slice(0,60))
 const rows=await app.zcql().executeZCQLQuery('SELECT Trial FROM CampusIntegrityProbe WHERE Trial = '+Trial)
 trials.push({successes,failures,observed:rows.length})
 if(successes!==1||rows.length!==1)break
 }
 res.end(JSON.stringify({trials}))
 }catch(e){res.statusCode=500;res.end(JSON.stringify({failure:String(e.code||e.name),detail:e.name==='AssertionError'?e.message:'SDK operation failed'}))}
}
