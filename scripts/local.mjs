import {createRequire} from 'node:module'
import {createServer} from 'vite'
import {demo} from './demo.mjs'
import {mkdirSync} from 'node:fs'
const require=createRequire(new URL('../functions/campusync_api/package.json',import.meta.url))
const express=require('express')
mkdirSync('.local',{recursive:true})
const test=process.argv.includes('--test')
const port=test?5191:5173
const {app,login}=demo(test?':memory:':'.local/demo.sqlite')
const server=express()
server.post('/demo/:role',login)
server.use('/api/v1',(req,res,next)=>{req.url='/api/v1'+req.url;app(req,res,next)})
const vite=await createServer({root:'client',server:{middlewareMode:true,fs:{allow:['client','node_modules']},hmr:false,ws:false},appType:'spa'})
server.use(vite.middlewares)
server.listen(port,'127.0.0.1',()=>console.log('Demo http://127.0.0.1:'+port))


