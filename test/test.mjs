// Spuštění: node --test
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
await import('../engine.js'); await import('../flo.js')
globalThis.zip = createRequire(import.meta.url)('../vendor/zip.min.js')
const { num, iso, analyse, cycles, periods } = Cycle

const make = (first, lens, len = 5) => {
  const days = {}; let s = num(first)
  for (const l of [...lens, 0]) { for (let i = 0; i < len; i++) days[iso(s + i)] = { flow: 'm' }; s += l }
  return { days, settings: {}, pregnant: [] }
}
test('pravidelný cyklus', () => {
  const r = analyse(make('2026-01-01', [28, 28, 28, 28]), '2026-05-01')
  assert.equal(iso(r.last.start), '2026-04-23'); assert.equal(iso(r.next[0].start), '2026-05-21')
  assert.equal(r.next[0].start - r.next[0].ovulation, 13); assert.equal(r.periodLen, 5); assert.equal(r.error, 0)
})
test('bez dat a s jednou periodou', () => {
  assert.equal(analyse({ days: {} }, '2026-05-01').phase, 'none')
  const r = analyse(make('2026-04-20', []), '2026-05-01')
  assert.equal(r.next[0].start - r.last.start, 29)
  const s = make('2026-04-20', []); s.settings.cycle = 34
  assert.equal(analyse(s, '2026-05-01').next[0].start - num('2026-04-20'), 34)
})
test('vynechaný zápis nezkreslí průměr', () => {
  const r = analyse(make('2026-01-01', [28, 28, 57, 28]), '2026-05-25')
  assert.equal(r.cycles[2].skip, 'gap'); assert.equal(Math.round(r.mean), 28)
})
test('novější cykly mají větší váhu', () => {
  const m = l => Cycle.estimate(l).mean
  assert.ok(m([26, 26, 26, 32, 32, 32]) > m([32, 32, 32, 26, 26, 26]))
})
test('nepravidelné cykly mají širší rozsah', () => {
  const w = l => { const r = analyse(make('2026-01-01', l), iso(num('2026-01-01') + l.reduce((a, b) => a + b) + 6)).next[0]; return r.to - r.start }
  assert.ok(w([24, 36, 26, 38, 25]) > w([28, 28, 28, 28, 28]))
})
test('opoždění a dávno chybějící zápis', () => {
  const s = make('2026-01-01', [28, 28, 28])
  const a = analyse(s, iso(num('2026-03-26') + 31)); assert.equal(a.late, 3); assert.equal(a.phase, 'late'); assert.equal(a.next[0].start, a.today)
  const b = analyse(s, iso(num('2026-03-26') + 90)); assert.ok(b.stale); assert.equal(b.next.length, 0)
})
test('test ovulace posune předpověď', () => {
  const s = make('2026-01-01', [28, 28, 28]); s.days['2026-04-13'] = { tags: ['OvulationTest:Positive'] }
  const r = analyse(s, '2026-04-15'); assert.equal(iso(r.next[0].start), '2026-04-27')
})
test('špinění a mezera v periodě', () => {
  assert.equal(periods({ '2026-01-01': { flow: 's' }, '2026-01-02': { flow: 'm' }, '2026-01-04': { flow: 'l' } }).length, 1)
  assert.equal(iso(periods({ '2026-01-01': { flow: 's' }, '2026-01-02': { flow: 'm' } })[0].start), '2026-01-02')
})
test('těhotenství se nepočítá', () => assert.equal(cycles(periods(make('2026-01-01', [28, 28, 28]).days), ['2026-01-29'])[1].skip, 'pregnant'))
test('přechod na letní čas', () => assert.equal(num('2026-03-30') - num('2026-03-28'), 2))

const flo = { operationalData: {
  cycles: [
    { period_start_date: '2026-01-03 00:00:00.0', period_end_date: '2026-01-07 00:00:00.0', period_intensity: '{"0":2,"1":3}', pregnant: false },
    { period_start_date: '2026-01-31', period_end_date: '2026-02-04', period_intensity: 'x' }, { period_start_date: null },
    { period_start_date: '2026-02-20', period_end_date: '2026-02-10' }],
  notes: [{ date: '2026-01-04 00:00:00.0', text: 'Bolest' }],
  point_events_manual_v2: [
    { category: 'Symptom', subcategory: 'DrawingPain', date: '2026-01-03T23:00:00Z', local_date: '2026-01-04' },
    { category: 'Bbt', subcategory: 'N/A', local_date: '2026-01-10', value: 97.9 }, { category: 'Symptom', subcategory: 'Acne' }] } }
test('Flo: čtení exportu', () => {
  const r = Flo.parse(flo)
  assert.deepEqual([r.info.periods, r.info.tags, r.info.notes, r.info.skipped], [2, 1, 1, 3])
  assert.deepEqual(r.days['2026-01-04'], { flow: 'h', tags: ['Symptom:DrawingPain'], note: 'Bolest' })
  assert.equal(r.days['2026-01-05'].flow, 'x'); assert.equal(r.days['2026-01-10'].temp, 36.61)
  assert.throws(() => Flo.parse({ a: 1 }), /notflo/)
})
test('Flo: události na jiných místech v souboru', () => {
  const e = [{ category: 'Mood', subcategory: 'Panic', local_date: '2025-11-20' }]
  assert.equal(Flo.parse({ point_events_manual_v2: e }).info.tags, 1)
  assert.equal(Flo.parse({ pointEventsManualData: { point_events_manual_v2: e } }).info.tags, 1)
})
test('Flo: opakovaný import nic nezdvojí a nepřepíše', () => {
  const inc = Flo.parse(flo), a = Flo.merge({ days: { '2026-01-04': { flow: 'l' } }, pregnant: [] }, inc), b = Flo.merge(a, inc)
  assert.equal(a.days['2026-01-04'].flow, 'l'); assert.deepEqual(a, b)
})
for (const zipCrypto of [true, false]) test('Flo: ZIP s heslem, ' + (zipCrypto ? 'ZipCrypto' : 'AES'), async () => {
  zip.configure({ useWebWorkers: false })
  const w = new zip.ZipWriter(new zip.BlobWriter()); await w.add('export/flo.json', new zip.TextReader(JSON.stringify(flo)), { password: 'tajne', zipCrypto })
  const f = await w.close()
  await assert.rejects(Flo.read(f), /needpw/); await assert.rejects(Flo.read(f, 'spatne'), /badpw/)
  assert.equal(Flo.parse(await Flo.read(f, ' tajne ')).info.periods, 2)
})
