import { randomInt } from 'node:crypto'

export function game(delay = 30000, die = () => randomInt(1,7)) {
  const rounds = new Map()
  return async (room, data, arg, send) => {
    const side = arg.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
    let round = rounds.get(room)
    if (!['tai','xiu',''].includes(side)) return send('Gõ /tx tai hoặc /tx xiu.')
    if (round && !side) return send('Còn ' + Math.max(0,Math.ceil((round.end-Date.now())/1000)) + ' giây · ' + round.players.size + ' người đã chọn.')
    const fresh = !round
    if (fresh) {
      round = {players:new Map(),end:Date.now()+delay}
      rounds.set(room,round)
      setTimeout(async ()=>{
        rounds.delete(room)
        const dice = [die(),die(),die()]
        const total = dice.reduce((a,b)=>a+b)
        const result = new Set(dice).size === 1 ? 'Bộ ba' : total >= 11 ? 'Tài' : 'Xỉu'
        const winners = [...round.players.values()].filter(p=>p.choice===result).map(p=>p.name)
        const summary = '🎲 ' + dice.join(' + ') + ' = ' + total + ' · ' + result
        try { await send(summary + '\n' + (winners.length ? '🏆 ' + winners.join(', ').slice(0,2500) : 'Không ai đoán trúng.')) }
        catch { console.error('Không gửi được kết quả tài xỉu.') }
      },delay)
    }
    let reply = fresh ? '🎲 Mở ván 30 giây! /tx tai (11–17) hoặc /tx xiu (4–10). Bộ ba không bên nào thắng.\n' : ''
    if (side) {
      if (Date.now() >= round.end) return send('Đã hết giờ.')
      const choice = side==='tai' ? 'Tài' : 'Xỉu'
      const name = String(data.dName || 'Người chơi').replace(/[\r\n]/g,' ').slice(0,40)
      round.players.set(String(data.uidFrom),{name,choice})
      reply += '✅ ' + name + ' chọn ' + choice
    }
    return send(reply)
  }
}
