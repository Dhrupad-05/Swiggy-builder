import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'3197'},stdio:['ignore','pipe','inherit']})
try{
await new Promise((ok,fail)=>{child.stdout.once('data',ok);child.once('exit',fail)})
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']})
try{
for(let width of [1280,390]){
const p=await browser.newPage({viewport:{width,height:900}})
p.setDefaultTimeout(2200)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
await p.goto('http://localhost:3197')
const click=v=>p.locator('[data-do="'+v+'"]:visible').first().click()
const check=async s=>{await p.getByText(s,{exact:false}).first().waitFor();assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))}
if(process.env.SNAP)await p.screenshot({path:'/tmp/campus'+width+'.png'})
await click('add:4');await click('cart');await check('₹365');await click('offer');await check('₹345');await click('order');await check('Demo order placed');await click('advance:1001');await check('At pickup');await click('close')
await click('page:1');await check('135 external');await click('vote:Replace it');await check('Chicken & naan');await click('vote:Add a side');await check('Soya masala')
await click('page:2');await p.locator('[data-key=now]').fill('20:25');await check('Too close to curfew');await click('safe');await check('Leave at');await click('safe')
// next
assert.deepEqual(errors,[]);await p.close();console.log('Passed',width)
}
}finally{await browser.close()}
}finally{child.kill()}
