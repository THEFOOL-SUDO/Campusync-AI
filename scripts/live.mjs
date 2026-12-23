import {chromium} from '@playwright/test'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
mkdirSync('.local',{recursive:true})
const base=new URL(process.argv[2])
assert.equal(base.protocol,'https:')
assert.equal(base.hostname.split('.')[0],'campusync-ai-60081084498')
assert.equal(base.hostname.split('.')[1],'development')
assert.ok(base.hostname.endsWith('.in'))
const api=new URL('/server/campusync_api/api/v1/',base)
let failures=0
async function run(label,fn){
 try{const info=await fn();console.log('PASS',label,info??'')}
 catch(e){failures++;console.log('FAIL',label,e.message.split('\n')[0].slice(0,150))}
}
for(const [path,status] of [['health',200],['state',401],['events',401]]){
 await run(path,async()=>{
 const r=await fetch(new URL(path,api),{redirect:'manual',signal:AbortSignal.timeout(30000)})
 console.log(path,r.status,r.headers.get('content-type'))
 assert.equal(r.status,status)
 const body=await r.json()
 if(path==='health'){assert.equal(body.environment,'Development');assert.equal(body.writesEnabled,false);assert.equal(body.sdk,'connected');return body.storage}
 assert.equal(body.error,'Sign in required')
 })
}
const browser=await chromium.launch({channel:'chrome'})
try{
 for(const width of [1360,390]){
 const context=await browser.newContext({viewport:{width,height:850},reducedMotion:width===390?'reduce':'no-preference'})
 const page=await context.newPage(); page.setDefaultTimeout(25000)
 const errors=[]
 page.on('pageerror',err=>errors.push(err.name))
 await run('landing '+width,async()=>{
 const r=await page.goto(base.href,{waitUntil:'load'})
 assert.equal(r.status(),200)
 await page.getByText('Get started',{exact:true}).waitFor({timeout:7000})
 await page.locator('.hero img').evaluate(img=>img.decode())
 await page.waitForTimeout(1100)
 console.log(await page.evaluate(()=>({loadMs:Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd),bytes:performance.getEntriesByType('resource').reduce((n,x)=>n+x.transferSize,0),overflow:document.documentElement.scrollWidth>innerWidth,art:document.querySelector('.hero img')?.naturalWidth})))
 await page.screenshot({path:'.local/live-'+width+'.jpg'})
 assert.equal(await page.locator('body').getByText(/open demo|explore demo/i).count(),0)
 assert.equal(await page.getByRole('alert').count(),0)
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 assert.ok(await page.locator('.hero img').evaluate(x=>x.naturalWidth>0))
 if(width===390)assert.equal(await page.locator('canvas').count(),0)
 await page.locator('#faq summary').first().click()
 assert.ok(await page.locator('#faq details').first().evaluate(x=>x.open))
 assert.deepEqual(errors,[])
 })
 await page.waitForTimeout(900);await run('axe '+width,async()=>{
 const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa']).analyze()
 for(const v of results.violations)console.log(v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary]));assert.deepEqual(results.violations.map(v=>v.id),[])
 })
 if(width===1360)await run('hosted login',async()=>{
 await page.locator('header button').first().click({timeout:5000})
 await page.waitForURL('**/__catalyst/auth/login**',{timeout:15000});await page.waitForTimeout(3000)
 const url=new URL(page.url())
 console.log('Auth destination',url.hostname,url.pathname,await page.title())
 await page.screenshot({path:'.local/login.jpg'})
 const message=await page.locator('body').innerText()
 if(/not configured|not enabled|invalid |not found|error occurred|unable to/i.test(message))throw Error('Hosted authentication needs setup')
 assert.ok(await page.locator('input[type=email],input[type=password],input[name=LOGIN_ID],iframe').count()||/email address|forgot password|sign in with/i.test(message))
 })
 await context.close()
 }
}finally{await browser.close()}
process.exitCode=failures?1:0




