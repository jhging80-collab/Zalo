import http from 'node:http'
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
let stage='khởi động'
function report(error) {
  const cause=error?.cause || error
  const code=String(cause?.code || error?.name || '')
  const reason=/^[A-Z_0-9]{2,40}$/.test(code) ? code : error instanceof SyntaxError ? 'JSON không hợp lệ' : 'Zalo chưa xác nhận'
  console.error('Lỗi khi '+stage+' ['+reason+']')
  if(/^(EAI_|ENOTFOUND|ECONN|ETIMEDOUT|UND_ERR_|ERR_TLS)/.test(reason))
    console.error('Kiểm tra kết nối HTTPS từ máy chủ đến Zalo. Giữ nguyên phiên đã lưu.')
  if(['EACCES','EROFS','ENOSPC'].includes(reason)) console.error('Kiểm tra quyền ghi và dung lượng thư mục data.')
}
async function main() {
  console.log('Zalo BotKeep 6.0.0 • Node',process.version)
  if (process.env.HTTPS_PROXY || process.env.https_proxy) {
    if (http.setGlobalProxyFromEnv) http.setGlobalProxyFromEnv()
    else console.warn('Máy chủ có proxy. Hãy chọn Node.js 24 bản mới nhất nếu lỗi mạng.')
  }
  stage='đọc thư mục data'
  mkdirSync(dir,{recursive:true,mode:0o700})
  const cfg = read(config) || {model:'',rooms:[]}
  stage='đọc data/session.json'
  let auth = read(session)
  rmSync(qr,{force:true})
  if (!process.env.GEMINI_API_KEY?.trim()) console.log('Có thể dùng /api trong Cloud của tôi. Nhạc và tài xỉu vẫn hoạt động.')
  const zalo = new Zalo({selfListen:true,logging:false,checkUpdate:false})
  let api
  if (auth) {
    stage='đăng nhập bằng phiên đã lưu'
    console.log('Đang dùng data/session.json. Nếu phiên hết hạn, dừng bot và đổi tên session.json để quét lại.')
    api = await zalo.login(auth)
  } else {
    stage='ghi data/setup.json'
    cfg.rooms = []
    cfg.exness = {}
    cfg.managers = {}
    delete cfg.alerts
    save(config,cfg)
    try {
      stage='tạo QR từ Zalo'
      console.log('Đang kết nối Zalo để lấy QR…')
      api = await zalo.loginQR({}, e=>{
        if (e.type===0) {
          stage='ghi data/qr.png'
          writeFileSync(qr,Buffer.from(e.data.image.split(',').pop(),'base64'))
          console.log('Mở ảnh sau và dùng Zalo quét, rồi xác nhận trên điện thoại:',qr)
        }
        if (e.type===2) {stage='xác nhận đăng nhập';console.log('Đã quét QR. Xác nhận trên điện thoại.')}
        if (e.type===1) e.actions.retry()
        if (e.type===3) e.actions.abort()
        if (e.type===4) auth = e.data
      })
    } finally { rmSync(qr,{force:true}) }
  }
  stage="lưu data/session.json"
  save(session,{...auth,cookie:api.getCookie().toJSON().cookies})
  stage="kết nối nhận tin Zalo"
  const handle = handler(api,cfg,({model,rooms,exness={},managers={}})=>save(config,{model,rooms,exness,managers}))
  let timer
  api.listener.on('connected',()=>{
    clearInterval(timer)
    handle.poll()
    timer=setInterval(handle.poll,1000)
  })
  api.listener.on('disconnected',()=>{clearInterval(timer);handle.stop()})
  api.listener.on('message',m=>handle(m).catch(()=>console.error('Không xử lý được tin nhắn.')))
  api.listener.on('connected',()=>console.log('Bot đã kết nối. Gửi /menu từ tài khoản của bạn.'))
  api.listener.on('error',()=>console.error('Lỗi kết nối Zalo.'))
  api.listener.on('closed',code=>{console.error('Phiên Zalo đã đóng, mã',code); process.exit(1)})
  api.listener.start({retryOnClose:true})
}
process.on('exit',()=>{try {rmSync(qr,{force:true})}catch{}})
process.once('SIGTERM',()=>process.exit(0))
process.once('SIGINT',()=>process.exit(0))
main().catch(error=>{report(error);process.exit(1)})
