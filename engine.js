// Výpočet cyklu. Čisté funkce bez vzhledu a bez ukládání, použitelné i jinde.
{
const DAY = 864e5
const num = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY }
const iso = n => new Date(n * DAY).toISOString().slice(0, 10)
const today = () => { const d = new Date(); return iso(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY) }
const valid = s => /^\d{4}-\d\d-\d\d$/.test(s) && iso(num(s)) === s

const CFG = {
  cycle: 29, period: 5, luteal: 13, // výchozí hodnoty, dokud nejsou vlastní data
  sd: 2.5,        // výchozí kolísání délky cyklu ve dnech
  history: 6,     // kolik posledních cyklů se počítá
  decay: 0.85,    // každý starší cyklus má o 15 % menší váhu
  min: 15, max: 90, // mimo tento rozsah to není jeden cyklus
  gap: 1.75,      // delší než 1,75násobek mediánu = nejspíš chybí zápis
}

const avg = a => a.reduce((s, x) => s + x, 0) / a.length
const median = a => { const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2 }
const isBleed = d => !!(d && d.flow && d.flow !== 's') // špinění periodu nezačíná

// Dny krvácení -> periody. Výpadek do dvou dnů periodu nerozdělí.
function periods(days) {
  const out = []
  for (const k of Object.keys(days).filter(k => isBleed(days[k])).sort()) {
    const n = num(k), p = out[out.length - 1]
    if (p && n - p.end <= 3) p.end = n
    else out.push({ start: n, end: n })
  }
  return out.map(p => ({ ...p, len: p.end - p.start + 1 }))
}

// Dokončené cykly; skip = proč se cyklus nepočítá do průměru.
function cycles(ps, pregnant = []) {
  const cs = ps.slice(0, -1).map((p, i) => ({ start: p.start, len: ps[i + 1].start - p.start, period: p.len, skip: null }))
  for (const c of cs) {
    if (pregnant.includes(iso(c.start))) c.skip = 'pregnant'
    else if (c.len < CFG.min) c.skip = 'short'
    else if (c.len > CFG.max) c.skip = 'gap'
  }
  const ok = cs.filter(c => !c.skip)
  if (ok.length >= 3) {
    const m = median(ok.map(c => c.len))
    for (const c of ok) if (c.len > m * CFG.gap) c.skip = 'gap'
  }
  return cs
}

// Vážený průměr posledních cyklů. Do tří cyklů se míchá s výchozí hodnotou.
function estimate(lens, typical = CFG.cycle) {
  const xs = lens.slice(-CFG.history).reverse()
  const w = xs.map((_, i) => CFG.decay ** i)
  const w0 = Math.max(0, 3 - xs.length)
  const W = w0 + w.reduce((s, x) => s + x, 0)
  const mean = (w0 * typical + xs.reduce((s, x, i) => s + x * w[i], 0)) / W
  const sd = Math.sqrt((3 * CFG.sd ** 2 + xs.reduce((s, x) => s + (x - mean) ** 2, 0)) / (3 + Math.max(0, xs.length - 1)))
  return { mean, sd }
}

// Zapsaná ovulace mezi dvěma dny: ruční záznam, jinak den po prvním pozitivním testu.
function ovulationIn(days, from, to) {
  let test = null
  for (let n = to; n >= from; n--) {
    const t = days[iso(n)]?.tags || []
    if (t.includes('Ovulation:OtherMethods')) return n
    if (t.includes('OvulationTest:Positive')) test = n + 1
  }
  return test
}

function analyse(state, now = today()) {
  const { days, settings = {}, pregnant = [] } = state
  const t = num(now)
  const known = Object.fromEntries(Object.entries(days).filter(([k]) => k <= now))
  const ps = periods(known), cs = cycles(ps, pregnant)
  const used = cs.filter(c => !c.skip), lens = used.map(c => c.len)
  const est = estimate(lens, settings.cycle || CFG.cycle)

  const pl = ps.filter(p => p.len > 1 && p.len <= 14 && p.end < t - 2).slice(-CFG.history).map(p => p.len)
  const periodLen = Math.round(pl.length ? avg(pl) : settings.period || CFG.period)

  const lut = used.map(c => { const o = ovulationIn(known, c.start + 5, c.start + c.len - 1); return o === null ? null : c.start + c.len - o })
    .filter(x => x >= 8 && x <= 18).slice(-CFG.history)
  const luteal = lut.length >= 2 ? Math.round(avg(lut)) : CFG.luteal

  // Zpětná zkouška: co by aplikace předpověděla tehdy a co se stalo.
  const errs = lens.map((x, i) => i < 3 ? null : Math.abs(Math.round(estimate(lens.slice(0, i)).mean) - x)).filter(x => x !== null)

  const r = { today: t, periods: ps, cycles: cs, used, mean: est.mean, sd: est.sd, periodLen, luteal, lutealOwn: lut.length >= 2,
    error: errs.length ? avg(errs) : null, errorN: errs.length, last: ps[ps.length - 1] || null, next: [], late: 0, stale: false, day: null, phase: 'none' }
  if (!r.last) return r

  r.day = t - r.last.start + 1
  const len = Math.round(est.mean)
  const ovu = ovulationIn(known, r.last.start + 5, t)
  let first = r.last.start + len, sd = est.sd
  if (ovu !== null) { first = ovu + luteal; sd = Math.min(sd, 2) }
  r.confirmed = ovu
  r.stale = r.day > Math.max(len * CFG.gap, len + 14)
  r.late = Math.max(0, t - first)
  const shift = r.late // opožděná perioda se čeká dnes nebo později
  if (!r.stale && !settings.paused) for (let k = 0; k < 4; k++) {
    const start = first + shift + k * len
    const half = Math.min(7, Math.max(1, Math.round(sd * Math.sqrt(k + 1))))
    const o = k === 0 ? (ovu ?? first - luteal) : start - luteal
    const ext = k === 0 && ovu !== null ? 0 : Math.min(4, Math.max(0, Math.round(sd) - 2))
    r.next.push({ start, end: start + periodLen - 1, from: k === 0 && r.late ? t : Math.max(start - half, k === 0 ? t : 0), to: start + half,
      ovulation: o, fertileFrom: o - 5 - ext, fertileTo: o + 1 + ext })
  }
  const ongoing = t <= r.last.end || (t - r.last.end <= 2 && r.day <= periodLen && !settings.ended?.includes(iso(r.last.start)))
  const n = r.next[0]
  r.ongoing = ongoing
  r.phase = ongoing ? 'period' : !n ? 'none' : r.late ? 'late' : t >= n.fertileFrom && t <= n.fertileTo ? 'fertile' : t < n.fertileFrom ? 'follicular' : 'luteal'
  return r
}

globalThis.Cycle = { num, iso, today, valid, periods, cycles, estimate, analyse, isBleed, CFG }
}
