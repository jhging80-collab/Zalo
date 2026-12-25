import { alerts } from './alerts.js'
import { game } from './game.js'
const menu = `🎧 /nhac tên bài hoặc ca sĩ
💬 /chat on bật chat liên tục · /chat off dừng
/ai câu hỏi · /quen xóa ngữ cảnh
🎲 /tx tai hoặc /tx xiu trong nhóm
📊 !on / !off báo ExnessFlow M5 · !status xem kết nối
/admin @tên cấp quyền mở, đóng nhóm · /unadmin @tên thu hồi
🔐 Chủ bot dùng /api trong Cloud của tôi để nhập khóa Gemini, /model để chọn model, /bat và /tat để mở hoặc đóng quyền chat này.
Tin nhắn khi bật chat, nội dung /ai và ngữ cảnh gần đây được gửi tới Google Gemini.`

// Only return fixed messages. Provider errors can contain keys, IPs or project IDs.
export async function geminiError(res) {
  const prefix='Gemini HTTP '+res.status+' · '
  let error
  try { error=(await res.json())?.error } catch {}
  const reason=Array.isArray(error?.details) ? error.details.map(x=>x?.reason).join(' ') : ''
  const info=reason+' '+String(error?.message || '')
  if (/leaked|compromised/i.test(info)) return prefix+'Google báo khóa bị lộ. Thu hồi và tạo khóa mới trong AI Studio.'
  if (/unrestricted/i.test(info)) return prefix+'Giới hạn khóa cho Gemini API trong AI Studio hoặc tạo khóa mới.'
  if (/API_KEY_IP_ADDRESS_BLOCKED|ip address.*blocked/i.test(info)) return prefix+'IP máy chủ bị hạn chế. Kiểm tra IP đi ra của BotKeep trong cấu hình khóa.'
  if (/API_KEY_(HTTP_REFERRER|ANDROID_APP|IOS_APP)_BLOCKED|refer(r)?er.*blocked/i.test(info)) return prefix+'Khóa giới hạn cho web hoặc ứng dụng. Dùng khóa dành cho máy chủ từ AI Studio.'
  if (/SERVICE_DISABLED|has not been used in project/i.test(info)) return prefix+'Dự án chưa bật Generative Language API. Kiểm tra Google Cloud Console.'
  if (/API_KEY_SERVICE_BLOCKED|API_KEY_API_TARGET_BLOCKED/i.test(info)) return prefix+'Khóa chưa được phép gọi API này. Kiểm tra quyền Generative Language API.'
  if (/API_KEY_(INVALID|EXPIRED|NOT_FOUND)|api key not valid/i.test(info)) return prefix+'Khóa không hợp lệ hoặc hết hạn. Kiểm tra khóa trong AI Studio.'
  if (/BILLING_DISABLED/i.test(info)) return prefix+'Google báo dự án chưa bật thanh toán. Kiểm tra gói API.'
  if (res.status===429) return prefix+'Kiểm tra hạn mức Gemini.'
  if (res.status===403 && !error) return prefix+'Không nhận được phản hồi JSON của Google. Kiểm tra kết nối BotKeep tới Google.'
  if (res.status===403) return prefix+'Google từ chối quyền truy cập. Kiểm tra trạng thái khóa, quyền dự án và giới hạn API trong AI Studio.'
  return prefix+'Kiểm tra khóa và model bằng /api và /model.'
}

