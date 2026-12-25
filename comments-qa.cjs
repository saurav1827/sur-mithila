const {chromium}=require('../browser-qa/node_modules/playwright-core')
const fs=require('fs'), mongo=require('mongodb'), assert=require('node:assert/strict')
require('@next/env').loadEnvConfig(process.cwd())
const db=new mongo.MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:9000})
const name='qa_discussion_'+require('crypto').randomUUID().replaceAll('-','')
const account={name:'Test Listener',id:'isolated-test'}
const compile=file=>require('next/dist/compiled/babel/core').transformSync(fs.readFileSync(file,'utf8'),{presets:[require('next/dist/compiled/babel/preset-react')],plugins:[require('next/dist/compiled/babel/plugin-transform-modules-commonjs')]}).code
let browser,collection
async function test(){
const songs=db.db().collection('songs')
console.log('metadata',await songs.findOne({'youtube.video_id':'-Ag0QgJT37s'},{projection:{_id:0,slug:1,'poster.image_url':1}}))
collection=await db.db().createCollection(name)
const mocks={'next/server':{NextResponse:Response},mongodb:mongo,'@clerk/nextjs/server':{auth:async()=>({userId:account.id})},
'../../../lib/mongodb':{getDatabase:async()=>({collection(n){
 if(n==='comments')return collection
 if(n==='users')return {findOne:async()=>account,find:()=>({project:()=>({toArray:async()=>[account]})})}
 if(n==='songs')return {findOne:async()=>({slug:'test'})}
 throw Error(n)
}})},'../../../lib/ai-agents':{moderateComment:async()=>({isSafe:true})},'../../../lib/notification-service':{dispatchMentions:async()=>{},createNotification:async()=>{}}}
const handlers={}
new Function('exports','require',compile('app/api/comments/route.js'))(handlers,k=>mocks[k])
let code="const mods={};const require=id=>mods[id];"
function add(id,src){code+="\n(function(exports){"+src+"\n})(mods["+JSON.stringify(id)+"]={});"}
for(const [id,file] of Object.entries({react:'react/cjs/react.production.js',scheduler:'scheduler/cjs/scheduler.production.js','react-dom':'react-dom/cjs/react-dom.production.js',client:'react-dom/cjs/react-dom-client.production.js'}))add(id,fs.readFileSync('node_modules/'+file,'utf8'))
code+='mods["lucide-react"]=new Proxy({},{get:()=>()=>null});mods["../context/LanguageContext"]={useLanguage:()=>({t:(a,b)=>b})};mods["../context/AuthContext"]={useAuth:()=>({isLoaded:true,user:'+JSON.stringify(account)+'})};'
add('comments',compile('components/CommentsSection.js'))
code+="mods.client.createRoot(document.querySelector('main')).render(mods.react.createElement(mods.comments.default,{songId:'qa-test'}))"
browser=await chromium.launch({channel:'chrome'})
const page=await browser.newPage()
page.setDefaultTimeout(8000)
await page.route('**/*',async route=>{
const req=route.request()
if(req.url().includes('/api/comments')){
 const res=await handlers[req.method()]({url:req.url(),json:async()=>req.postDataJSON()})
 console.log(req.method(),res.status)
 return route.fulfill({status:res.status,contentType:'application/json',body:await res.text()})
}
return route.fulfill({contentType:'text/html',body:'<main></main><script>'+code+'</script>'})
})
await page.goto('http://localhost:3295/')
await page.getByText('No comments yet.').waitFor()
await page.locator('textarea').fill('QA comment')
await page.locator('button[type=submit]').click()
await page.getByText('QA comment',{exact:true}).waitFor()
await page.reload()
await page.getByText('QA comment',{exact:true}).waitFor()
const button=text=>page.getByRole('button',{name:text,exact:true})
const patch=page.waitForResponse(r=>r.request().method()==='PATCH')
await button('0').click();await patch
await button('Reply').first().click()
await page.locator('textarea').last().fill('QA reply')
await button('Reply').last().click()
await page.getByText('QA reply',{exact:true}).waitFor()
await page.reload()
await button('1').first().waitFor()
const rows=await collection.find().toArray()
assert.equal(rows.length,2)
const first=rows.find(r=>!r.parentId)
assert.equal(first.likes,1)
assert.equal(first.repliesCount,1)
assert.equal(rows.find(r=>r.parentId).parentId,String(first._id))
console.log('PASS post, refresh, like, reply, persisted thread')
}
test().catch(e=>{console.log(e.message.slice(0,320));process.exitCode=1}).finally(async()=>{
 if(collection && collection.collectionName===name){await collection.drop();console.log('Removed test collection')}
 await db.close();await browser?.close()
})
