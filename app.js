{
const { num, iso, today, valid, analyse } = Cycle
const KEY = 'cyklus.v1', DEMO = !!document.querySelector('meta[name=demo]')
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`)
const view = $('#view'), sheet = $('#sheet')

// ---- texty ----
const plural = (n, a, b, c) => n + ' ' + (n === 1 ? a : n > 1 && n < 5 ? b : c)
const dni = n => plural(n, 'den', 'dny', 'dní')
const dec = x => x.toLocaleString('cs', { maximumFractionDigits: 1 })
const f = (n, o) => new Date(n * 864e5).toLocaleDateString('cs', { timeZone: 'UTC', ...o })
const dm = n => f(n, { day: 'numeric', month: 'numeric' }), dMon = n => f(n, { day: 'numeric', month: 'long' })
const span = (a, b) => a === b ? dMon(a) : f(a, { month: 'long' }) === f(b, { month: 'long' }) ? `${f(a, { day: 'numeric' })}–${dMon(b)}` : `${dm(a)} – ${dm(b)}`
const FLOW = [['s', 'Špinění'], ['l', 'Slabá'], ['m', 'Střední'], ['h', 'Silná'], ['x', 'Neurčeno']]
// Kódy jsou shodné s Flo, takže import zachová i to, co tu není vypsané.
const TAGS = [
  ['Příznaky', 'Symptom', { DrawingPain: 'Křeče', LowerAbdominalPain: 'Bolest podbřišku', Headache: 'Bolest hlavy', Backache: 'Bolest zad', TenderBreasts: 'Citlivá prsa', Bloating: 'Nadýmání', Acne: 'Akné', Fatigue: 'Únava', Nausea: 'Nevolnost', Cravings: 'Chutě', Insomnia: 'Nespavost' }],
  ['Nálada', 'Mood', { Calm: 'Klid', Happy: 'Radost', Energetic: 'Energie', Swings: 'Výkyvy nálad', Irritated: 'Podrážděnost', Sad: 'Smutek', Anxious: 'Úzkost' }],
  ['Výtok', 'Fluid', { Dry: 'Žádný', Sticky: 'Lepkavý', Creamy: 'Krémový', Eggwhite: 'Jako vaječný bílek', Watery: 'Vodnatý' }],
  ['Sex', 'Sex', { SexProtected: 'Chráněný', SexUnprotected: 'Nechráněný', HighDrive: 'Vysoká chuť', LowDrive: 'Nízká chuť' }],
  ['Ovulace', 'OvulationTest', { Positive: 'Test pozitivní', Negative: 'Test negativní' }],
]
const EXTRA = { 'Ovulation:OtherMethods': 'Ovulace potvrzená', 'Mood:EverythingFine': 'Vše v pořádku', 'Symptom:EverythingFine': 'Vše v pořádku', 'Sex:SexNone': 'Bez sexu', 'Sex:NeutralDrive': 'Běžná chuť', 'Fluid:ClumpyWhite': 'Hrudkovitý výtok', 'PregnancyTest:Positive': 'Těhotenský test pozitivní', 'PregnancyTest:Negative': 'Těhotenský test negativní', 'OvulationTest:Positive': 'Ovulační test pozitivní', 'OvulationTest:Negative': 'Ovulační test negativní' }
const label = id => { if (EXTRA[id]) return EXTRA[id]; const [c, s] = id.split(':'), t = TAGS.find(t => t[1] === c)
  if (t && Object.hasOwn(t[2], s)) return c === 'Fluid' ? 'Výtok: ' + t[2][s].toLowerCase() : c === 'Sex' ? 'Sex: ' + t[2][s].toLowerCase() : t[2][s]
  return (s || c).replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/^./, x => x.toUpperCase()) }

// ---- data ----
const empty = () => ({ app: 'cyklus', v: 1, days: {}, pregnant: [], settings: {} })
// Zálohu může číst kdokoli upravenou, proto se do aplikace pustí jen známý tvar.
function clean(s) {
  if (!s || s.app !== 'cyklus' || typeof s.days !== 'object' || !s.days) throw new Error('notflo')
  const o = empty(), st = s.settings || {}
  for (const [k, d] of Object.entries(s.days)) if (valid(k) && d) {
    const x = {}
    if (FLOW.some(f => f[0] === d.flow)) x.flow = d.flow
    if (Array.isArray(d.tags)) x.tags = d.tags.filter(t => typeof t === 'string').slice(0, 100)
    if (typeof d.note === 'string') x.note = d.note
    if (typeof d.temp === 'number') x.temp = d.temp
    if (Object.keys(x).length) o.days[k] = x
  }
  if (Array.isArray(s.pregnant)) o.pregnant = s.pregnant.filter(valid)
  for (const k of ['cycle', 'period', 'backup']) if (Number.isFinite(st[k])) o.settings[k] = st[k]
  for (const k of ['paused', 'nofertile', 'started', 'hideinstall']) if (st[k] === true) o.settings[k] = true
  if (Array.isArray(st.ended)) o.settings.ended = st.ended.filter(valid)
  return o
}
function demo() {
  const s = empty(), t = num(today()); s.settings.started = true
  let start = t - 19
  const add = (n, tag) => { if (n <= t) ((s.days[iso(n)] ||= {}).tags ||= []).push(tag) }
  for (const [i, len] of [0, 29, 27, 28, 31, 28, 27, 30, 28].entries()) {
    start -= len
    for (let d = 0; d < 5; d++) (s.days[iso(start + d)] ||= {}).flow = 'mhmll'[d]
    add(start, 'Symptom:DrawingPain'); add(start + 1, 'Symptom:Fatigue')
    if (i) { add(start + len - 2, 'Mood:Irritated'); if (i % 2) add(start + len - 1, 'Symptom:Headache'); add(start + len - 4, 'Symptom:TenderBreasts') }
  }
  add(t, 'Mood:Calm'); return s
}
let state = empty(), broken = false
function load() {
  if (DEMO) return state = demo()
  let raw = null
  try { raw = localStorage.getItem(KEY); if (raw) state = clean(JSON.parse(raw)) }
  catch { broken = true; if (raw) try { localStorage.setItem(KEY + '.poskozene', raw) } catch {} }
}
function save() {
  if (DEMO) return true
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true }
  catch { toast('Uložení se nepovedlo. Uvolni místo v telefonu a udělej zálohu.'); return false }
}
let toastT
function toast(msg, undo) {
  const el = $('#toast'); el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Zpět</button>' : ''}`; el.classList.add('on')
  if (undo) el.querySelector('button').onclick = () => { state = undo; save(); el.classList.remove('on'); render() }
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), undo ? 8000 : 4500)
}
// Každá změna jde přes change(), aby šla vrátit.
function change(fn, msg) {
  const before = structuredClone(state); fn(state)
  for (const [k, d] of Object.entries(state.days)) {
    if (!d.tags?.length) delete d.tags
    for (const p of ['flow', 'note', 'temp']) if (d[p] === undefined || d[p] === '' || d[p] === null) delete d[p]
    if (!Object.keys(d).length) delete state.days[k]
  }
  const ok = save(); render(); if (msg && ok) toast(msg, before); else if (ok) $('#toast').classList.remove('on')
}
const day = k => state.days[k] ||= {}

