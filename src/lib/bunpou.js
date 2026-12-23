// Pembuat soal Bunpou dari contoh kalimat sumber (fungsi murni, tanpa React).
// Semua kunci jawaban berasal dari data PDF; yang dibuat di sini hanya bentuk soal dan pengecoh.
import { shuffle } from './session.js'

const PARTICLES = new Set(['は', 'が', 'を', 'に', 'で', 'と', 'へ', 'も'])
export const TYPES = ['translate_jp_id', 'translate_id_jp', 'sentence_order', 'fill_blank', 'pattern_choice']

export const isValidExample = (e) => !!e && !e.is_incorrect && !!e.jp && !!e.translation_id

/** Pecah kalimat jadi potongan untuk "susun kalimat". Gabungan potongan selalu sama dengan kalimat asli. */
export function chunkSentence(jp, highlights = []) {
  const inHl = (i) => highlights.some(([s, e]) => i >= s && i < e)
  const cuts = new Set()
  for (let i = 0; i < jp.length - 1; i++) {
    const ch = jp[i], next = jp[i + 1]
    if (inHl(i) !== inHl(i + 1)) cuts.add(i + 1)                     // tepi bagian tata bahasa yang disorot
    else if (!inHl(i) && (ch === '、' || ch === '。' || ch === '」')) cuts.add(i + 1)
    else if (!inHl(i) && PARTICLES.has(ch) && !PARTICLES.has(next) && next !== '、' && next !== '。') cuts.add(i + 1)
  }
  let chunks = [], start = 0
  for (const c of [...cuts].sort((a, b) => a - b)) { chunks.push(jp.slice(start, c)); start = c }
  chunks.push(jp.slice(start))
  // buang potongan 1 karakter (gabung ke tetangga) dan batasi jumlah potongan
  const merge = (arr) => {
    for (let i = 0; i < arr.length; i++) {
      if (arr[i].length === 1 && arr.length > 1) {
        if (i + 1 < arr.length) { arr[i + 1] = arr[i] + arr[i + 1]; arr.splice(i, 1) } else { arr[i - 1] += arr[i]; arr.splice(i, 1) }
        return true
      }
    }
    return false
  }
  while (merge(chunks));
  while (chunks.length > 8) {                                        // gabung dua potongan terpendek yang bersebelahan
    let k = 0, best = Infinity
    for (let i = 0; i < chunks.length - 1; i++) { const l = chunks[i].length + chunks[i + 1].length; if (l < best) { best = l; k = i } }
    chunks.splice(k, 2, chunks[k] + chunks[k + 1])
  }
  return chunks
}

/** Rentang yang dikosongkan untuk "lengkapi kalimat": sorotan pertama yang pendek. */
export function blankSpan(e) {
  const hl = (e.highlights || [])[0]
  if (!hl) return null
  const [s, t] = hl
  const len = t - s
  if (len < 1 || len > 8 || len > 0.5 * e.jp.length) return null
  return { start: s, end: t, text: e.jp.slice(s, t) }
}

function pickDistinct(candidates, exclude, n, rnd) {
  const out = [], seen = new Set(exclude)
  for (const c of shuffle(candidates, rnd)) {
    if (!c || seen.has(c)) continue
    seen.add(c); out.push(c)
    if (out.length === n) break
  }
  return out
}

/**
 * grammarList: poin pada hari ini. titles: semua judul poin (untuk pengecoh pattern_choice).
 * Mengembalikan satu soal per contoh valid, dengan tipe diputar agar bervariasi.
 */
export function buildQuestions(grammarList, titles = [], rnd = Math.random) {
  const ex = []
  grammarList.forEach((g) => (g.examples || []).forEach((e, idx) => { if (isValidExample(e)) ex.push({ g, e, idx }) }))
  const allTr = ex.map((x) => x.e.translation_id)
  const allJp = ex.map((x) => x.e.jp)
  const spans = ex.map((x) => blankSpan(x.e)?.text).filter(Boolean)
  let rot = Math.floor(rnd() * TYPES.length)
  const out = []

  for (const { g, e, idx } of shuffle(ex, rnd)) {
    const applicable = []
    const tr = pickDistinct(allTr, [e.translation_id], 3, rnd)
    const jps = pickDistinct(allJp, [e.jp], 3, rnd)
    if (tr.length === 3) applicable.push('translate_jp_id')
    if (jps.length === 3) applicable.push('translate_id_jp')
    const chunks = chunkSentence(e.jp, e.highlights)
    if (chunks.length >= 3 && chunks.length <= 8 && new Set(chunks).size >= 3) applicable.push('sentence_order')
    const span = blankSpan(e)
    const spanDis = span ? pickDistinct(spans, [span.text], 3, rnd) : []
    if (span && spanDis.length === 3) applicable.push('fill_blank')
    const titleDis = pickDistinct(titles, [g.pattern], 3, rnd)
    if (g.pattern && titleDis.length === 3) applicable.push('pattern_choice')
    if (!applicable.length) continue

    // putar tipe: pilih tipe pertama yang applicable mulai dari posisi rotasi
    let type = null
    for (let k = 0; k < TYPES.length; k++) { const t = TYPES[(rot + k) % TYPES.length]; if (applicable.includes(t)) { type = t; rot = (rot + k + 1) % TYPES.length; break } }

    const base = { id: `${g.id}:${idx}:${type}`, grammarId: g.id, type, grammar: g, example: e }
    if (type === 'translate_jp_id') out.push({ ...base, prompt: e.jp, answer: e.translation_id, options: shuffle([e.translation_id, ...tr], rnd) })
    else if (type === 'translate_id_jp') out.push({ ...base, prompt: e.translation_id, answer: e.jp, options: shuffle([e.jp, ...jps], rnd) })
    else if (type === 'sentence_order') out.push({ ...base, prompt: e.translation_id, answer: e.jp, chunks: shuffle(chunks, rnd), correctChunks: chunks })
    else if (type === 'fill_blank') out.push({ ...base, prompt: e.jp.slice(0, span.start) + '＿＿＿' + e.jp.slice(span.end), hint: e.translation_id, answer: span.text, options: shuffle([span.text, ...spanDis], rnd) })
    else out.push({ ...base, prompt: e.jp, highlight: e.highlights?.[0] ?? null, answer: g.pattern, options: shuffle([g.pattern, ...titleDis], rnd) })
  }
  return out
}

/** Jawaban "susun kalimat" benar bila gabungan potongan sama dengan kalimat asli (potongan kembar tidak masalah). */
export const isOrderCorrect = (picked, answer) => picked.join('') === answer
