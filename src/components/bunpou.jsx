import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, RotateCcw, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { answerQueue, firstTryCount, initQueue, isDone } from '../lib/session'
import { isOrderCorrect } from '../lib/bunpou'
import { Button, Card, Notice } from './ui'
import { GrammarExplain, Highlighted } from './grammar'
import { SessionDone } from './sessions'

const LABEL = {
  translate_jp_id: 'Terjemahkan ke bahasa Indonesia',
  translate_id_jp: 'Pilih kalimat Jepang yang benar',
  sentence_order: 'Susun kata menjadi kalimat Jepang',
  fill_blank: 'Lengkapi kalimat',
  pattern_choice: 'Pola bunpou apa yang dipakai (bagian yang disorot)?',
}

function OrderInput({ q, onSubmit }) {
  const [picked, setPicked] = useState([])            // indeks chip yang dipilih, berurutan
  const free = q.chunks.map((c, i) => ({ c, i })).filter((x) => !picked.includes(x.i))
  return (
    <div className="space-y-4">
      <div className="jp flex min-h-[4.5rem] flex-wrap gap-2 rounded-xl border-2 border-dashed border-navy/20 bg-white p-3" aria-label="Susunan jawaban">
        {picked.length === 0 && <span className="self-center text-sm text-navy/40">Ketuk potongan kata di bawah</span>}
        {picked.map((i) => (
          <button key={i} type="button" onClick={() => setPicked((p) => p.filter((x) => x !== i))}
            className="rounded-lg bg-navy px-3 py-2 text-lg text-white">{q.chunks[i]}</button>
        ))}
      </div>
      <div className="jp flex flex-wrap gap-2">
        {free.map(({ c, i }) => (
          <button key={i} type="button" onClick={() => setPicked((p) => [...p, i])}
            className="rounded-lg border border-navy/20 bg-white px-3 py-2 text-lg text-navy hover:bg-navy-50">{c}</button>
        ))}
      </div>
      <Button className="w-full" disabled={free.length > 0} onClick={() => onSubmit(isOrderCorrect(picked.map((i) => q.chunks[i]), q.answer), picked.map((i) => q.chunks[i]).join(''))}>Periksa</Button>
    </div>
  )
}

/** Game: soal campuran dari contoh kalimat sumber. Jawaban salah diulang di akhir antrean. */
export function GameSession({ questions, dayId, onFinish, doneActions }) {
  const [st, setSt] = useState(() => initQueue(questions))
  const [xp, setXp] = useState(0)
  const [result, setResult] = useState(null)         // { correct, given }
  const [error, setError] = useState('')
  const finished = useRef(false)
  const cur = st.queue[0]
  const done = isDone(st)

  useEffect(() => {
    if (done && !finished.current) { finished.current = true; onFinish?.({ st, xp }) }
  }, [done, st, xp, onFinish])

  const submit = useCallback(async (correct, given) => {
    if (result) return
    setResult({ correct, given })
    const { data, error } = await supabase.rpc('submit_game_answer', {
      p_grammar_id: cur.grammarId, p_question_key: cur.id, p_correct: correct, p_type: cur.type, p_study_day_id: dayId ?? null,
    })
    if (error) setError('Jawaban belum tersimpan ke server. Periksa koneksi.')
    else { setError(''); setXp((x) => x + (data?.xp ?? 0)) }
  }, [cur, dayId, result])

  const next = () => { setSt((s) => answerQueue(s, result.correct)); setResult(null) }

  if (done) return <SessionDone st={st} xp={xp}>{doneActions}</SessionDone>
  const q = cur, pct = Math.round((st.mastered / st.total) * 100)
  const e = q.example

  return (
    <div>
      <div className="mb-4">
        <div className="mb-1 flex justify-between text-xs text-navy/60"><span>{st.mastered}/{st.total} benar</span><span>sisa: {st.queue.length}</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-navy-50" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-success transition-all" style={{ width: `${pct}%` }} /></div>
      </div>
      {error && <div className="mb-3"><Notice tone="error">{error}</Notice></div>}
      <p className="mb-2 text-sm font-semibold text-navy">{LABEL[q.type]}</p>
      <Card className="mb-4 text-center">
        {q.type === 'translate_jp_id' && <p className="jp text-2xl font-bold leading-snug text-navy">{q.prompt}</p>}
        {q.type === 'translate_id_jp' && <p className="text-xl font-semibold text-navy">{q.prompt}</p>}
        {q.type === 'sentence_order' && <p className="text-xl font-semibold text-navy">{q.prompt}</p>}
        {q.type === 'fill_blank' && <><p className="jp text-2xl font-bold leading-snug text-navy">{q.prompt}</p><p className="mt-2 text-sm text-navy/60">{q.hint}</p></>}
        {q.type === 'pattern_choice' && <p className="jp text-2xl font-bold leading-snug text-navy"><Highlighted text={q.prompt} ranges={q.highlight ? [q.highlight] : []} /></p>}
      </Card>

      {q.type === 'sentence_order' ? (
        !result && <OrderInput key={q.id + st.misses} q={q} onSubmit={submit} />
      ) : (
        <div className="space-y-2" role="group" aria-label="Pilihan jawaban">
          {q.options.map((opt) => {
            const isAns = opt === q.answer
            const state = !result ? '' : isAns ? 'border-success bg-success-soft' : result.given === opt ? 'border-red-400 bg-red-50' : 'opacity-60'
            const jp = q.type !== 'translate_jp_id'
            return (
              <button key={opt} type="button" disabled={!!result} onClick={() => submit(opt === q.answer, opt)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl border border-navy/15 bg-white px-4 py-3 text-left text-navy transition-colors hover:bg-navy-50 disabled:cursor-default ${jp ? 'jp text-lg font-semibold' : ''} ${state}`}>
                <span>{opt}</span>
                {result && isAns && <Check className="h-5 w-5 shrink-0 text-success" aria-label="Benar" />}
                {result && result.given === opt && !isAns && <X className="h-5 w-5 shrink-0 text-red-500" aria-label="Salah" />}
              </button>
            )
          })}
        </div>
      )}

      {result && (
        <div className="mt-4 space-y-3">
          <Notice tone={result.correct ? 'success' : 'error'}>
            {result.correct ? 'Benar!' : <>Belum tepat. Jawaban yang benar: <strong className="jp">{q.type === 'sentence_order' ? q.answer : q.answer}</strong>. Soal ini akan muncul lagi.</>}
          </Notice>
          <Card className="space-y-3">
            <p className="jp text-lg font-bold text-navy"><Highlighted text={e.jp} ranges={e.highlights} /></p>
            <p className="text-sm text-navy/80">{e.translation_id}</p>
            {e.paraphrase && <p className="jp text-xs text-navy/50">{e.paraphrase}</p>}
            <div className="border-t border-navy/10 pt-3"><GrammarExplain g={q.grammar} /></div>
          </Card>
          <Button className="w-full" onClick={next}>Lanjut</Button>
        </div>
      )}
    </div>
  )
}

export function ReplayButton({ onClick }) {
  return <button onClick={onClick} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-navy-50 px-4 py-3 text-sm font-semibold text-navy"><RotateCcw className="h-4 w-4" />Main lagi</button>
}