// ---- Dnes ----
let tab = 'today', editing = false, older = 0
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches
const banner = () => DEMO ? '<div class="demo">Ukázka s vymyšlenými daty. Nic se tu neukládá, skutečná data sem nevkládej.</div>' : ''

function ring(r) {
  const n = r.next[0], len = Math.max(n ? n.start - r.last.start : Math.round(r.mean), r.day, 20), R = 92, C = 100
  const pt = (d, rad = R) => { const a = (d / len) * 2 * Math.PI - Math.PI / 2; return [(C + rad * Math.cos(a)).toFixed(2), (C + rad * Math.sin(a)).toFixed(2)] }
  const pEnd = Math.max(r.last.end - r.last.start + 1, r.ongoing || r.day <= 2 ? r.periodLen : 0)
  const arc = (a, b, w, c) => { if (b <= a) return ''; const [x, y] = pt(a), [X, Y] = pt(Math.min(b, a + len - .01)); return `<path d="M${x} ${y}A${R} ${R} 0 ${b - a > len / 2 ? 1 : 0} 1 ${X} ${Y}" fill="none" stroke="var(--${c})" stroke-width="${w}" stroke-linecap="round"/>` }
  let s = `<circle cx="100" cy="100" r="${R}" fill="none" stroke="var(--grey)" stroke-width="2"/>` + arc(0, r.day - .5, 2, 'ink')
  if (n && !state.settings.nofertile) {
    s += arc(Math.max(0, n.fertileFrom - r.last.start) + .5, n.fertileTo - r.last.start + .5, 9, 'beige')
    const [x, y] = pt(n.ovulation - r.last.start + .5); s += `<circle cx="${x}" cy="${y}" r="2.6" fill="var(--ink)"/>`
  }
  s += arc(.5, pEnd - .5, 9, 'ink')
  const [x, y] = pt(r.day - .5)
  return `<svg viewBox="0 0 200 200" aria-hidden="true">${s}<circle cx="${x}" cy="${y}" r="11.5" fill="var(--ink)" stroke="var(--bg)" stroke-width="3"/><text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="10.5" font-weight="600" fill="var(--on)">${r.day}</text></svg>`
}

