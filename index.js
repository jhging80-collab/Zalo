import { Zalo } from 'zca-js'
import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { handler } from './commands.js'

process.umask(0o077)
const dir = fileURLToPath(new URL('./data/', import.meta.url))
const config = join(dir,'setup.json'), session = join(dir,'session.json'), qr = join(dir,'qr.png')
const read = path => existsSync(path) && JSON.parse(readFileSync(path,'utf8'))
function save(path, value) {
  writeFileSync(path+'.tmp',JSON.stringify(value),{mode:0o600})
  renameSync(path+'.tmp',path)
}
async function main() {
  mkdirSync(dir,{recursive:true,mode:0o700})
  const cfg = read(config) || {model:'',rooms:[]}
  let auth = read(session)
  rmSync(qr,{force:true})
  if (!process.env.GEMINI_API_KEY?.trim()) console.log('Có thể dùng /api trong Cloud của tôi. Nhạc và tài xỉu vẫn hoạt động.')
  const zalo = new Zalo({selfListen:true,logging:false})
  let api
  if (auth) {
    try { api = await zalo.login(auth) }
    catch { console.log('Không dùng được phiên cũ. Kiểm tra mạng hoặc dừng bot và xóa data/session.json rồi khởi động lại để quét lại.'); process.exit(1) }
  } else {
    cfg.rooms = []
    cfg.alerts = {}
    save(config,cfg)
    try {
      api = await zalo.loginQR({}, e=>{
        if (e.type===0) {
          writeFileSync(qr,Buffer.from(e.data.image.split(',').pop(),'base64'))
          console.log('Mở ảnh sau và dùng Zalo quét, rồi xác nhận trên điện thoại:',qr)
        }
        if (e.type===1) e.actions.retry()
        if (e.type===3) e.actions.abort()
        if (e.type===4) auth = e.data
      })
    } finally { rmSync(qr,{force:true}) }
  }
  save(session,{...auth,cookie:api.getCookie().toJSON().cookies})
  const handle = handler(api,cfg,({model,rooms,alerts={}})=>save(config,{model,rooms,
    alerts:Object.fromEntries(Object.entries(alerts).filter(([,v])=>!v.pending))}))
  let timer
  api.listener.on('connected',()=>{
    clearInterval(timer)
    handle.poll()
    timer=setInterval(handle.poll,20000)
  })
  api.listener.on('disconnected',()=>clearInterval(timer))
  process.once('SIGTERM',()=>process.exit(0))
  process.once('SIGINT',()=>process.exit(0))
  api.listener.on('message',m=>handle(m).catch(()=>console.error('Không xử lý được tin nhắn.')))
  api.listener.on('connected',()=>console.log('Bot đã kết nối. Gửi /menu từ tài khoản của bạn.'))
  api.listener.on('error',()=>console.error('Lỗi kết nối Zalo.'))
  api.listener.on('closed',code=>{console.error('Phiên Zalo đã đóng, mã',code); process.exit(1)})
  api.listener.start({retryOnClose:true})
}
process.on('exit',()=>rmSync(qr,{force:true}))
main().catch(()=>{console.error('Setup hoặc đăng nhập chưa hoàn tất. Kiểm tra mạng và quyền ghi tại',dir);process.exit(1)})