export function handler(api, cfg, save, request = fetch, getKey = () => process.env.GEMINI_API_KEY || '') {
  let configuring = false, choices = []
  const play = game()
  const sessions = new Map()
  const memory = new Map(), busy = new Set(), cooldown = new Map()
  const feed=alerts(api,cfg,save,request)
  let pendingUntil=0, runtimeKey=''
  const currentKey=()=>runtimeKey || getKey().trim()
  const handle=async ({data, threadId, type, isSelf}) => {
    if (typeof data.content !== 'string') return
    const text = data.content.trim()
    if (!text || (isSelf && text.startsWith('🤖'))) return
    const room = type + ':' + threadId, id = room + ':' + data.uidFrom
    const ownCloud=isSelf && type===0 && String(api.getContext?.().loginInfo?.send2me_id || '')===String(threadId) && !!threadId
    const reply=msg=>api.sendMessage('🤖 '+msg,threadId,type)
    const managers=cfg.managers??={}
    const admin=type===1 && managers[room]?.includes(String(data.uidFrom))
    if(/^\/(un)?admin(?:\s|$)/i.test(text)){
      if(!isSelf||type!==1)return
      const who=String(data.mentions?.[0]?.uid||'')
      if(data.mentions?.length!==1 || !/^[1-9]\d*$/.test(who))return reply('Hãy chọn một người bằng thẻ @ trong nhóm.')
      const add=/^\/admin/i.test(text)
      const ids=new Set(managers[room]||[])
      if(add)ids.add(who)
      else ids.delete(who)
      managers[room]=[...ids]
      save(cfg)
      return reply(add?'Đã cấp quyền /bat và /tat cho người được nhắc trong nhóm này.':'Đã thu quyền quản trị bot trong nhóm này.')
    }
    if (/^!(on|off|status)$/i.test(text)) {
      if(!isSelf && !admin && !cfg.rooms.includes(room))return
      if(text.toLowerCase()==='!status')return reply(feed.status(threadId,type))
      return reply(feed.toggle(text.toLowerCase()==='!on',threadId,type))
    }
    if(ownCloud && /^\/api$/i.test(text)){
      pendingUntil=Date.now()+120000
      sessions.get(id)?.abort()
      sessions.delete(id)
      return reply('Nhập API key Gemini trong 2 phút, hoặc /huy. Khóa chỉ giữ trong RAM. Bot sẽ thử thu hồi tin nhưng khóa có thể còn trên thiết bị đã đồng bộ. Dùng /model nếu đã đặt Secret.')
    }
    let entered=''
    if(ownCloud && pendingUntil>Date.now()){
      pendingUntil=0
      if(text.startsWith('/'))return reply('Đã hủy nhập khóa.')
      let removed=false
      try{await api.undo({msgId:data.msgId,cliMsgId:data.cliMsgId},threadId,type);removed=true}catch{}
      if(!removed)await reply('Không thu hồi được tin. Hãy tự thu hồi tin chứa khóa.')
      if(!/^[A-Za-z0-9._-]{25,250}$/.test(text))return reply('Định dạng khóa không hợp lệ. Gõ /api để nhập lại.')
      entered=text
    }
    if(!entered && /AIza[\w-]{30,}|^AQ\.[\w.-]{20,}|^[a-f0-9]{64}$/i.test(text))return
    const match = entered ? [null,"api"] : text.match(/^\/(\S+)(?:\s+([\s\S]+))?$/)
    const session = sessions.get(id)
    if (!match && (!session || text.startsWith('/'))) return
    const cmd = match ? match[1].toLowerCase() : 'ai'
    const arg = match ? match[2] || '' : text
    const inactive = () => !match && session.signal.aborted
    const send = msg => inactive() ? undefined : api.sendMessage('🤖 ' + msg, threadId, type)
    if (['api','model','modal'].includes(cmd)) {
      if (!isSelf) return
      if (configuring) return send('Đang cấu hình Gemini, vui lòng chờ.')
      configuring = true
      try {
        if (cmd==='api' && arg) return send('Đừng gửi khóa qua chat. Nếu đã gửi, hãy thu hồi khóa đó rồi gõ /api riêng.')
        const key = entered || currentKey()
        if(cmd==='api' && !key)return send('Gõ /api trong Cloud của tôi để nhập khóa hoặc đặt GEMINI_API_KEY trong BotKeep Secrets.')
        if (!key) return send('Thêm GEMINI_API_KEY vào Secrets của BotKeep, khởi động lại rồi gõ /api.')
        if (!choices.length || cmd==='api' || !arg) {
          const res = await request('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',{
            headers:{'x-goog-api-key':key},signal:AbortSignal.timeout(15000)})
          if (!res.ok) return send('Không đọc được model. ' + await geminiError(res) + ' Cấu hình cũ được giữ nguyên.')
          const models = (await res.json()).models.map(m=>m.supportedGenerationMethods?.includes('generateContent') ? m.name.split('/').pop() : '')
            .filter(n=>/^gemini-[\w.-]+$/.test(n) && !/image|tts|audio|robotics|computer-use|embedding|live|video/.test(n))
          if (!models.length) return send('Không tìm thấy model chat.')
          choices = models
        }
        if (cmd==='api' || !arg) {
          if (cmd==='api' || !choices.includes(cfg.model)) {
            const model = choices.includes(cfg.model) ? cfg.model : choices.find(n=>n.endsWith('-flash')) || choices[0]
            save({...cfg,model})
            if(entered) runtimeKey=entered
            cfg.model = model
            memory.clear()
          }
          return send((cmd==='api'?'✅ Đã kiểm tra khóa. ':'') + 'Đang dùng ' + cfg.model + '\nChọn bằng /model 1 hoặc /model tên-model\n' + choices.map((n,i)=>(i+1)+'. '+n).join('\n').slice(0,3200))
        }
        const model = choices.includes(arg) ? arg : /^\d+$/.test(arg) ? choices[Number(arg)-1] : null
        if (!model) return send('Gõ /model để xem danh sách.')
        save({...cfg,model})
        cfg.model = model
        memory.clear()
        return send('✅ Model chung của bot · ' + model)
      } catch { return send('Chưa cập nhật Gemini. Kiểm tra Secrets và kết nối mạng.') }
      finally { configuring = false }
    }
    if ((isSelf || admin) && ['bat','tat'].includes(cmd)) {
      cfg.rooms = cfg.rooms.filter(x => x !== room)
      if (cmd === 'bat') cfg.rooms.push(room)
      else {
        for (const key of memory.keys()) if (key.startsWith(room + ':')) memory.delete(key)
        for (const [key,controller] of sessions) if (key.startsWith(room + ':')) {
          controller.abort()
          sessions.delete(key)
        }
      }
      save(cfg)
      return send(cmd === 'bat' ? 'Đã mở bot cho chat này. Gõ /menu. Tin nhắn khi bật chat, nội dung /ai sẽ gửi tới Google.' : 'Đã đóng quyền thành viên. Dùng !off riêng để ngừng thông báo.')
    }
    if (!isSelf && !cfg.rooms.includes(room)) return
    if (cmd === 'chat') {
      if (arg.toLowerCase() === 'off') {
        session?.abort()
        sessions.delete(id)
        return send('Đã tắt chat liên tục cho bạn ở đây. Gõ /quen nếu muốn xóa ngữ cảnh.')
      }
      if (arg.toLowerCase() === 'on') {
        if (!currentKey() || !cfg.model) return send('Chủ bot cần gõ /api trước.')
        if (!session) sessions.set(id,new AbortController())
        return send('Đã bật. Tin nhắn văn bản thông thường của bạn ở đây sẽ gửi tới Gemini. Gõ /chat off để dừng.')
      }
      return send((session ? 'Đang bật.' : 'Đang tắt.') + ' Dùng /chat on hoặc /chat off.')
    }
    if (!['menu','help','quen','tx','taixiu','ai','nhac'].includes(cmd)) return
    const now = Date.now()
    if (!isSelf && now < cooldown.get(id) && cmd !== 'quen') return
    if (cooldown.size > 2000) cooldown.clear()
    cooldown.set(id, now + 3000)
    if (cmd === 'menu' || cmd === 'help') return send(menu)
    if (cmd === 'tx' || cmd === 'taixiu') return type===1 ? play(room,data,arg,send) : send('Hãy chơi trong nhóm nhé.')
    if (cmd === 'ai' && (!currentKey() || !cfg.model)) return send('Chủ bot cần gõ /api trước.')
    if (busy.has(id)) return send('Chờ lệnh trước hoàn tất nhé.')
    if (cmd === 'quen') {
      memory.delete(id)
      return send('Đã xóa ngữ cảnh của bạn trong chat này.')
    }
    if (!arg || arg.length > (cmd === 'ai' ? 3000 : 150)) return send(menu)
    if (busy.size >= 4) return send('Bot đang bận, thử lại sau nhé.')
    busy.add(id)
    try {
      if (cmd === 'nhac') {
        const qs = new URLSearchParams({term:arg, country:'VN', entity:'song', limit:5})
        const res = await request('https://itunes.apple.com/search?' + qs,{signal:AbortSignal.timeout(12000)})
        if (!res.ok) throw Error()
        const songs = (await res.json()).results
        const song = songs.find(s=>s.previewUrl) || songs[0]
        if (!song) return send('Không tìm thấy bài. Thử thêm tên ca sĩ nhé.')
        await send('🎧 ' + song.trackName + ' — ' + song.artistName + '\n' + (song.trackViewUrl || ''))
        if (!song.previewUrl) return
        const url = new URL(song.previewUrl)
        if (url.protocol !== 'https:' || !url.hostname.endsWith('.mzstatic.com')) return
        try { await api.sendVoice({voiceUrl:url.href},threadId,type) }
        catch { return send('Nghe thử tại ' + url.href) }
        return
      }
      const history = memory.get(id) || []
      const contents = [...history,{role:'user',parts:[{text:arg}]}]
      const res = await request('https://generativelanguage.googleapis.com/v1beta/models/' + cfg.model + ':generateContent',{
        method:'POST',signal:AbortSignal.any([AbortSignal.timeout(60000), ...(!match ? [session.signal] : [])]),
        headers:{'Content-Type':'application/json','x-goog-api-key':currentKey()},
        body:JSON.stringify({contents,systemInstruction:{parts:[{text:'Trả lời ngắn gọn, mặc định bằng tiếng Việt.'}]},generationConfig:{maxOutputTokens:4096}})
      })
      if (!res.ok) return send(await geminiError(res))
      const parts = (await res.json()).candidates?.[0]?.content?.parts
      const answer = parts?.filter(p=>!p.thought).map(p=>p.text).join('').trim()
      if (!answer) return send('Gemini chưa trả lời được. Thử diễn đạt khác nhé.')
      const short = answer.length > 3500 ? answer.slice(0,3499)+'…' : answer
      // Prefix prevents generated commands from triggering selfListen.
      if (inactive()) return
      await send(short)
      if (inactive()) return
      if (!isSelf && !cfg.rooms.includes(room)) return
      if (memory.size >= 200) memory.delete(memory.keys().next().value)
      memory.set(id,[...contents,{role:'model',parts:[{text:short}]}].slice(-8))
    } catch {
      return send(cmd==='ai' ? 'Lỗi kết nối Gemini.' : 'Chưa lấy được nhạc từ iTunes.')
    } finally { busy.delete(id) }
  }
  handle.poll=feed.poll
  handle.stop=feed.stop
  return handle
}