function vToday() {
  const r = analyse(state), t = r.today, k = iso(t), d = state.days[k] || {}, n = r.next[0], S = state.settings
  if (!r.last) return vWelcome()
  const phase = S.nofertile && r.phase === 'fertile' ? 'luteal' : r.phase
  let a, b, c
  if (phase === 'period') [a, b, c] = ['Perioda', `${r.day}. den`, n ? `obvykle trvá ${dni(r.periodLen)}` : '']
  else if (S.paused) [a, b, c] = ['Den cyklu', r.day, 'předpovědi jsou pozastavené']
  else if (r.stale) [a, b, c] = ['Poslední perioda', `před ${r.day - 1} dny`, 'nechybí nějaký zápis?']
  else if (phase === 'late') [a, b, c] = ['Perioda se opozdila', `o ${dni(r.late)}`, 'proti odhadu']
  else { const x = n.start - t; [a, b, c] = x === 0 ? ['Perioda', 'dnes', 'podle odhadu'] : ['Perioda za', dni(x), `čekaná ${span(n.from, n.to)}`] }
  const near = t - r.last.end <= 3
  const act = d.flow && d.flow !== 's' ? '<button class="btn" data-do="day">Upravit dnešní zápis</button>'
    : r.ongoing ? '<button class="btn" data-do="cont">Perioda dnes pokračuje</button><button class="btn sec" data-do="ended">Už skončila</button>'
    : near ? '<button class="btn" data-do="cont">Perioda ještě trvá</button>'
    : '<button class="btn" data-do="start">Perioda začala dnes</button>'
  const chips = [d.flow && 'Krvácení: ' + FLOW.find(x => x[0] === d.flow)[1].toLowerCase(), ...(d.tags || []).map(label), d.temp && dec(d.temp) + ' °C', d.note && 'Poznámka'].filter(Boolean)
  const old = S.backup ? t - S.backup > 60 : Object.keys(state.days).length > 40
  return `${banner()}<section class="hero ${phase}"><div class="date">${f(t, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
  <div class="ring">${ring(r)}<div><span>${a}</span><strong>${b}</strong><span>${c}</span></div></div>${act}</section>
  <div class="wrap">${install()}
  ${old && !DEMO ? '<div class="note"><p><b>Čas na zálohu.</b> Data jsou jen v tomhle telefonu.</p><button class="btn sec" data-do="backup">Uložit zálohu</button></div>' : ''}
  ${n ? `<ul class="next"><li><span><i></i>Další perioda</span><span><b>${r.late ? 'každým dnem' : span(n.from, n.to)}</b></span></li>
  ${S.nofertile ? '' : (() => { const m = n.fertileTo >= t ? n : r.next[1]; return `<li><span><i class="f"></i>Plodné dny</span><span><b>${span(m.fertileFrom, m.fertileTo)}</b></span></li>
  <li><span><i class="o"></i>Ovulace</span><span><b>${m === n && r.confirmed !== null ? '' : 'asi '}${dMon(m.ovulation)}</b></span></li>` })()}</ul>` : ''}
  <h2>Dnešní zápis</h2>${chips.length ? `<div class="chips">${chips.map(x => `<span class="chip ro">${esc(x)}</span>`).join('')}</div><br>` : '<p class="soft">Zatím nic.</p>'}
  <button class="btn sec" data-do="day">Zapsat příznaky a náladu</button>
  ${S.nofertile || !n ? '' : '<p style="margin-top:22px"><small>Plodné dny jsou jen odhad z kalendáře. Nepoužívej je jako antikoncepci.</small></p>'}</div>`
}
const install = () => DEMO || standalone || state.settings.hideinstall ? '' : `<div class="note"><p><b>Nejdřív si aplikaci přidej na plochu.</b> V Safari klepni na Sdílet a pak na Přidat na plochu. Aplikace na ploše má vlastní úložiště, takže data zapisuj a importuj až v ní.</p><button class="btn sec" data-do="hideinstall">Rozumím</button></div>`
const vWelcome = () => `${banner()}<section class="hero" style="padding-top:calc(var(--top) + 48px);padding-bottom:40px"><h1>Cyklus</h1><p style="margin:12px auto 0;max-width:30ch">Zapiš poslední periodu nebo si přenes historii z Flo.</p></section>
  <div class="wrap">${broken ? '<div class="note warn"><p><b>Uložená data se nepodařilo přečíst.</b> Obnov je prosím ze zálohy. Původní soubor zůstal v telefonu.</p></div>' : ''}${install()}
  <button class="btn red" data-do="import">Importovat z Flo</button><button class="btn sec" data-do="how">Jak získat data z Flo</button>
  <h2>Začít bez importu</h2><div class="row"><label for="w-start">Začátek poslední periody</label><input id="w-start" type="date" max="${today()}" style="width:170px"></div>
  <div class="row"><label for="w-period">Kolik dní trvala</label><input id="w-period" type="number" inputmode="numeric" min="1" max="14" value="5"></div>
  <div class="row"><label for="w-cycle">Obvyklá délka cyklu<small>nech být, pokud nevíš</small></label><input id="w-cycle" type="number" inputmode="numeric" min="15" max="90" value="29"></div><br>
  <button class="btn" data-do="begin">Začít</button><p style="margin-top:18px"><small>Data zůstávají jen v tomhle telefonu. Aplikace je nikam neposílá.</small></p></div>`

