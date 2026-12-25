const {chromium}=require('../browser-qa/node_modules/playwright-core')
const fs=require('fs')
process.env.NODE_ENV='production'
require('@next/env').loadEnvConfig(process.cwd())
const {MongoClient}=require('mongodb')
const db=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:7000})
const port=3294, base='http://localhost:'+port
const app=require('next')({dev:false,hostname:'localhost',port})
const report={};let browser
async function run(){
await app.prepare()
const server=require('http').createServer(app.getRequestHandler())
await new Promise(r=>server.listen(port,'localhost',r))
const songs=db.db().collection('songs')
const song=await songs.findOne({'youtube.video_id':'xQT3TqfBhro'},{projection:{slug:1,id:1}})
console.log('song',song?.slug)
browser=await chromium.launch({channel:'chrome',headless:true})
const links=new Set(),images=new Map()
for(let route of ['/','/songs/'+song.slug]){
 const ctx=await browser.newContext({viewport:{width:1390,height:830}})
 const page=await ctx.newPage(), failures=[],errors=[]
 page.on('pageerror',e=>errors.push(e.message.slice(0,125)))
 page.on('response',r=>{
 let u=new URL(r.url())
 if(r.request().resourceType()==='image')images.set(r.url(),r.status())
 if(r.status()>=400)failures.push([u.hostname+u.pathname,r.status()])
 })
 page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED') failures.push([new URL(r.url()).hostname,r.failure()?.errorText])})
 await page.addInitScript(()=>{window.lcp=0;new PerformanceObserver(l=>window.lcp=l.getEntries().at(-1).startTime).observe({type:'largest-contentful-paint',buffered:true})})
 const res=await page.goto(base+route,{waitUntil:'commit',timeout:45000})
 const selector=route==='/'?'.feature h1':'.song-page h1'
 await page.locator(selector).first().waitFor({timeout:25000}).catch(()=>{})
 await page.waitForTimeout(2500)
 const metrics=await page.evaluate(()=>{let n=performance.getEntriesByType('navigation')[0];return {ttfb:n.responseStart,html:n.responseEnd,fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,lcp:window.lcp,js:performance.getEntriesByType('resource').filter(e=>e.name.includes('.js')).reduce((a,b)=>a+b.transferSize,0),title:document.querySelector('h1')?.innerText}})
 console.log('metrics',route,res.status(),metrics)
 for(let i=0;i<13;i++){await page.mouse.wheel(0,730);await page.waitForTimeout(380)}
 await page.evaluate(()=>document.querySelectorAll('img').forEach(img=>img.loading='eager'))
 await page.waitForTimeout(4500)
 await page.evaluate(()=>Promise.race([Promise.allSettled([...document.images].map(i=>i.decode())),new Promise(r=>setTimeout(r,16000))]))
 for(const a of await page.locator('a[href]').evaluateAll(els=>els.map(el=>el.href)))links.add(a)
 const detail=await page.evaluate(()=>({cards:document.querySelectorAll('.song-card').length,lines:document.querySelectorAll('.karaoke-line').length,comments:document.querySelector('#discussion')?.innerText.slice(-120),next:document.querySelectorAll('.next-track').length,broken:[...document.images].filter(i=>!i.naturalWidth).map(i=>i.src),images:document.images.length}))
 console.log('coverage',JSON.stringify(detail).slice(0,400),errors.slice(0,3),failures.slice(0,5))
 report[route]={metrics,detail,errors,failures}
 if(route==='/'){
  const cat=page.locator('aside a[href*="category="]').first()
  if(await cat.count()){
    await cat.click({timeout:5000})
    await page.waitForTimeout(2000)
    console.log('category click',page.url().includes('category='),await page.locator('.feed-grid .song-card').count())
  }
 }else{
   await page.locator('a[href="#discussion"]').first().click({timeout:5000})
   await page.waitForTimeout(400)
   console.log('discussion anchor',page.url().endsWith('#discussion'))
 }
 await ctx.close()
}
const urls=[...links].filter(x=>x.startsWith(base)).map(x=>new URL(x))
const slugs=[...new Set(urls.filter(x=>/^\/(songs|studio)\//.test(x.pathname)).map(x=>decodeURIComponent(x.pathname.split('/')[2])))]
const valid=await songs.distinct('slug',{slug:{$in:slugs}})
const missing=slugs.filter(s=>!valid.includes(s))
console.log('links',urls.length,'slugs',slugs.length,'missing',missing.slice(0,4),'images',images.size)
report.links=[...links];report.missing=missing;report.images=[...images]
fs.writeFileSync('../browser-qa/'+(process.argv[2]||'before')+'.json',JSON.stringify(report,null,2))
const extra=[...new Set([...links].filter(l=>!l.match(/\/(songs|studio)\//)))];
for(let url of extra){
  try{
   const local=url.startsWith(base)
   let res=await fetch(url,{method:local?'GET':'HEAD',signal:AbortSignal.timeout(12000)})
   const html=local?await res.text():''
   if(!res.ok||html.includes('data-dgst')||!local)console.log('destination',url,res.status,html.includes('data-dgst'))
  }catch(e){console.log('link error',url,e.message)}
}
console.log('additional links tested',extra.length)
const studio=await fetch(base+'/studio/'+song.slug,{redirect:'manual'})
console.log('studio login redirect',studio.status,studio.headers.get('location')?.includes('signin'))
await browser.close()
await db.close()
server.close()
}
run().then(()=>process.exit(0)).catch(async e=>{console.log(e.message.slice(0,260));await browser?.close();process.exit(1)})
