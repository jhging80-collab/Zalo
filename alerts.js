const url = 'https://terminal.flowdesk-vn-7c42.workers.dev/api/state?before=1'
export function signals(s, now=Date.now()) {
  if (!s.active) return []
  const events=[]
  for (const [label,x,t] of [['Chờ mở nến',s.plan,s.bar],['Mô phỏng',s.trade,s.trade?.t],['Demo',s.demo?.trade,s.demo?.trade?.t]]) {
    if (!x || x.replay || !Number.isFinite(t) || now-t>180000 || t>now+60000) continue
    const price=n=>(n+(s.offset||0)).toFixed(2)
    if (![x.e??x.ref,x.sl].every(Number.isFinite) || ![1,-1].includes(x.d)) continue
    const id=[s.symbol,label,t,x.d].join(':')
    const time=new Date(t).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})
    events.push({id,text:'🤖 📊 FlowDesk M1 • '+label+' • '+s.symbol+'/USD '+(x.d>0?'BUY':'SELL')+
      '\n'+x.kind+' • '+time+' VN\n'+(x.e==null?'Tham chiếu '+price(x.ref):'Entry '+price(x.e))+
      ' • SL '+price(x.sl)+(Number.isFinite(x.tp)?' • TP '+price(x.tp):'')+'\nGiao dịch mô phỏng.'})
  }
  return events
}

export function alerts(api, cfg, save, request=fetch, key=()=>process.env.FLOWDESK_KEY?.trim()) {
  const rooms=cfg.alerts??={}
  let running=false
  async function state(){
    if (!/^[a-f0-9]{64}$/.test(key()||'')) throw Error()
    const res=await request(url,{headers:{Authorization:'Bearer '+key()},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)})
    if(!res.ok) throw Error()
    const s=await res.json()
    if(!s.exists) throw Error()
    return s
  }
  async function toggle(on,threadId,type){
    const room=type+':'+threadId
    if(!on){
      delete rooms[room]
      save(cfg)
      return 'Đã tắt báo setup ở đây.'
    }
    if(rooms[room]) return 'Đã bật báo setup ở đây. Gõ !off để tắt.'
    const sub={threadId,type,seen:[],pending:true}
    rooms[room]=sub
    try{
      const s=await state()
      if(rooms[room]!==sub) return 'Đã hủy bật thông báo.'
      sub.seen=signals(s).map(x=>x.id)
      delete sub.pending
      save(cfg)
      return 'Đã bật báo setup mới của FlowDesk M1 cho chat này. '+(s.active?'Đang theo dõi '+s.symbol+'.':'Hãy bật Auto Paper Trade trên FlowDesk.')+' Gõ !off để tắt.'
    }catch{
      if(rooms[room]===sub) delete rooms[room]
      return 'Chưa bật được. Kiểm tra FLOWDESK_KEY trong BotKeep Secrets, khởi động lại và thử !on.'
    }
  }
  async function poll(){
    const targets=Object.entries(rooms).filter(([,s])=>!s.pending)
    if(running || !targets.length)return
    running=true
    try{
      const events=signals(await state())
      for(const [room,sub] of targets) for(const event of events){
        if(rooms[room]!==sub || sub.seen.includes(event.id))continue
        try{
          await api.sendMessage(event.text,sub.threadId,sub.type)
          sub.seen=[...sub.seen,event.id].slice(-40)
          save(cfg)
        }catch{console.error('Lỗi gửi hoặc lưu thông báo FlowDesk.')}
      }
    }catch{console.error('Không đọc được FlowDesk. Kiểm tra kết nối và FLOWDESK_KEY.')}
    finally{running=false}
  }
  return {toggle,poll}
}
