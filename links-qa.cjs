const {chromium}=require('../browser-qa/node_modules/playwright-core')
process.env.NODE_ENV='production'
const app=require('next')({dev:false,port:3297,hostname:'localhost'})
const base='http://localhost:3297'
const links=require('../browser-qa/after.json').links.filter(l=>l.startsWith('http://localhost:3294')).map(l=>l.replace('3294','3297'))
let browser
async function run(){
 await app.prepare()
 const server=require('http').createServer(app.getRequestHandler())
 await new Promise(r=>server.listen(3297,'localhost',r))
 browser=await chromium.launch({channel:'chrome'})
 const page=await browser.newPage()
 await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:50000})
 await page.locator('aside a[href*="category="]').first().click()
 await page.waitForSelector('.feed-grid .song-card',{timeout:20000}).catch(()=>{})
 console.log('click',page.url(),await page.locator('h1').allInnerTexts(),await page.locator('.feed-grid .song-card').count())
 await browser.close()
 let failed=[],count=0,login=0
 async function check(){
  while(links.length){
   let l=links.shift()
   try{
    const res=await fetch(l,{redirect:'manual',signal:AbortSignal.timeout(20000)})
    if(l.includes('/studio/') && res.status===307 && res.headers.get('location')?.includes('signin')){login++;continue}
    const text=await res.text()
    if(res.status!==200||/data-dgst="(?!BAILOUT)/.test(text)||(l.includes('/songs/')&&!text.includes('song-lyrics'))||(l.includes('category=')&&!text.includes('feed-grid')))failed.push([l,res.status,text.includes('feed-grid')])
    else count++
   }catch(e){failed.push([l,e.name])}
  }
 }
 await Promise.all(Array.from({length:4},check))
 console.log({count,login,failed:failed.length,examples:failed.slice(0,5)})
 require('fs').writeFileSync('../browser-qa/failed.json',JSON.stringify(failed))
}
run().catch(e=>console.log(e.message.slice(0,340))).finally(async()=>{await browser?.close();process.exit()})