// ---- Kalendář ----
function vCal() {
  const r = analyse(state), t = r.today, first = Object.keys(state.days).sort()[0], now = new Date(t * 864e5)
  const base = now.getUTCFullYear() * 12 + now.getUTCMonth(), fm = first ? +first.slice(0, 4) * 12 + +first.slice(5, 7) - 1 : base
  const from = Math.max(Math.min(fm, base - 1), base - 11 - older)
  const cls = n => {
    const d = state.days[iso(n)], c = []
    if (Cycle.isBleed(d)) c.push('p')
    else if (r.next.some(x => n >= x.start && n < x.start + r.periodLen)) c.push('pp')
    else if (!state.settings.nofertile && r.next.some(x => n >= x.fertileFrom && n <= x.fertileTo)) c.push('f')
    return c
  }
  let h = ''
  for (let m = from; m <= base + 3; m++) {
    const y = Math.floor(m / 12), mo = m % 12, a = Date.UTC(y, mo, 1) / 864e5, b = Date.UTC(y, mo + 1, 0) / 864e5, off = (new Date(a * 864e5).getUTCDay() + 6) % 7
    h += `<h2 ${m === base ? 'id="now"' : ''}>${f(a, { month: 'long', year: 'numeric' })}</h2><div class="grid">`
    for (let n = a; n <= b; n++) {
      const c = cls(n), k = iso(n), d = state.days[k], col = (off + n - a) % 7, kind = c[0]
      if (kind) { if (n === a || !col || cls(n - 1)[0] !== kind) c.push('a'); if (n === b || col === 6 || cls(n + 1)[0] !== kind) c.push('z') }
      if (!state.settings.nofertile && kind !== 'p' && (r.next.some(x => x.ovulation === n) || d?.tags?.includes('Ovulation:OtherMethods'))) c.push('o')
      if (d?.flow === 's') c.push('s')
      if (n === t) c.push('t')
      const say = dMon(n) + (kind === 'p' ? ', perioda' : kind === 'pp' ? ', čekaná perioda' : kind === 'f' ? ', plodné dny' : '')
      h += `<button class="d ${c.join(' ')}" data-day="${k}" aria-label="${say}" ${n === a ? `style="grid-column-start:${off + 1}"` : ''}>${n - a + 1}${d && (d.tags || d.note || d.temp) ? '<em></em>' : ''}</button>`
    }
    h += '</div>'
  }
  return `<div class="cal">${banner()}<div class="calhead"><div><h1>Kalendář</h1><button class="pill ${editing ? 'on' : ''}" data-do="edit">${editing ? 'Hotovo' : 'Upravit periodu'}</button></div>
  ${editing ? '<div><small style="padding-top:8px">Klepnutím den přidáš nebo odebereš.</small></div>' : ''}
  <div class="dow">${['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'].map(x => `<span>${x}</span>`).join('')}</div></div>
  <div class="months">${from > fm ? '<br><button class="btn sec" data-do="older">Zobrazit starší</button>' : ''}${h}
  <div class="key"><span><i style="background:var(--ink)"></i>perioda</span><span><i style="background:var(--grey)"></i>čekaná</span>${state.settings.nofertile ? '' : '<span><i style="background:var(--beige)"></i>plodné dny</span><span><i style="border:2px solid var(--ink)"></i>ovulace</span>'}</div></div></div>`
}

