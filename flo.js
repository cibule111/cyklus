// Import dat z Flo. Flo formát nezveřejňuje; rozložení odpovídá tomu, co čtou
// open-source nástroje Mensinator a flo-export-mcp (oba MIT).
{
const { num, iso, valid } = Cycle
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : null
const day = v => { const s = typeof v === 'string' ? v.trim().slice(0, 10) : ''; return valid(s) ? s : null }
const FLOW = { 0: 'l', 1: 'l', 2: 'm', 3: 'h', spotting: 's', light: 'l', medium: 'm', heavy: 'h' }
const flowOf = v => v == null ? null : FLOW[String(v).trim().toLowerCase()] || null

function events(root) {
  for (const o of [obj(root.operationalData), root, obj(root.pointEventsManualData)])
    if (Array.isArray(o?.point_events_manual_v2)) return o.point_events_manual_v2
  return null
}

function parse(input) {
  const root = obj(input), op = obj(root?.operationalData), raw = op?.cycles, evs = root && events(root)
  if (!Array.isArray(raw) && !evs) throw new Error('notflo')
  const days = {}, pregnant = [], at = k => days[k] ||= {}
  let skipped = 0, periods = 0, tags = 0, notes = 0

  for (const c of Array.isArray(raw) ? raw : []) {
    const s = day(c?.period_start_date)
    if (!s) { skipped++; continue }
    const a = num(s), b = num(day(c.period_end_date) || s)
    if (b < a) { skipped++; continue }
    let lv = c.period_intensity
    if (typeof lv === 'string') try { lv = JSON.parse(lv) } catch { lv = null }
    // Víc než 20 dní v kuse je překlep v zápisu, ne perioda.
    for (let n = a; n <= Math.min(b, a + 19); n++) at(iso(n)).flow = flowOf(obj(lv)?.[n - a]) || 'x'
    if (c.pregnant === true || c.pregnant === 'true') pregnant.push(s)
    periods++
  }
  for (const e of evs || []) {
    const k = day(e?.local_date) || day(e?.date), cat = typeof e?.category === 'string' ? e.category.trim() : ''
    if (!k || !cat) { skipped++; continue }
    const sub = typeof e.subcategory === 'string' && e.subcategory !== 'N/A' ? e.subcategory.trim() : ''
    if (/^bbt$/i.test(cat)) {
      let t = Number(e.value); if (t > 90) t = (t - 32) / 1.8
      if (t > 34 && t < 42) at(k).temp = Math.round(t * 100) / 100; else skipped++
    } else if (/^(period|menstrual_?flow|flow)$/i.test(cat)) {
      const f = flowOf(sub) || flowOf(e.value)
      if (f && (days[k]?.flow || f === 's')) days[k] ? days[k].flow = f : at(k).flow = f
      else skipped++
    } else if (sub) {
      const t = (at(k).tags ||= []), id = cat + ':' + sub
      if (!t.includes(id)) { t.push(id); tags++ }
    } else skipped++
  }
  for (const x of Array.isArray(op?.notes) ? op.notes : []) {
    const k = day(x?.date), s = typeof x?.text === 'string' ? x.text.trim() : ''
    if (!s) continue
    if (!k) { skipped++; continue }
    at(k).note = days[k].note ? days[k].note + '\n' + s : s; notes++
  }
  const keys = Object.keys(days).sort()
  return { days, pregnant, info: { periods, tags, notes, skipped, from: keys[0], to: keys[keys.length - 1] } }
}

// Sloučí import do stávajících dat. Co už je v aplikaci zapsané, má přednost.
function merge(state, inc) {
  const days = structuredClone(state.days)
  for (const [k, d] of Object.entries(inc.days)) {
    const o = days[k] || {}
    const m = { ...d, ...o }
    if (d.tags || o.tags) m.tags = [...new Set([...(o.tags || []), ...(d.tags || [])])]
    if (d.note && o.note && !o.note.includes(d.note)) m.note = o.note + '\n' + d.note
    days[k] = m
  }
  return { ...state, days, pregnant: [...new Set([...(state.pregnant || []), ...inc.pregnant])] }
}

// Vrátí JSON ze souboru .json nebo ze zaheslovaného .zip.
async function read(file, password) {
  if (file.size > 100e6) throw new Error('big')
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  let text
  if (head[0] === 0x50 && head[1] === 0x4b) {
    zip.configure({ useWebWorkers: false })
    const r = new zip.ZipReader(new zip.BlobReader(file))
    try {
      const es = (await r.getEntries()).filter(e => !e.directory && /\.json$/i.test(e.filename) && !/__MACOSX|(^|\/)\._/.test(e.filename))
        .sort((a, b) => b.uncompressedSize - a.uncompressedSize)
      if (!es.length) throw new Error('nojson')
      for (const e of es) {
        if (e.uncompressedSize > 200e6) continue
        if (e.encrypted && !password) throw new Error('needpw')
        let s
        try { s = await e.getData(new zip.TextWriter(), { password: password?.trim() || undefined, checkSignature: true }) }
        catch (err) { throw new Error(e.encrypted ? 'badpw' : 'badzip') }
        if (/operationalData|point_events_manual_v2|"app"\s*:\s*"cyklus"/.test(s) || es.length === 1) { text = s; break }
      }
      if (!text) throw new Error('nojson')
    } finally { await r.close() }
  } else text = await file.text()
  try { return JSON.parse(text.replace(/^\uFEFF/, '')) } catch { throw new Error('notjson') }
}
globalThis.Flo = { parse, merge, read }
}
