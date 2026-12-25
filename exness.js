// Adapted from the owner's ExnessFlow M5. Independent of browser positions and local storage.
import WebSocket from 'ws'
const VERIFIED_BASE = {
  BTCUSD: {
    binanceSymbol: 'BTCUSDT',
    tickStep: 15,
    contractSize: 1,
    spread: 8,
    whaleThreshold: 0.8,
  },
  XAUUSD: {
    binanceSymbol: 'XAUUSDT',
    tickStep: 0.5,
    contractSize: 100,
    spread: 0.12,
    whaleThreshold: 18,
  },
}
export function scanner(symbol, request = fetch, Socket = WebSocket) {
  const state = {
    symbol,
    timeframe: '5m',
    candles: [],
    quoteAt: 0,
    isLive: false,
    mode: 'auto',
  }
  const owner = true
  const getOffset = () => 0,
    getSpread = () => VERIFIED_BASE[symbol].spread,
    costs = () => ({ commission: 0 })
  let feed
  feed = {
    sym: state.symbol,
    tf: state.timeframe,
    ms: { '1m': 60000, '5m': 300000, '15m': 900000, '1h': 3600000 }[
      state.timeframe
    ],
    code: VERIFIED_BASE[state.symbol].binanceSymbol,
    dom: [],
    seen: new Set(),
    buckets: new Map(),
    minuteBuckets: new Map(),
    tape: [],
    sockets: {},
    retry: {},
    next: 0,
    ticker: 0,
    wsTape: 0,
  }
  const fresh = () =>
    owner &&
    state.mode === 'auto' &&
    state.isLive &&
    feed &&
    feed.sym === state.symbol &&
    Math.abs(Date.now() - state.quoteAt) < 4000
  const recentTape = () =>
    feed?.tape
      .filter((t) => Date.now() - t.t <= 15000 && t.t <= Date.now() + 500)
      .slice(0, 30) || []
  const barsFresh = () =>
    feed?.ready &&
    Date.now() - feed.barsAt < 10000 &&
    state.candles.at(-1)?.t === Math.floor(Date.now() / feed.ms) * feed.ms
  const minuteFresh = () =>
    feed?.minutes?.length &&
    Date.now() - feed.minuteAt < 10000 &&
    feed.minutes.at(-1).t === Math.floor(Date.now() / 60000) * 60000
  function disconnect() {
    const f = feed
    feed = null
    state.isLive = false
    state.quoteAt = 0
    state.lockedSignal = null
    if (f) {
      f.abort?.abort()
      for (const ws of Object.values(f.sockets)) ws.close()
    }
  }
  function connect(f, name, route) {
    if (f !== feed || f.sockets[name] || Date.now() < f.retry[name]) return
    try {
      const ws = new Socket(
        'wss://fstream.binance.com/' +
          route +
          '/ws/' +
          f.code.toLowerCase() +
          '@' +
          name,
      )
      f.sockets[name] = ws
      ws.last = Date.now()
      ws.onmessage = (ev) => {
        if (f !== feed || ws !== f.sockets[name]) return
        try {
          const x = JSON.parse(ev.data)
          if (x.s !== f.code || !(Math.abs(Date.now() - x.T) < 4000)) return
          if (name === 'aggTrade') {
            addTrade(f, x)
            f.wsTape = Date.now()
          } else applyBook(f, x.b, x.a, x.T, true)
          ws.last = Date.now()
        } catch {}
      }
      ws.onclose = () => {
        if (f.sockets[name] === ws) {
          delete f.sockets[name]
          f.retry[name] = Date.now() + 4000
        }
      }
      ws.onerror = () => ws.close()
    } catch {
      f.retry[name] = Date.now() + 15000
    }
  }
  function addTrade(f, x) {
    if (
      !Number.isSafeInteger(x.a) ||
      !(+x.q > 0 && +x.p > 0 && Number.isFinite(x.T)) ||
      f.seen.has(x.a)
    )
      return
    f.seen.add(x.a)
    if (f.seen.size > 12000) f.seen.delete(f.seen.values().next().value)
    const t = {
      id: x.a,
      t: x.T,
      p: +x.p,
      q: +x.q,
      side: x.m ? 'sell' : 'buy',
      whale: +x.q >= VERIFIED_BASE[f.sym].whaleThreshold * 0.3,
    }
    if (f.tape.length < 100 || t.id > f.tape.at(-1).id) {
      f.tape.push(t)
      f.tape.sort((a, b) => b.id - a.id)
      if (f.tape.length > 100) f.tape.pop()
    }
    for (const [ms, store] of [
      [f.ms, f.buckets],
      [60000, f.minuteBuckets],
    ]) {
      const start = Math.floor(t.t / ms) * ms
      let prices = store.get(start)
      if (!prices) {
        prices = new Map()
        store.set(start, prices)
      }
      const step = VERIFIED_BASE[f.sym].tickStep,
        p = Math.floor(t.p / step) * step
      const row = prices.get(p) || { p, bid: 0, ask: 0, total: 0 }
      row[x.m ? 'bid' : 'ask'] += t.q
      row.total += t.q
      prices.set(p, row)
      for (const key of store.keys())
        if (key < start - (ms === 60000 ? 8 : 30) * ms) store.delete(key)
    }
  }
  function applyBook(f, b, a, t, ws) {
    if (
      f !== feed ||
      !(t > state.quoteAt && Math.abs(Date.now() - t) < 4000) ||
      !a?.length ||
      !b?.length
    )
      return
    const parse = (rows) =>
      rows.slice(0, 10).map(([p, q]) => ({ p: +p, q: +q }))
    const bids = parse(b),
      asks = parse(a)
    if (
      !(asks[0].p > bids[0].p) ||
      [...asks, ...bids].some((r) => !(r.p > 0 && r.q >= 0))
    )
      return
    state.bids = bids
    state.asks = asks
    state.rawPrice = (asks[0].p + bids[0].p) / 2
    state.quoteAt = t
    state.isLive = true
    f.bookWS = ws
    // Limit the weight of individual orders relative to the median size.
    const book = bids.concat(asks),
      cap =
        3 *
        book.map((r) => r.q).sort((a, b) => a - b)[Math.floor(book.length / 2)]
    const weight = (list) => list.reduce((s, r) => s + Math.min(cap, r.q), 0)
    const imbalance = (f.imb = weight(bids) / (weight(book) || 1))
    f.dom = f.dom.filter((r) => t - r.t <= 12000)
    if (!f.dom.length || t - f.dom.at(-1).t >= 400) f.dom.push({ t, imbalance })
  }
  async function refresh(f) {
    if (f.busy) return
    f.busy = true
    const ctrl = (f.abort = new AbortController()),
      timer = setTimeout(() => ctrl.abort(), 7500)
    const get = async (path, params = '') => {
      const res = await request(
        'https://fapi.binance.com/fapi/v1/' +
          path +
          '?symbol=' +
          f.code +
          params,
        { signal: ctrl.signal, cache: 'no-store' },
      )
      if (!res.ok) {
        if (res.status === 429 || res.status === 418)
          f.next = Date.now() + 60000
        throw Error(res.status)
      }
      return res.json()
    }
    const jobs = []
    if (!fresh() || !f.bookWS || Date.now() - state.quoteAt > 1500)
      jobs.push(
        get('depth', '&limit=10').then((x) =>
          applyBook(f, x.bids, x.asks, x.T, false),
        ),
      )
    if (!f.tape.length || Date.now() - f.wsTape > 4000)
      jobs.push(
        get('aggTrades', '&limit=500').then((xs) => {
          if (f === feed) for (const x of xs) addTrade(f, x)
        }),
      )
    for (const interval of f.tf === '5m' ? ['5m', '1m'] : [f.tf]) {
      const minute = interval !== f.tf,
        ms = minute ? 60000 : f.ms
      jobs.push(
        get('klines', '&interval=' + interval + '&limit=30').then((xs) => {
          if (
            f !== feed ||
            xs.length !== 30 ||
            xs.at(-1)[0] !== Math.floor(Date.now() / ms) * ms
          )
            return
          const rows = xs.map((k) => ({
            t: k[0],
            o: +k[1],
            h: +k[2],
            l: +k[3],
            c: +k[4],
            vol: +k[5],
            buyVol: +k[9],
            sellVol: k[5] - k[9],
            delta: 2 * k[9] - k[5],
            levels: [],
          }))
          if (
            rows.some(
              (r, i) =>
                !(
                  r.l > 0 &&
                  r.h >= Math.max(r.c, r.o) &&
                  r.l <= Math.min(r.c, r.o) &&
                  r.buyVol >= 0 &&
                  r.sellVol >= 0
                ) ||
                (i && r.t - rows[i - 1].t !== ms),
            )
          )
            return

          if (minute) {
            f.minutes = rows
            f.minuteAt = Date.now()
          } else {
            state.candles = rows
            state.hasRealData = true
            f.ready = true
            f.barsAt = Date.now()
          }
        }),
      )
    }
    const results = await Promise.allSettled(jobs)
    const failed = results.find((x) => x.status === 'rejected')
    f.error = failed
      ? 'Binance ' + (Number(failed.reason?.message) || 'mất kết nối')
      : ''
    clearTimeout(timer)
    f.busy = false
  }

  function tick() {
    if (!feed) return
    const f = feed
    for (const ws of Object.values(f.sockets))
      if (Date.now() - ws.last > 20000) ws.close()
    connect(f, 'aggTrade', 'market')
    connect(f, 'depth10@100ms', 'public')
    if (Date.now() >= f.next && !f.busy) {
      f.next = Date.now() + 3000
      refresh(f)
    }

    computeSignal()
    return state.signal
  }
  function volumeStats() {
    if (!barsFresh()) return null
    const x = state.candles.at(-2)
    return { ratio: x?.vol ? (100 * x.delta) / x.vol : null }
  }
  function setupZone(sym, bars) {
    const x = bars.at(-1),
      p = bars.at(-2),
      prev = bars.slice(-21, -1)
    if (prev.length !== 20 || !x.vol || !p.vol)
      return { why: 'Chưa đủ khối lượng M5' }
    const sum = (a, k) => a.reduce((n, b) => n + b[k], 0)
    const span = prev.reduce((n, b) => n + b.h - b.l, 0) / 20
    const volume = sum(prev, 'vol') / 20
    if (!(span > 0 && volume > 0 && x.vol >= volume * 0.8))
      return { why: 'Vol M5 dưới 80% trung bình hoặc biên độ bằng 0' }
    const cv = sum(bars.slice(-3), 'delta'),
      v3 = sum(bars.slice(-3), 'vol')
    const bullDiv = x.c < bars.at(-4).c && cv > 0,
      bearDiv = x.c > bars.at(-4).c && cv < 0
    const div = bullDiv ? 1 : bearDiv ? -1 : 0
    if (sym === 'BTCUSD') {
      const d = Math.sign(x.delta)
      if (!d || d * x.delta < 0.16 * x.vol || d * cv < 0.1 * v3 || div === -d)
        return { why: 'BTC chờ Delta M5 ≥ 16% và CVD 3 nến thuận hướng', div }
      const anchor = (x.o + x.c) / 2
      return {
        d,
        lo: anchor - 0.25 * span,
        hi: anchor + 0.25 * span,
        span,
        div,
        kind: 'BTC • Hồi theo dòng tiền',
      }
    }
    const low = Math.min(...prev.slice(-6).map((b) => b.l)),
      high = Math.max(...prev.slice(-6).map((b) => b.h))
    for (const d of [1, -1]) {
      const level = d > 0 ? low : high,
        tip = d > 0 ? x.l : x.h
      if (d * (tip - level) >= 0 || d * (x.c - level) < 0.05 * span) continue
      const absorb =
        -d * x.delta >= 0.12 * x.vol && d * (x.c - tip) >= 0.5 * (x.h - x.l)
      if (!absorb && div !== d) continue
      return {
        d,
        lo: level - 0.25 * span,
        hi: level + 0.25 * span,
        span,
        div,
        kind: absorb ? 'XAU • Quét và hấp thụ' : 'XAU • Quét và phân kỳ CVD',
      }
    }
    return {
      why: 'Vàng chờ quét biên 6 nến kèm dấu hiệu hấp thụ hoặc phân kỳ CVD',
      div,
    }
  }
  function confirmMinute(zone, bars, zoneStart) {
    const { lo, hi, d, span } = zone,
      after = bars.filter((b) => b.t >= zoneStart),
      m = after.at(-1)
    if (!m) return 'Chờ nến M1 đầu tiên đóng sau M5'
    const stop = d > 0 ? lo - 0.2 * span : hi + 0.2 * span
    if (after.some((b) => d * ((d > 0 ? b.l : b.h) - stop) <= 0))
      return 'Vùng M5 đã bị phá'
    if (m.h < lo || m.l > hi) return 'Chờ M1 chạm lại vùng M5'
    if (!m.vol || d * m.delta < 0.14 * m.vol || d * (m.c - m.o) <= 0)
      return 'Chờ nến M1 và Delta ≥ 14% cùng chiều'
    return { stop, m }
  }
  function clusterInfo(rows, d, m) {
    const step = VERIFIED_BASE[state.symbol].tickStep
    const coverage = rows.reduce((s, b) => s + b.total, 0) / m.vol
    if (coverage < 0.98 || coverage > 1.02) return null
    let run = 0,
      top = 0,
      prev
    for (const row of [...rows].sort((a, b) => a.p - b.p)) {
      if (prev == null || Math.abs(row.p - prev - step) > 1e-6) run = 0
      const buy = d > 0 ? row.ask : row.bid,
        other = row.total - buy
      run = buy >= 3 * other && row.total >= 0.03 * m.vol ? run + 1 : 0
      top = Math.max(top, run)
      prev = row.p
    }
    return top
  }
  function computeSignal() {
    const now = Date.now(),
      a = state.candles.slice(0, -1),
      x = a.at(-1)
    const z = volumeStats(),
      factors = []
    let zone = null
    function wait(reason) {
      state.signal = {
        action: 'WAIT',
        actionLabel: 'CHỜ',
        lockNote: reason,
        score: z?.ratio ?? null,
        confidence: z?.ratio == null ? null : Math.abs(z.ratio),
        factors,
        zone,
        slDist: 0,
      }
    }
    if (!fresh()) return wait('Chờ giá trực tiếp • Không nhận lệnh khi mất giá')
    if (state.timeframe !== '5m')
      return wait('Chọn 5m để xem vùng và xác nhận M1')
    if (!z || !x) return wait('Đồng bộ lại nến M5')
    const id = state.symbol + '-5m-' + x.t
    const q = setupZone(state.symbol, a)
    factors.push({
      name: 'CVD • 3 nến M5',
      val: a.slice(-3).reduce((n, y) => n + y.delta, 0),
      desc:
        q.div === 1
          ? 'Phân kỳ tăng'
          : q.div === -1
            ? 'Phân kỳ giảm'
            : 'Chưa có phân kỳ',
    })
    if (q.why) return wait(q.why)
    zone = q
    const { d, span, lo, hi } = q
    if (!minuteFresh()) return wait('Chờ đồng bộ nến M1')
    const result = confirmMinute(q, feed.minutes.slice(0, -1), x.t + 300000)
    if (typeof result === 'string') return wait(result)
    const { m, stop } = result
    const age = now - m.t - 60000
    if (age < 0 || age >= 30000)
      return wait('Đã hết 30 giây xác nhận • Chờ M1 mới')
    const clusters = clusterInfo(
      [...(feed.minuteBuckets.get(m.t)?.values() || [])],
      d,
      m,
    )
    factors.push({
      name: 'Delta M1 (%)',
      val: (100 * m.delta) / m.vol,
      desc:
        clusters === null
          ? 'Footprint chưa đủ mẫu'
          : clusters >= 3
            ? 'Mất cân bằng liên tiếp ≥ 3 mức'
            : 'Chưa có cụm 3 mức',
    })
    const tape = recentTape()
    const total = tape.reduce((s, t) => s + t.q, 0),
      net = tape.reduce((s, t) => s + (t.side === 'buy' ? t.q : -t.q), 0)
    factors.push({
      name: 'Tape • ' + tape.length + '/30',
      val: net,
      desc: 'Khớp chủ động trong 15 giây',
    })
    if (tape.length < 8 || now - tape[0].t > 4000)
      return wait('Chờ ít nhất 8 giao dịch mới')
    if (d * net < total * (clusters >= 3 ? 0.06 : 0.12))
      return wait('Tape chưa đủ lực theo M1')
    const dom = feed.dom.filter((y) => now - y.t <= 12000 && now >= y.t - 500)
    const share =
      dom.filter((y) => d * (y.imbalance - 0.5) > 0.035).length /
      (dom.length || 1)
    factors.push({
      name: 'DOM • Tỷ lệ xác nhận (%)',
      val: share * 100,
      desc: 'Áp lực bền trong 12 giây',
    })
    if (
      dom.length < 3 ||
      dom.at(-1).t - dom[0].t < 2000 ||
      share < 0.6 ||
      d * (feed.imb - 0.5) <= 0.035
    )
      return wait('Chờ DOM ổn định cùng chiều')
    const spread = getSpread(),
      off = getOffset(),
      entry = state.rawPrice + off + (d * spread) / 2
    const sl = stop + off - (d * spread) / 2,
      dist = d * (entry - sl)
    const fee = costs().commission / VERIFIED_BASE[state.symbol].contractSize
    if (
      state.rawPrice < lo - 0.12 * span ||
      state.rawPrice > hi + 0.12 * span ||
      Math.abs(state.rawPrice - m.c) > 0.25 * span
    )
      return wait('Giá đã rời vùng • Không đuổi lệnh')
    if (!(dist > 0) || spread + fee > dist * 0.25)
      return wait('Chi phí lớn so với khoảng SL')
    const reward = (dist + fee) * 1.5 + fee
    const action = d > 0 ? 'BUY' : 'SELL'
    state.signal = {
      signalId: id,
      minute: m.t,
      zone,
      offset: off,
      spread,
      action,
      actionLabel: action,
      entry,
      sl,
      slDist: dist,
      tp1: entry + d * reward,
      tp2: entry + d * (2 * (dist + fee) + fee),
      rr: '1:1,5 ròng',
      score: z.ratio,
      lockNote:
        q.kind + ' • M1 còn ' + Math.ceil((30000 - age) / 1000) + ' giây',
      factors,
    }
  }

  return {
    tick,
    disconnect,
    status: () =>
      !feed
        ? 'Đã dừng'
        : fresh() && barsFresh() && minuteFresh()
          ? state.signal?.lockNote || 'Đang quét'
          : feed.error || 'Chờ dữ liệu mới từ Binance',
  }
}
