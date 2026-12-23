const express=require('express'),helmet=require('helmet'),{rateLimit,ipKeyGenerator}=require('express-rate-limit'),{z}=require('zod')
const {user,view,apply,simulate,check}=require('./domain')
const {longText}=require('./scheduling')
const {createHash}=require('node:crypto')
function canonical(v){
 if(Array.isArray(v))return v.map(canonical)
 if(v&&typeof v==='object'){
 return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]))
 }
 return v
}
function limiter(limit){
 return rateLimit({
 limit,
 windowMs:60000,
 standardHeaders:'draft-8',
 legacyHeaders:false,
 keyGenerator:req=>ipKeyGenerator(req.ip||'127.0.0.1'),
 handler:(_,res)=>res.status(429).json({error:'Try again in one minute',requestId:res.locals.id})
 })
}
module.exports=function api(connect,health){
 const app=express()
 app.use(helmet(),(req,res,next)=>{res.locals.id=crypto.randomUUID();res.set({'Cache-Control':'no-store','X-Request-ID':res.locals.id});next()},express.json({limit:'128kb'}))
 const router=express.Router()
 if(health)router.get('/health',limiter(120),async(req,res)=>res.json(await health(req)))
 router.use(limiter(120),async(req,res,next)=>{
 check(req.method==='GET'||(req.is('application/json')&&req.get('X-Campusync')==='1'&&(!req.get('sec-fetch-site')||req.get('sec-fetch-site')==='same-origin')),'Invalid origin')
 res.locals.session=await connect(req);next()
 })
 router.get('/state',async(req,res)=>{
 const {id,repo}=res.locals.session,db=await repo.load()
 res.json({...view(db,user(db,id)),readOnly:!!res.locals.session.readOnly,external:require('./provider').enabled()})
 })
 router.get('/events',async(req,res)=>{
 const {id,repo}=res.locals.session,db=await repo.load()
 const {page,q}=z.object({page:z.coerce.number().int().min(1).default(1),q:z.string().max(100).default('')}).parse(req.query)
 const events=view(db,user(db,id)).events.filter(e=>e.title.toLowerCase().includes(q.toLowerCase())).sort((a,b)=>a.start.localeCompare(b.start))
 res.json({page,total:events.length,events:events.slice((page-1)*25,page*25)})
 })
 const syncLimiter=rateLimit({
 limit:20,
 windowMs:60000,
 standardHeaders:'draft-8',
 legacyHeaders:false,
 keyGenerator:(req,res)=>res.locals.session?.id||ipKeyGenerator(req.ip||'127.0.0.1'),
 handler:(_,res)=>res.status(429).json({error:'Too many assistant requests. Try again in one minute',requestId:res.locals.id})
 })
 router.post('/:op',async(req,res,next)=>{
 if(req.params.op==='sync')return syncLimiter(req,res,next)
 return next()
 },async(req,res)=>{
 const op=req.params.op
 check(!res.locals.session.readOnly||op==='simulate','Development is read-only',423)
 const {id,repo}=res.locals.session,db=await repo.load(),u=user(db,id),b=z.record(z.string(),z.unknown()).parse(req.body)
 if(op==='simulate')return res.json(simulate(db,u,b))
 const key=z.uuid().parse(req.get('Idempotency-Key')),hash=createHash('sha256').update(JSON.stringify(canonical([op,b]))).digest('hex')
 const prior=db.keys.find(k=>k.key===key&&k.id===id)
 if(prior){check(prior.hash===hash,'Key already used',409);return res.json({replayed:true})}
 const version=z.number().int().min(0).parse(b.version)
 check(db.version===version,'Schedule changed. Refresh and review.',409)
 const started=performance.now()
 let provider
 if(op==='sync'){
 const prompt=longText(500).parse(b.prompt)
 if(require('./provider').enabled()){
 check(b.external===true,'Confirm external processing first',400)
 if(u.role!=='student'){
 const parsed=await require('./provider').classify(prompt)
 provider=()=>parsed
 }
 }
 }
 const result=apply(db,u,op,b,res.locals.id,provider)
 db.keys.push({key,id,hash})
 db.version++
 for(const row of db.audit){if(row.requestId!==res.locals.id)break;row.ms=performance.now()-started}
 await repo.save(db)
 res.json({version:db.version,result})
 })
 app.use('/api/v1',router)
 app.use((err,req,res,next)=>{
 const invalid=err instanceof z.ZodError
 const rawStatus=Number(err?.status||err?.statusCode||0)
 const status=invalid?400:(rawStatus>=400&&rawStatus<600?rawStatus:500)
 if(status>=500)console.error('Request failed',res.locals.id,status,err?.code||'ERR_INTERNAL')
 res.status(status).json({requestId:res.locals.id,error:invalid?err.issues[0].path.join('.')+' '+err.issues[0].message:status>=500?'Storage or configuration unavailable':err.type?'Invalid body':err.message})
 })
 return app
}

