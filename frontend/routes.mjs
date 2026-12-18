import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage()
 const errors=[]
 page.on('response',r=>{if(r.status()>=400)console.log(r.url(),r.status())}); page.on('pageerror',e=>errors.push(String(e)))
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
 const root='http://localhost:3000/'
 await page.goto(root)
 await page.getByText('Explore fictional demo').click()
 await page.getByText('Total balance').waitFor({timeout:50000})
 for(const route of ['accounts','budgets','goals','investments','ipos','subscriptions','reports','calculators','ai','receipts','statements','notifications','profile','settings']){
  await page.goto(root+route)
  await page.locator('header').waitFor()
  if(route==='calculators'){
   await page.getByText('Calculate',{exact:true}).click()
   await page.getByText('daily',{exact:true}).waitFor()
  }
  if(route==='ai'){
   await page.getByText('Largest category?').click()
   await page.getByRole('button',{name:'Ask FinTrack'}).click()
   await page.locator('.chat').waitFor()
  }
  console.log(route,'ok')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}