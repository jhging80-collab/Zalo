import { scanner } from './exness.js'

export function alerts(api, cfg, save, request = fetch, create = scanner) {
  // Old subscriptions were for another data source. Require opt-in again.
  const rooms = (cfg.exness ??= {})
  const running = new Map(),
    sending = new Set()
  function stop() {
    for (const scan of running.values()) scan.disconnect()
    running.clear()
  }
  function toggle(on, threadId, type) {
    const room = type + ':' + threadId
    if (on) rooms[room] ??= { threadId, type, seen: [] }
    else delete rooms[room]
    save(cfg)
    if (!Object.keys(rooms).length) stop()
    return on
      ? 'Đã bật ExnessFlow M5 • XAU/USD và BTC/USD • Pro. !status xem kết nối, !off để tắt.'
      : 'Đã tắt báo setup ở đây.'
  }
  function status(threadId, type) {
    if (!rooms[type + ':' + threadId]) return 'Đang tắt. Gõ !on để theo dõi.'
    return (
      [...running]
        .map(([symbol, scan]) => symbol + ' • ' + scan.status())
        .join('\n') || 'Đang kết nối Binance…'
    )
  }
  async function deliver(room, sub, symbol, sig) {
    const key = room + ':' + sig.signalId
    if (sending.has(key) || sub.seen.includes(sig.signalId)) return
    sending.add(key)
    try {
      const time = new Date(sig.minute + 60000).toLocaleTimeString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
      })
      await api.sendMessage(
        '🤖 ExnessFlow M5 • ' +
          symbol +
          ' ' +
          sig.action +
          '\n' +
          sig.zone.kind +
          '\nM1 xác nhận ' +
          time +
          ' VN • Pro\nEntry ' +
          sig.entry.toFixed(2) +
          ' • SL ' +
          sig.sl.toFixed(2) +
          '\nTP1 ' +
          sig.tp1.toFixed(2) +
          ' • TP2 ' +
          sig.tp2.toFixed(2) +
          '\nGiá tham chiếu Binance Futures.',
        sub.threadId,
        sub.type,
      )
      sub.seen = [...sub.seen, sig.signalId].slice(-30)
      save(cfg)
    } catch {
      console.error('Không gửi hoặc lưu được báo ExnessFlow.')
    } finally {
      sending.delete(key)
    }
  }
  async function poll() {
    if (!Object.keys(rooms).length) return
    const jobs = []
    for (const symbol of ['XAUUSD', 'BTCUSD']) {
      try {
        if (!running.has(symbol)) running.set(symbol, create(symbol, request))
        const sig = running.get(symbol).tick()
        if (sig?.signalId)
          for (const [room, sub] of Object.entries(rooms))
            jobs.push(deliver(room, sub, symbol, sig))
      } catch {
        console.error('Không quét được ExnessFlow', symbol)
      }
    }
    await Promise.all(jobs)
  }
  return { toggle, poll, status, stop }
}
