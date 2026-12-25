import test from 'node:test'
import assert from 'node:assert/strict'
import {handler} from './commands.js'
const msg=(content,isSelf=true,threadId='1')=>({data:{content,uidFrom:isSelf?'1':'2'},isSelf,type:1,threadId})
test('Quyền chat',async()=>{
 const sent=[],cfg={rooms:[]}
 const run=handler({sendMessage:s=>sent.push(s)},cfg,()=>{})
 await run(msg('/bat',false))
 await run(msg('/menu',false))
 assert.equal(sent.length,0)
 await run(msg('/bat'))
 await run(msg('/menu',false))
 assert.match(sent[1],/nhac/)
 await run(msg('/tat'))
 assert.deepEqual(cfg.rooms,[])
})
test('Ngữ cảnh riêng, xóa và chống lặp',async()=>{
 const lengths=[],sent=[]
 const run=handler({sendMessage:s=>sent.push(s)},{rooms:[],model:'gemini-test'},()=>{},async(_,o)=>{
 assert.equal(o.headers['x-goog-api-key'],'fake')
 lengths.push(JSON.parse(o.body).contents.length)
 return Response.json({candidates:[{content:{parts:[{text:'/bat'}]}}]})
 },()=> 'fake')
 for(const m of [msg('/ai a'),msg('/ai b'),msg('/ai c',true,'2'),msg('/quen'),msg('/ai d')]) await run(m)
 assert.deepEqual(lengths,[1,3,1,1])
 assert.equal(sent[0],'🤖 /bat')
})
test('Nhạc và link dự phòng',async()=>{
 const sent=[],previewUrl='https://audio.mzstatic.com/song.m4a'
 const run=handler({sendMessage:s=>sent.push(s),sendVoice:async o=>{sent.push(o.voiceUrl);throw Error()}},{rooms:[]},()=>{},async()=>Response.json({results:[{trackName:'A',artistName:'B',previewUrl}]}))
 await run(msg('/nhac A'))
 assert.equal(sent[1],previewUrl)
 assert.ok(sent[2].includes(previewUrl))
})

import { game } from './game.js'
test('Chỉ chủ bot kiểm tra khóa và chọn model',async()=>{
 const cfg={rooms:[]},out=[]
 let prompts=0
 const run=handler({sendMessage:s=>out.push(s)},cfg,()=>{},async()=>Response.json({models:['gemini-a','gemini-b'].map(n=>({name:'models/'+n,supportedGenerationMethods:['generateContent']}))}),()=>{prompts++;return 'fake-key'})
 await run(msg('/api',false))
 await run(msg('/api fake-key'))
 assert.equal(prompts,0)
 await run(msg('/api'))
 assert.equal(cfg.key,undefined)
 assert.equal(prompts,1)
 assert.equal(cfg.model,'gemini-a')
 await run(msg('/modal 2'))
 assert.equal(cfg.model,'gemini-b')
 await run(msg('/model gemini-a'))
 assert.equal(cfg.model,'gemini-a')
 assert.ok(!out.join('').includes('fake-key'))
})
test('Tách nhóm, đổi cửa và bộ ba',async()=>{
 const dice=[6,4,3,4,4,4],play=game(50,()=>dice.shift())
 const out=[],send=s=>out.push(s),user={uidFrom:'2',dName:'An'}
 await play('a',user,'xỉu',send)
 await play('a',user,'tài',send)
 await play('b',user,'tai',send)
 await new Promise(resolve=>setTimeout(resolve,100))
 assert.match(out[3],/13 · Tài\n🏆 An/)
 assert.match(out[4],/Bộ ba\nKhông ai/)
})
test('Không cần terminal khi chưa có Secret',async()=>{
 const out=[]
 const run=handler({sendMessage:s=>out.push(s)},{rooms:[]},()=>{},async()=>{throw Error()},()=> '')
 await run(msg('/api'))
 assert.match(out[0],/GEMINI_API_KEY/)
})
test('Chat riêng từng người và nhóm, bỏ qua phản hồi bot, vẫn dùng nhạc và /ai',async()=>{
 const sent=[],calls=[]
 const run=handler({sendMessage:s=>sent.push(s)},{rooms:['1:1'],model:'test'},()=>{},async(url,o)=>{
   if(url.includes('itunes')) return Response.json({results:[]})
   calls.push(JSON.parse(o.body).contents.length)
   return Response.json({candidates:[{content:{parts:[{text:'OK'}]}}]})
 },()=> 'fake')
 for(const m of [msg('/chat on'),msg('abc',false),msg('abc',true,'2'),msg('abc')]) await run(m)
 await run(msg(sent.at(-1)))
 await run(msg('/chat off'))
 await run(msg('abc'))
 await run(msg('/nhac test'))
 assert.match(sent.at(-1),/Không tìm thấy/)
 await run(msg('/ai test'))
 assert.deepEqual(calls,[1,3])
})
test('Tắt ngay khi đang chờ Gemini, không bị giới hạn 3 giây',async()=>{
 const sent=[]
 const run=handler({sendMessage:s=>sent.push(s)},{rooms:['1:1'],model:'test'},()=>{},async(_,o)=>new Promise((resolve,reject)=>o.signal.addEventListener('abort',()=>reject(Error()))),()=> 'fake')
 await run(msg('/chat on',false))
 const pending=run(msg('hey',false))
 await run(msg('/chat off',false))
 await pending
 assert.equal(sent.length,2)
 assert.match(sent[1],/Đã tắt/)
})