// ---- Přehled ----
function vStats() {
  const r = analyse(state), u = r.used
  if (!r.cycles.length) return `${banner()}<div class="wrap head"><h1>Přehled</h1><p class="soft" style="margin-top:16px">Přehled se ukáže, až budou zapsané aspoň dvě periody.</p></div>`
  const last = r.cycles.slice(-12).reverse(), max = Math.max(...last.map(c => Math.min(c.len, 60)))
  const six = u.slice(-6).map(c => c.len), lo = Math.min(...six), hi = Math.max(...six)
  const pre = {}, cs = u.slice(-12)
  for (const c of cs) { const seen = new Set(); for (let n = c.start + c.len - 5; n < c.start + c.len; n++) for (const x of state.days[iso(n)]?.tags || []) if (/^(Symptom|Mood):/.test(x)) seen.add(x); for (const x of seen) pre[x] = (pre[x] || 0) + 1 }
  const top = Object.entries(pre).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 5)
  const warn = []
  if (u.length >= 3 && r.mean < 23.5) warn.push('cykly bývají kratší než 24 dní')
  if (u.length >= 3 && r.mean > 38.5) warn.push('cykly bývají delší než 38 dní')
  if (r.periodLen > 8) warn.push('perioda trvá déle než 8 dní')
  return `${banner()}<div class="wrap head"><h1>Přehled</h1>
  <div class="big"><div><b>${u.length ? dec(r.mean) : '–'}</b><span>dní trvá cyklus</span></div><div><b>${r.periodLen}</b><span>dní trvá perioda</span></div><div><b>${six.length > 1 ? (lo === hi ? lo : lo + '–' + hi) : '–'}</b><span>rozsah posledních cyklů</span></div></div>
  ${warn.length ? `<div class="note warn"><p>Podle zápisů ${warn.join(' a ')}. Stojí za to to probrat s gynekologem.</p></div>` : ''}
  <h2>Poslední cykly</h2>${last.map(c => `<div class="bar ${c.skip ? 'skip' : ''}"><span>${f(c.start, { day: 'numeric', month: 'numeric' })}</span><div style="width:${Math.min(100, c.len / max * 100)}%"><span style="width:${Math.min(100, c.period / Math.min(c.len, 60) * 100)}%"></span></div><b>${c.len}</b></div>`).join('')}
  <p><small>Tmavě perioda, číslo je délka cyklu ve dnech.${last.some(c => c.skip) ? ' Čárkované cykly se do průměru nepočítají: nejspíš u nich chybí zápis, nebo šlo o těhotenství.' : ''}</small></p>
  ${top.length ? `<h2>Co se vrací před periodou</h2>${top.map(([x, n]) => `<div class="row"><span>${esc(label(x))}</span><small>${n} z ${plural(cs.length, 'cyklu', 'cyklů', 'cyklů')}</small></div>`).join('')}` : ''}
  <h2>Jak přesný je odhad</h2><p>${r.errorN ? `Zpětně vyzkoušeno na ${plural(r.errorN, 'cyklu', 'cyklech', 'cyklech')}: odhad se od skutečnosti lišil průměrně o <b>${dec(r.error)} dne</b>.` : 'Přesnost se dá spočítat od čtyř dokončených cyklů.'}</p>
  <p class="soft">Počítá se vážený průměr posledních šesti cyklů, novější mají větší váhu. Ovulace se odhaduje ${dni(r.luteal)} před periodou${r.lutealOwn ? ' podle zapsaných ovulací' : ''}.</p></div>`
}

// ---- Nastavení ----
const vSet = () => { const S = state.settings, tg = (k, a, b) => `<label class="row" for="s-${k}"><span>${a}<small>${b}</small></span><input type="checkbox" id="s-${k}" data-set="${k}" ${S[k] ? 'checked' : ''}></label>`
  return `${banner()}<div class="wrap head"><h1>Nastavení</h1>
  <h2>Data z Flo</h2><p>Vyber soubor, který ti Flo pošle: ZIP i s heslem, nebo rozbalený JSON.</p><button class="btn red" data-do="import">Importovat z Flo</button><button class="btn sec" data-do="how">Jak získat data z Flo</button>
  <h2>Předpovědi</h2>${tg('nofertile', 'Skrýt plodné dny', 'zmizí i ovulace')}${tg('paused', 'Pozastavit předpovědi', 'v těhotenství nebo s hormonální antikoncepcí')}
  <div class="row"><label for="s-cycle">Obvyklá délka cyklu<small>platí, než budou tři vlastní cykly</small></label><input id="s-cycle" data-num="cycle" type="number" inputmode="numeric" min="15" max="90" value="${S.cycle || 29}"></div>
  <h2>Upozornění</h2><p>Přidej si odhad dalších tří period do kalendáře. Telefon tě upozorní dva dny předem. Po změně odhadu je potřeba soubor přidat znovu a staré události smazat.</p><button class="btn sec" data-do="ics">Přidat do kalendáře</button>
  <h2>Záloha</h2><p>Data jsou jen v tomhle telefonu. Když aplikaci smažeš z plochy, zmizí. Soubor zálohy není šifrovaný, ulož ho na bezpečné místo.</p>
  <button class="btn sec" data-do="backup">Uložit zálohu</button><button class="btn sec" data-do="import">Obnovit ze zálohy</button>${S.backup ? `<p style="margin-top:10px"><small>Poslední záloha: ${f(S.backup)}</small></p>` : ''}
  <h2>Smazání</h2><button class="btn sec err" data-do="wipe">Smazat všechna data</button>
  <p style="margin-top:28px"><small>Aplikace neslouží jako antikoncepce ani nenahrazuje lékaře.</small></p></div>` }

