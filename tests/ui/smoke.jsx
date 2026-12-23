import React from 'react'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import fs from 'fs'
import { GameSession } from '../../src/components/bunpou.jsx'
import { FlashcardSession, QuizSession } from '../../src/components/sessions.jsx'
import { buildQuestions } from '../../src/lib/bunpou.js'
import { calls } from './stub-supabase.js'

let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('GAGAL:', m) } else console.log('ok  :', m) }
const raw = JSON.parse(fs.readFileSync('data/bunpou.json', 'utf8'))
const grammar = raw.filter(s => s.source_day === 1).map((s, i) => ({ id: '00000000-0000-0000-0000-' + String(i).padStart(12, '0'), pattern: s.title, title: s.title_note, explanation_id: s.explanation.join('\n'), formation: s.formation, examples: s.examples }))
const titles = raw.map(s => s.title)

// --- 1. GameSession: jawab semua soal benar (sentence_order diselesaikan dengan klik chip sesuai urutan)
const qs = buildQuestions(grammar, titles)
let finished = null
render(<GameSession questions={qs} dayId="day-1" onFinish={(r) => { finished = r }} doneActions={<span>AKSI</span>} />)
for (let n = 0; n < qs.length; n++) {
  const q = qs[n]
  if (q.type === 'sentence_order') {
    for (const c of q.correctChunks) fireEvent.click(screen.getAllByRole('button', { name: c }).find(b => b.className.includes('border-navy/20')) )
    fireEvent.click(screen.getByRole('button', { name: 'Periksa' }))
  } else {
    fireEvent.click(screen.getByRole('button', { name: q.answer }))
  }
  await waitFor(() => screen.getByText('Lanjut'))
  ok(screen.queryByText('Benar!') !== null, `soal ${n + 1}/${qs.length} (${q.type}) dinilai benar`)
  fireEvent.click(screen.getByText('Lanjut'))
}
await waitFor(() => screen.getByText('Sesi selesai'))
ok(finished !== null, 'onFinish dipanggil')
const gameCalls = calls.filter(c => c.name === 'submit_game_answer')
ok(gameCalls.length === qs.length, `RPC game dipanggil ${gameCalls.length}x = ${qs.length} soal`)
ok(gameCalls.every(c => c.args.p_correct === true && c.args.p_question_key === qs.find(q => q.id === c.args.p_question_key)?.id), 'kunci soal sesuai id soal')
cleanup()

// --- 2. jawaban salah -> soal diulang
calls.length = 0
const mc = qs.filter(q => q.options).slice(0, 2)
render(<GameSession questions={mc} dayId="d" />)
const wrong = mc[0].options.find(o => o !== mc[0].answer)
fireEvent.click(screen.getByRole('button', { name: wrong }))
await waitFor(() => screen.getByText('Lanjut'))
ok(screen.queryByText(/Belum tepat/) !== null, 'jawaban salah menampilkan koreksi')
ok(document.body.textContent.includes(mc[0].grammar.pattern) && document.body.textContent.includes('Pola:'), 'penjelasan bunpou ditampilkan setelah menjawab')
fireEvent.click(screen.getByText('Lanjut'))
ok(document.body.textContent.includes('sisa: 2'), 'soal salah kembali ke antrean (sisa 2)')
ok(calls[0].args.p_correct === false, 'RPC mencatat salah')
cleanup()

// --- 3. Flashcard: kanji, kosakata, grammar
const kanji = JSON.parse(fs.readFileSync('data/kanji.json', 'utf8')).slice(0, 2).map((k, i) => ({ ...k, id: 'k' + i }))
const vocab = JSON.parse(fs.readFileSync('data/kotoba.json', 'utf8')).slice(0, 8).map((v, i) => ({ ...v, id: 'v' + i }))
for (const [type, items, expectFront] of [['kanji', kanji, kanji[0].character], ['vocabulary', vocab, vocab[0].kanji_form || vocab[0].reading_hiragana], ['grammar', grammar, grammar[0].pattern]]) {
  calls.length = 0
  render(<FlashcardSession items={items} itemType={type} dayId="d" />)
  ok(document.body.textContent.includes(expectFront), `${type}: sisi depan menampilkan "${expectFront}"`)
  fireEvent.click(screen.getByRole('button', { name: 'Tampilkan jawaban' }))
  ok(screen.queryByText('Ingat') !== null, `${type}: setelah dibalik muncul tombol Ingat`)
  fireEvent.click(screen.getByText('Ingat'))
  await waitFor(() => calls.length === 1)
  ok(calls[0].name === 'submit_review' && calls[0].args.p_item_type === type && calls[0].args.p_remembered === true, `${type}: submit_review benar`)
  cleanup()
}

// --- 4. Quiz kosakata
calls.length = 0
const items = vocab.slice(0, 3)
render(<QuizSession items={items} pool={vocab} direction="jp2id" mode="tebak_arti" dayId="d" />)
const first = items[0]
fireEvent.click(screen.getByRole('button', { name: first.meaning_id }))
await waitFor(() => screen.getByText('Lanjut'))
ok(screen.queryByText('Benar!') !== null, 'quiz kosakata: jawaban benar dinilai benar')
fireEvent.click(screen.getByText('Lanjut'))
await waitFor(() => { if (!calls.length) throw new Error('belum') })
ok(calls[0].args.p_item_id === first.id && calls[0].args.p_remembered === true, 'quiz kosakata: submit_review dengan item yang benar')
console.log(fail ? `\n${fail} GAGAL` : '\nSEMUA UJI UI LOLOS')
process.exit(fail ? 1 : 0)