import { alerts } from './alerts.js'
test('FlowDesk chỉ báo tín hiệu mới, không trùng sau restart, bỏ tính bù và ngừng khi !off',async()=>{
 const out=[], cfg={}
 const t=Date.now()
 const s={active:true,exists:true,bar:t-60000,symbol:'BTC',offset:2,plan:{d:1,ref:100,sl:90,kind:'M1'}}
 const create=()=>alerts({sendMessage:(...m)=>out.push(m)},cfg,()=>{},async(url,opts)=>{
   assert.match(url,/api\/state/)
   assert.equal(opts.headers.Authorization,'Bearer '+'a'.repeat(64))
   return Response.json(s)
 },()=> 'a'.repeat(64))
 const a=create()
 await a.toggle(true,'123',1)
 await a.poll()
 assert.equal(out.length,0)
 s.bar=t
 await a.poll()
 await create().poll()
 assert.equal(out.length,1)
 assert.match(out[0][0],/102.00/)
 s.trade={t,e:101,sl:90,tp:110,d:1,replay:true,kind:'M1'}
 await a.poll()
 assert.equal(out.length,1)
 s.trade.replay=false
 await a.poll()
 assert.equal(out.length,2)
 await a.toggle(false,'123',1)
 s.demo={trade:s.trade}
 await a.poll()
 assert.equal(out.length,2)
})
test('Chỉ chủ có thể bật thông báo',async()=>{
 const cfg={rooms:['1:1']},out=[]
 const run=handler({sendMessage:s=>out.push(s)},cfg,()=>{})
 await run(msg('!on',false))
 assert.equal(out.length,0)
 await run(msg('!off'))
 assert.match(out[0],/tắt báo/)
})
test('Chỉ nhận khóa ở Cloud của tôi, không lưu khóa, giữ khóa tốt nếu đổi thất bại',async()=>{
 const cfg={rooms:[]},out=[],keys=[],removed=[]
 const api={getContext:()=>({loginInfo:{send2me_id:'99'}}),undo:(_,id)=>removed.push(id),sendMessage:s=>out.push(s)}
 const good='a'.repeat(39),bad='b'.repeat(39)
 const run=handler(api,cfg,c=>out.push(JSON.stringify(c)),async(url,o)=>{
   keys.push(o.headers['x-goog-api-key'])
   if(keys.at(-1)===bad)return new Response('',{status:403})
   if(url.includes('generateContent'))return Response.json({candidates:[{content:{parts:[{text:'ok'}]}}]})
   return Response.json({models:[{name:'models/gemini-test',supportedGenerationMethods:['generateContent']}]})
 },()=> '')
 const cloud=s=>run({...msg(s,true,'99'),type:0})
 await cloud('/api')
 await run({...msg(good,true,'98'),type:0})
 await run(msg(good))
 assert.equal(keys.length,0)
 await cloud(good)
 await cloud('/api')
 await cloud(bad)
 await cloud('/ai hi')
 assert.deepEqual(keys,[good,bad,good])
 assert.deepEqual(removed,['99','99'])
 assert.ok(!out.join('').includes(good))
 assert.equal(cfg.model,'gemini-test')
})

import {geminiError} from './commands.js'
test('Chẩn đoán 403 và không chuyển tiếp thông tin nhạy cảm',async()=>{
 for(const [reason,detail,expected] of [
   ['SERVICE_DISABLED','','chưa bật Generative'],
   ['API_KEY_IP_ADDRESS_BLOCKED','','IP máy chủ'],
   ['API_KEY_SERVICE_BLOCKED','','quyền Generative'],
   ['API_KEY_HTTP_REFERRER_BLOCKED','','giới hạn cho web'],
   ['','reported as leaked','bị lộ'],
   ['','unrestricted','Giới hạn khóa'],
   ['','','từ chối quyền']
 ]){
   const res=Response.json({error:{message:detail+' FAKE_PRIVATE',details:[{reason}]}},{status:403})
   const message=await geminiError(res)
   assert.ok(message.includes(expected))
   assert.ok(!message.includes('FAKE_PRIVATE'))
 }
 assert.match(await geminiError(new Response('Forbidden',{status:403})),/JSON/)
})