// ---- spodní okna ----
function open(html) { sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0 }
const close = () => sheet.open && sheet.close()
const head = (t, b = 'Zavřít') => `<div class="top"><h2>${t}</h2><button class="pill" data-do="close">${b}</button></div>`
let draft, draftKey
function openDay(k) {
  if (k > today()) return toast('Budoucí dny zapsat nejde.')
  draftKey = k; draft = structuredClone(state.days[k] || {}); draft.tags ||= []
  const chip = (id, l) => `<button class="chip" data-tag="${esc(id)}" aria-pressed="${draft.tags.includes(id)}">${esc(l)}</button>`
  const known = new Set(TAGS.flatMap(([, c, o]) => Object.keys(o).map(s => c + ':' + s)).concat('Ovulation:OtherMethods'))
  const rest = draft.tags.filter(x => !known.has(x))
  open(`<div class="top"><h2>${f(num(k), { weekday: 'short', day: 'numeric', month: 'long' })}</h2><button class="pill on" data-do="saveday">Uložit</button></div><div class="in">
  <h3>Krvácení</h3><div class="chips flow">${FLOW.map(([v, l]) => `<button class="chip" data-flow="${v}" aria-pressed="${draft.flow === v}">${l}</button>`).join('')}</div>
  ${TAGS.map(([t, c, o]) => `<h3>${t}</h3><div class="chips">${Object.entries(o).map(([s, l]) => chip(c + ':' + s, l)).join('')}${c === 'OvulationTest' ? chip('Ovulation:OtherMethods', 'Ovulace potvrzená') : ''}</div>`).join('')}
  ${rest.length ? `<h3>Další z Flo</h3><div class="chips">${rest.map(x => chip(x, label(x))).join('')}</div>` : ''}
  <h3><label for="d-temp">Bazální teplota (°C)</label></h3><input id="d-temp" inputmode="decimal" placeholder="36,6" value="${draft.temp ? String(draft.temp).replace('.', ',') : ''}">
  <h3><label for="d-note">Poznámka</label></h3><textarea id="d-note" rows="3">${esc(draft.note || '')}</textarea><br><br><button class="btn sec" data-do="close">Zahodit změny</button></div>`)
}
function saveDay() {
  const raw = $('#d-temp').value.trim(), t = raw ? Number(raw.replace(',', '.')) : undefined
  if (raw && !(t > 34 && t < 42)) return toastIn('d-temp', 'Teplota má být mezi 34 a 42 °C.')
  draft.temp = t; draft.note = $('#d-note').value.trim(); const k = draftKey, d = draft
  close(); change(s => { s.days[k] = d }, 'Uloženo')
}
function toastIn(id, msg) { const el = $('#' + id); el.nextElementSibling?.classList.contains('err') || el.insertAdjacentHTML('afterend', '<p class="err" role="alert"></p>'); el.nextElementSibling.textContent = msg; el.focus() }

const HOW = () => open(`${head('Data z Flo')}<div class="in"><br><ol><li>Ve Flo klepni na svůj profil a pak na Help (Nápověda).</li><li>Dole zvol Contact us (Kontaktujte nás).</li><li>Napiš, že chceš export svých dat ve formátu JSON. Můžeš použít text níže.</li><li>Soubor od Flo ulož do aplikace Soubory. Je to nejspíš ZIP s heslem, které přijde zvlášť.</li><li>Tady klepni na Importovat z Flo a soubor vyber. Rozbalovat ho nemusíš.</li></ol>
  <div class="note"><p id="req">Hello, please send me a full export of my personal data in JSON format, including my cycle history, symptoms and notes. Thank you.</p></div><button class="btn sec" data-do="copy">Zkopírovat text</button>
  <p style="margin-top:16px"><small>Žádost jde poslat i na support@flo.health. V anonymním režimu je podle Flo potřeba ho nejdřív vypnout. Účet ve Flo maž až po úspěšném importu.</small></p></div>`)

