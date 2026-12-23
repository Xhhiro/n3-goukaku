import * as S from '../src/lib/session.js'
import fs from 'fs'
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('GAGAL:', m) } }
// antrean
let st = S.initQueue([{id:'a'},{id:'b'},{id:'c'}])
st = S.answerQueue(st, true)                     // a benar
st = S.answerQueue(st, false)                    // b salah -> ke belakang
ok(st.queue.map(x=>x.id).join('')==='cb','b harus pindah ke belakang: '+JSON.stringify(st.queue))
st = S.answerQueue(st, true)                     // c benar
ok(!S.isDone(st) && st.queue.length===1 && st.queue[0].id==='b','b masih tersisa')
st = S.answerQueue(st, true)
ok(S.isDone(st) && S.firstTryCount(st)===2 && st.misses===1,'selesai: 2 dari 3 langsung benar')
// kuis dengan data nyata
const vocab = JSON.parse(fs.readFileSync('data/kotoba.json','utf8')).filter(v=>v.source_day===1).map((v,i)=>({...v,id:'v'+i}))
let bad=0
for (const dir of ['jp2id','id2jp']) for (const item of vocab) {
  const q = S.makeChoiceQuestion(item, vocab, dir)
  const uniq = new Set(q.options)
  if (q.options.length!==4 || uniq.size!==4 || !q.options.includes(q.answer)) { bad++; console.log(dir, JSON.stringify(q)) }
}
ok(bad===0, 'soal tidak valid: '+bad)
console.log('soal diuji:', vocab.length*2, '| tidak valid:', bad)
// pool kecil tidak boleh crash / duplikat
const q2 = S.makeChoiceQuestion(vocab[0], vocab.slice(0,2), 'jp2id'); ok(q2.options.length===2,'pool kecil -> 2 opsi')
console.log(fail? 'ADA GAGAL':'SEMUA LOLOS')
