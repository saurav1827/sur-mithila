const {chromium}=require('../browser-qa/node_modules/playwright-core')
process.env.NODE_ENV='production'
const port=3296,base='http://localhost:'+port
const app=require('next')({dev:false,hostname:'localhost',port})
let browser
async function run(){
 await app.prepare()
 const server=require('http').createServer(app.getRequestHandler())
 await new Promise(r=>server.listen(port,'localhost',r))
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']})
 const page=await browser.newPage()
 const clip='jNQXAC9IVRw'
 const slug='he-ge-budhani-mai-00395'
 const tested=[]
 page.setDefaultTimeout(20000)
 await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url())
   if(u.origin===base){
    if(req.method()!=='GET')return route.fulfill({json:{success:true}})
    if(u.pathname.startsWith('/songs/')||u.pathname==='/api/recommendations'){
     const res=await route.fetch()
     let body=await res.text()
     if(u.pathname==='/api/recommendations'){
       const data=JSON.parse(body)
       data.recommendations.forEach(s=>{s.youtube={video_id:clip};s.audio={}})
       body=JSON.stringify(data)
     }else body=body.replaceAll('xQT3TqfBhro',clip).replace(/("video_id":")([\w-]{11})"/g,'$1'+clip+'"')
     return route.fulfill({response:res,body})
    }
   }
   if(u.hostname.endsWith('youtube.com') && u.pathname.includes('/embed/')){
    if(!u.pathname.endsWith('/'+clip))return route.abort()
    tested.push(u.pathname)
   }
   return route.continue()
 })
 await page.goto(base+'/songs/'+slug,{waitUntil:'domcontentloaded',timeout:45000})
 await page.locator('.next-track').first().waitFor()
 await page.locator('.pill-btn-play').click()
 for(let j=0;j<16;j++){
   await page.waitForTimeout(3000)
   const f=page.frames().find(f=>f.url().includes('youtube.com/embed/'+clip))
   let status=await f?.evaluate(()=>{const v=document.querySelector('video');return [v?.currentTime,v?.paused,document.querySelector('.ytp-error-content')?.innerText.slice(0,120),document.querySelector('.ytp-error')?.innerText.slice(0,90)]}).catch(()=>null)
   console.log(j,page.url().split('/').pop(),status)
   if(status?.[2]||status?.[3]||(!page.url().endsWith(slug)&&status?.[0]>0))break
 }
 console.log('embeds',tested)
}
run().catch(e=>console.log(e.message.slice(0,300))).finally(async()=>{await browser?.close();process.exit()})