// ---- import ----
const ERR = { notflo: 'Tohle nevypadá jako export z Flo ani jako záloha z téhle aplikace.', notjson: 'Soubor se nedá přečíst. Vyber ZIP nebo JSON; textový soubor TXT z Flo použít nejde.', nojson: 'V archivu není žádný JSON. Vyžádej si od Flo export ve formátu JSON.', badzip: 'Archiv je poškozený. Zkus ho stáhnout znovu.', badpw: 'Heslo nesedí. Zkopíruj ho z e-mailu od Flo znovu.', big: 'Soubor je na export z Flo příliš velký.' }
let file, incoming
async function startImport(pw) {
  try {
    const json = await Flo.read(file, pw)
    if (json?.app === 'cyklus') {
      incoming = { backup: clean(json) }
      const n = Object.keys(incoming.backup.days).length
      return open(`${head('Obnovit zálohu')}<div class="in"><br><p>Záloha obsahuje <b>${plural(n, 'zapsaný den', 'zapsané dny', 'zapsaných dní')}</b>. Nahradí všechno, co je teď v aplikaci.</p><button class="btn red" data-do="doimport">Obnovit</button></div>`)
    }
    incoming = Flo.parse(json); const i = incoming.info
    if (!i.from) return open(`${head('Import z Flo')}<div class="in"><br><p>Soubor je z Flo, ale nejsou v něm žádné zápisy.</p></div>`)
    open(`${head('Import z Flo')}<div class="in"><br><p>Od ${f(num(i.from))} do ${f(num(i.to))} jsou v souboru:</p>
    <div class="big"><div><b>${i.periods}</b><span>${plural(i.periods, 'perioda', 'periody', 'period').replace(/^\d+ /, '')}</span></div><div><b>${i.tags}</b><span>příznaků a dalších zápisů</span></div><div><b>${i.notes}</b><span>${plural(i.notes, 'poznámka', 'poznámky', 'poznámek').replace(/^\d+ /, '')}</span></div></div>
    ${i.skipped ? `<p class="soft">${plural(i.skipped, 'záznam se nepodařilo', 'záznamy se nepodařilo', 'záznamů se nepodařilo')} převést, vynechá se.</p>` : ''}
    <p>Co už máš v aplikaci zapsané, zůstane.</p><button class="btn red" data-do="doimport">Importovat</button></div>`)
  } catch (e) {
    const m = e.message
    if (m === 'needpw' || m === 'badpw') {
      open(`${head('Heslo k souboru')}<div class="in"><br><p><label for="i-pw">Flo posílá archiv zaheslovaný. Heslo najdeš v e-mailu od nich.</label></p><input id="i-pw" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">${m === 'badpw' ? `<p class="err" role="alert">${ERR.badpw}</p>` : ''}<br><br><button class="btn red" data-do="pw">Otevřít</button></div>`)
      return $('#i-pw').focus()
    }
    open(`${head('Import se nepovedl')}<div class="in"><br><p>${ERR[m] || 'Soubor se nepodařilo zpracovat.'}</p><button class="btn sec" data-do="how">Jak získat data z Flo</button></div>`)
  }
}

