// Logika murni (tanpa React) agar mudah diuji.

export function shuffle(arr, rnd = Math.random) {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ---- Antrean sesi: jawaban benar keluar, jawaban salah masuk ke belakang antrean
export function initQueue(items) {
  return { queue: items.slice(), total: items.length, mastered: 0, misses: 0, missedIds: [] }
}

export function answerQueue(state, correct) {
  if (!state.queue.length) return state
  const [cur, ...rest] = state.queue
  if (correct) return { ...state, queue: rest, mastered: state.mastered + 1 }
  return {
    ...state,
    queue: [...rest, cur],
    misses: state.misses + 1,
    missedIds: state.missedIds.includes(cur.id) ? state.missedIds : [...state.missedIds, cur.id],
  }
}

export const isDone = (s) => s.queue.length === 0
export const firstTryCount = (s) => s.total - s.missedIds.length

// ---- Soal pilihan ganda kosakata
export const vocabFront = (v) => v.kanji_form || v.reading_hiragana
export const vocabReading = (v) => v.reading_hiragana

/**
 * direction 'jp2id': tampilkan JP, pilih arti.  'id2jp': tampilkan arti, pilih JP.
 * Pengecoh diambil dari `pool` (item lain), dengan teks unik dan berbeda dari jawaban.
 */
export function makeChoiceQuestion(item, pool, direction, rnd = Math.random) {
  const textOf = direction === 'jp2id' ? (v) => v.meaning_id : vocabFront
  const answer = textOf(item)
  const seen = new Set([answer])
  const distractors = []
  for (const c of shuffle(pool, rnd)) {
    const t = textOf(c)
    if (c.id === item.id || !t || seen.has(t)) continue
    seen.add(t); distractors.push(t)
    if (distractors.length === 3) break
  }
  const options = shuffle([answer, ...distractors], rnd)
  return {
    direction,
    prompt: direction === 'jp2id' ? vocabFront(item) : item.meaning_id,
    promptReading: direction === 'jp2id' && item.kanji_form ? vocabReading(item) : null,
    options,
    answer,
  }
}
