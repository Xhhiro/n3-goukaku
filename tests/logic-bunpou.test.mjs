import * as B from '../src/lib/bunpou.js'
import fs from 'fs'
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('GAGAL:', m) } }
const raw = JSON.parse(fs.readFileSync('data/bunpou.json', 'utf8'))
const grammar = raw.map((s, i) => ({ id: '00000000-0000-0000-0000-' + String(i).padStart(12, '0'), pattern: s.title, examples: s.examples, source_day: s.source_day }))
const titles = [...new Set(grammar.map(g => g.pattern))]
// 1. chunk: gabungan = kalimat asli, 3..8 potongan pada mayoritas contoh
let total = 0, okRange = 0, bad = 0
for (const g of grammar) for (const e of g.examples) if (B.isValidExample(e)) {
  total++; const c = B.chunkSentence(e.jp, e.highlights)
  if (c.join('') !== e.jp) bad++
  if (c.length >= 3 && c.length <= 8) okRange++
}
ok(bad === 0, 'chunk tidak sama dengan kalimat: ' + bad)
console.log(`contoh valid: ${total} | potongan 3-8: ${okRange} (${Math.round(100*okRange/total)}%)`)
// 2. contoh chunk nyata
const demo = grammar[0].examples[0]; console.log('contoh potongan:', B.chunkSentence(demo.jp, demo.highlights).join(' / '))
// 3. soal per hari: valid, jawaban ada di opsi, opsi unik
const types = {}; let qn = 0, badQ = 0
for (let d = 1; d <= 36; d++) {
  const gl = grammar.filter(g => g.source_day === d)
  const qs = B.buildQuestions(gl, titles)
  for (const q of qs) {
    qn++; types[q.type] = (types[q.type] || 0) + 1
    if (q.options) { if (!q.options.includes(q.answer) || new Set(q.options).size !== q.options.length || q.options.length !== 4) { badQ++; console.log('opsi buruk', q.id) } }
    if (q.type === 'sentence_order') { if (!B.isOrderCorrect(q.correctChunks, q.answer) || q.chunks.slice().sort().join() !== q.correctChunks.slice().sort().join()) { badQ++; console.log('order buruk', q.id) } }
    if (q.type === 'fill_blank' && !q.prompt.includes('＿＿＿')) { badQ++; console.log('blank buruk', q.id) }
    if (!/^[0-9a-f-]{36}:\d+:(translate_jp_id|translate_id_jp|sentence_order|fill_blank|pattern_choice)$/.test(q.id)) { badQ++; console.log('kunci buruk', q.id) }
  }
  if (qs.length < 5) console.log('hari', d, 'hanya', qs.length, 'soal')
}
ok(badQ === 0, 'soal tidak valid: ' + badQ)
console.log('total soal:', qn, types)
// 4. kunci soal cocok pola server (indeks < jumlah contoh)
const g0 = grammar[0], qs0 = B.buildQuestions([g0], titles)
ok(qs0.every(q => Number(q.id.split(':')[1]) < g0.examples.length), 'indeks contoh di luar jangkauan')
console.log(fail ? 'ADA GAGAL' : 'SEMUA LOLOS')