// ---- export ----
async function share(name, type, text) {
  if (DEMO) { toast('V ukázce soubory uložit nejde.'); return false }
  const fl = new File([text], name, { type })
  if (navigator.canShare?.({ files: [fl] })) try { await navigator.share({ files: [fl] }); return true } catch (e) { if (e.name === 'AbortError') return false }
  const a = document.createElement('a'); a.href = URL.createObjectURL(fl); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); return true
}
function ics() {
  const r = analyse(state); if (!r.next.length) return toast('Zatím není co předpovědět.')
  const c = n => iso(n).replaceAll('-', ''), now = new Date().toISOString().replace(/[-:]|\.\d+/g, '')
  const ev = r.next.slice(0, 3).map(x => ['BEGIN:VEVENT', `UID:perioda-${c(x.start)}@cyklus`, 'DTSTAMP:' + now, 'DTSTART;VALUE=DATE:' + c(x.start), 'DTEND;VALUE=DATE:' + c(x.end + 1), 'SUMMARY:Perioda (odhad)', 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Perioda (odhad)', 'TRIGGER:-P1DT15H', 'END:VALARM', 'END:VEVENT'].join('\r\n'))
  return share('perioda.ics', 'text/calendar', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cyklus//CS', ...ev, 'END:VCALENDAR', ''].join('\r\n'))
}

// ---- akce ----
const fill = (s, a, b) => { for (let n = a; n <= b; n++) { const d = s.days[iso(n)] ||= {}; if (!Cycle.isBleed(d)) d.flow = 'x' } }
const DO = {
  close, day: () => openDay(today()), saveday: saveDay, how: HOW,
  start: () => change(s => fill(s, num(today()), num(today())), 'Začátek periody zapsaný'),
  cont: () => { const r = analyse(state); change(s => fill(s, r.last.end + 1, r.today), 'Zapsáno') },
  ended: () => { const r = analyse(state); change(s => { (s.settings.ended ||= []).push(iso(r.last.start)) }, 'Perioda ukončená') },
  begin() {
    const a = $('#w-start').value, p = +$('#w-period').value, c = +$('#w-cycle').value
    if (!valid(a) || a > today()) return toast('Vyber začátek poslední periody.')
    if (!(p >= 1 && p <= 14 && c >= 15 && c <= 90)) return toast('Zkontroluj délku periody a cyklu.')
    change(s => { fill(s, num(a), Math.min(num(a) + p - 1, num(today()))); s.settings.cycle = c; s.settings.period = p })
    navigator.storage?.persist?.()
  },
  import() { $('#file').value = ''; $('#file').click() },
  pw: () => startImport($('#i-pw').value),
  doimport() {
    const inc = incoming; close(); older = 0
    if (inc.backup) change(s => { Object.assign(s, inc.backup) }, 'Záloha obnovena')
    else change(s => { Object.assign(s, Flo.merge(s, inc)) }, 'Import hotový')
    file = incoming = null; navigator.storage?.persist?.(); go('today')
  },
  async copy() { try { await navigator.clipboard.writeText($('#req').textContent); $('[data-do=copy]').textContent = 'Zkopírováno' } catch { getSelection().selectAllChildren($('#req')) } },
  async backup() { if (await share(`cyklus-zaloha-${today()}.json`, 'application/json', JSON.stringify(state))) { state.settings.backup = num(today()); save(); render() } },
  ics,
  wipe: () => open(`${head('Smazat všechna data?', 'Nechat')}<div class="in"><br><p>Zmizí všechny zápisy i nastavení v tomhle telefonu. Bez zálohy je nepůjde obnovit.</p><button class="btn red" data-do="wipe2">Smazat</button></div>`),
  wipe2() { close(); state = empty(); try { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '.poskozene') } catch {} broken = false; go('today'); toast('Data jsou smazaná.') },
  hideinstall() { state.settings.hideinstall = true; save(); render() },
  edit() { editing = !editing; render() },
  older() { older += 12; const m = $('.months'), h = m.scrollHeight; render(); const q = $('.months'); q.scrollTop = q.scrollHeight - h },
}
// V režimu úprav: osamocený den založí celou periodu, jinak se den přidá či odebere.
function tapEdit(k) {
  const t = num(today()), n = num(k)
  if (n > t) return toast('Budoucí dny zapsat nejde.')
  if (Cycle.isBleed(state.days[k])) return change(s => { delete s.days[k].flow })
  const r = analyse(state), near = r.periods.some(p => n >= p.start - 3 && n <= p.end + 3)
  change(s => fill(s, n, near ? n : Math.min(t, n + r.periodLen - 1)), near ? '' : 'Perioda přidaná')
}

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return e.target === sheet && !$('#d-note') ? close() : undefined
  const { do: a, tab: tb, day: k, tag, flow } = b.dataset
  if (a) DO[a]()
  else if (tb) go(tb)
  else if (k) editing ? tapEdit(k) : openDay(k)
  else if (tag) { const i = draft.tags.indexOf(tag); i < 0 ? draft.tags.push(tag) : draft.tags.splice(i, 1); b.setAttribute('aria-pressed', i < 0) }
  else if (flow) { draft.flow = draft.flow === flow ? undefined : flow; for (const x of sheet.querySelectorAll('[data-flow]')) x.setAttribute('aria-pressed', x.dataset.flow === draft.flow) }
})
document.addEventListener('change', e => {
  const { set, num: nm } = e.target.dataset
  if (e.target.id === 'file' && e.target.files[0]) { file = e.target.files[0]; startImport() }
  else if (set) { state.settings[set] = e.target.checked; save() }
  else if (nm) { const v = +e.target.value; if (v >= 15 && v <= 90) { state.settings[nm] = v; save() } else { e.target.value = state.settings[nm] || 29; toast('Zadej délku od 15 do 90 dní.') } }
})
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'i-pw') DO.pw() })

const VIEWS = { today: vToday, cal: vCal, stats: vStats, set: vSet }
let shown, shownDay
function render() {
  const keep = shown === tab, sc = keep ? view.scrollTop : 0, ms = keep && $('.months')?.scrollTop
  view.innerHTML = VIEWS[tab](); shown = tab; shownDay = today(); view.scrollTop = sc
  const m = $('.months'); if (m) m.scrollTop = ms || $('#now').offsetTop - 12
  for (const b of document.querySelectorAll('[data-tab]')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')
}
function go(t) { tab = t; editing = false; shown = null; render() }
document.addEventListener('visibilitychange', () => { if (!document.hidden && shownDay !== today() && !sheet.open) render() })
load(); render()
if (!DEMO && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {})
}
