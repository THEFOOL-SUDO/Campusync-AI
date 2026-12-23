import {test,expect} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {metrics} from '../client/src/Reports'
function trackErrors(page:import('@playwright/test').Page){
 const errors:string[]=[]
 page.on('console',m=>{
  if(m.type()!=='error')return
  const text=m.text()
  // Expected unauthenticated probe on initial landing load
  if(text.includes('401 (Unauthorized)')&&m.location().url.includes('/api/v1/state'))return
  // Pre-existing Vite middlewareMode dev client trying to open WS port 24678 (ws:false in local.mjs)
  if(text.includes('24678')||text.includes('[vite] failed to connect to websocket')||text==='WebSocket closed without opened.')return
  errors.push(text)
 })
 page.on('pageerror',e=>{
  if(e.message==='WebSocket closed without opened.')return
  errors.push(e.message)
 })
 return errors
}
async function audit(page:import('@playwright/test').Page){
 await page.evaluate(()=>Promise.all(document.getAnimations({subtree:true}).filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))))
 const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa']).analyze()
 expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([])
}
test('landing and coordinator flow',async({page})=>{
 const errors=trackErrors(page)
 await page.setViewportSize({width:1360,height:850})
 await page.goto('/')
 await audit(page)
 const button=(name:string)=>page.getByRole('button',{name,exact:true})
 await button('Open demo').click()
 await page.getByRole('dialog').getByRole('button',{name:/coordinator/i}).click()
 await expect(page.getByText('Hello, Mira')).toBeVisible()
 await audit(page)
 const state=await (await page.request.get('/api/v1/state')).json()
 expect(metrics(state)['Total events']).toBe(state.events.length)
 await expect(page.locator('.stats strong').first()).toHaveText(String(state.events.length))
 await page.screenshot({path:'.local/dashboard.jpg'})
 await button('New event').click()
 await page.getByLabel('Event title').fill('Reading circle')
 await button('Check availability').click()
 await expect(button('Confirm booking')).toBeDisabled()
 await page.locator('dialog .role').first().click()
 await button('Check availability').click()
 await button('Confirm booking').click()
 await expect(page.getByText('Reading circle',{exact:true})).toBeVisible()
 await button('Calendar').click()
 await expect(page.locator('.fc')).toBeVisible()
 await button('SYNC').click()
 await page.getByPlaceholder('Ask SYNC').fill('Find a hall for 60 people tomorrow from 2 PM to 4 PM')
 await button('Ask SYNC').click()
 await expect(page.getByText(/rank schedule alternatives/)).toBeVisible()
 await button('Requests').click()
 await expect(page.locator('h1')).toHaveText('Requests')
 await expect(page.getByRole('tab',{name:'All'})).toHaveAttribute('aria-selected','true')
 await page.getByRole('tab',{name:'Pending'}).click()
 await expect(page.getByRole('tab',{name:'Pending'})).toHaveAttribute('aria-selected','true')
 await expect(page.getByText('Debate finals')).toBeVisible()
 await page.getByRole('tab',{name:'Rejected'}).click()
 await expect(page.getByText('No requests found.')).toBeVisible()
 await page.getByRole('tab',{name:'All'}).click()
 for(const name of ['Venues','People','Reports','Audit','Settings']){await button(name).click();await expect(page.locator('h1')).toHaveText(name)}
 await page.getByLabel('Theme').selectOption('Dark')
 await expect(page.locator('html')).toHaveClass(/Dark/)
 await expect(page.locator('body')).toHaveClass(/Dark/)
 await audit(page)
 await page.getByLabel('Theme').selectOption('Light')
 await expect(page.locator('html')).not.toHaveClass(/Dark/)
 await button('Sign out').click()
 await expect(button('Open demo')).toBeVisible()
 expect(errors).toEqual([])
})
test('mobile student reduced motion and accessibility',async({page})=>{
 const errors=trackErrors(page)
 await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:390,height:844});await page.goto('/')
 await expect(page.locator('canvas')).toHaveCount(0)
 await page.screenshot({path:'.local/mobile.jpg'})
 await audit(page)
 await page.getByText('Open demo').click();await page.getByRole('dialog').getByRole('button',{name:/student/i}).click()
 await expect(page.getByText('Hello, Tara')).toBeVisible()
 await expect(page.getByText('New event')).toHaveCount(0)
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
 await audit(page)
 expect(errors).toEqual([])
})
test('staff request goes to the review queue',async({page})=>{
 const errors=trackErrors(page)
 await page.goto('/');await page.getByText('Open demo').click();await page.getByRole('dialog').getByRole('button',{name:/^staff/i}).click()
 await page.getByText('New request').click()
 await page.getByLabel('Event title').fill('Staff workshop')
 await page.getByText('Check availability').click()
 await page.getByText('Submit for approval').click()
 await expect(page.getByRole('dialog')).toHaveCount(0)
 await page.getByText('Requests',{exact:true}).click()
 await expect(page.getByText('Staff workshop')).toBeVisible()
 await expect(page.getByText('Confirm approval')).toHaveCount(0)
 expect(errors).toEqual([])
})



