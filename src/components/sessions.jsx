import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, RotateCcw, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { answerQueue, firstTryCount, initQueue, isDone, makeChoiceQuestion } from '../lib/session'
import { cardsFor } from './cards'
import { Button, Card, Notice } from './ui'

/** Mengelola antrean + kirim tiap jawaban ke server (submit_review). */
function useSession({ items, itemType, mode, dayId }) {
  const [st, setSt] = useState(() => initQueue(items))
  const [xp, setXp] = useState(0)
  const [error, setError] = useState('')
  const lastKey = useRef(null)          // cegah ketukan ganda pada kartu yang sama (tanpa memblokir kartu berikutnya)

  const answer = useCallback(async (correct) => {
    const cur = st.queue[0]
    const key = `${cur?.id}#${st.mastered + st.misses}`
    if (!cur || lastKey.current === key) return
    lastKey.current = key
    setSt((s) => answerQueue(s, correct))               // UI langsung maju
    const { data, error } = await supabase.rpc('submit_review', {
      p_item_type: itemType, p_item_id: cur.id, p_remembered: correct, p_mode: mode, p_study_day_id: dayId ?? null,
    })
    if (error) setError('Jawaban belum tersimpan ke server. Periksa koneksi.')
    else { setError(''); setXp((x) => x + (data?.xp ?? 0)) }
  }, [st.queue, st.mastered, st.misses, itemType, mode, dayId])

  return { st, xp, error, answer, done: isDone(st) }
}

function Header({ st }) {
  const pct = st.total ? Math.round((st.mastered / st.total) * 100) : 0
  return (
    <div className="mb-4">
      <div className="mb-1 flex justify-between text-xs text-navy/60">
        <span>{st.mastered}/{st.total} dikuasai</span>
        <span>sisa antrean: {st.queue.length}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-navy-50" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progres sesi">
        <div className="h-full rounded-full bg-success transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export function SessionDone({ st, xp, children }) {
  return (
    <Card className="space-y-4 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-soft"><Check className="h-7 w-7 text-success" /></div>
      <h2 className="text-xl font-bold text-navy">Sesi selesai</h2>
      <p className="text-navy/70">
        {firstTryCount(st)} dari {st.total} langsung benar pada percobaan pertama.
        {xp > 0 && <> Kamu mendapat <strong className="text-success">+{xp} XP</strong>.</>}
      </p>
      {children}
    </Card>
  )
}

/** Flashcard: ketuk untuk membalik, lalu Ingat / Belum ingat. */
export function FlashcardSession({ items, itemType, mode = 'flashcard', dayId, onFinish, doneActions }) {
  const { st, xp, error, answer, done } = useSession({ items, itemType, mode, dayId })
  const [flipped, setFlipped] = useState(false)
  const finished = useRef(false)
  const { Front, Back } = cardsFor[itemType]
  const cur = st.queue[0]

  useEffect(() => {
    if (done && !finished.current) { finished.current = true; onFinish?.({ st, xp }) }
  }, [done, st, xp, onFinish])

  const respond = useCallback((ok) => { setFlipped(false); answer(ok) }, [answer])

  useEffect(() => {
    const onKey = (e) => {
      if (done) return
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setFlipped((f) => !f) }
      else if (flipped && e.key === '1') respond(false)
      else if (flipped && e.key === '2') respond(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [flipped, done, respond])

  if (done) return <SessionDone st={st} xp={xp}>{doneActions}</SessionDone>

  return (
    <div>
      <Header st={st} />
      {error && <div className="mb-3"><Notice tone="error">{error}</Notice></div>}
      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-label={flipped ? 'Sembunyikan jawaban' : 'Tampilkan jawaban'}
        className="flex min-h-[22rem] w-full items-center justify-center rounded-card border border-navy/10 bg-white p-5 text-center shadow-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy"
      >
        {flipped ? <Back item={cur} /> : <Front item={cur} />}
      </button>
      {!flipped ? (
        <p className="mt-4 text-center text-sm text-navy/60">Ketuk kartu untuk membalik</p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Button variant="soft" onClick={() => respond(false)}><X className="h-4 w-4" /> Belum ingat</Button>
          <Button variant="success" onClick={() => respond(true)}><Check className="h-4 w-4" /> Ingat</Button>
        </div>
      )}
    </div>
  )
}

/** Kuis pilihan ganda kosakata. direction: 'jp2id' | 'id2jp' */
export function QuizSession({ items, pool, direction, mode, dayId, onFinish, doneActions }) {
  const { st, xp, error, answer, done } = useSession({ items, itemType: 'vocabulary', mode, dayId })
  const [picked, setPicked] = useState(null)
  const finished = useRef(false)
  const cur = st.queue[0]
  // Soal dibuat ulang hanya ketika kartu di depan antrean berganti
  const q = useMemo(() => (cur ? makeChoiceQuestion(cur, pool, direction) : null), [cur?.id, st.misses, st.mastered]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (done && !finished.current) { finished.current = true; onFinish?.({ st, xp }) }
  }, [done, st, xp, onFinish])

  if (done) return <SessionDone st={st} xp={xp}>{doneActions}</SessionDone>

  const choose = (opt) => { if (picked === null) setPicked(opt) }
  const next = () => { const ok = picked === q.answer; setPicked(null); answer(ok) }

  return (
    <div>
      <Header st={st} />
      {error && <div className="mb-3"><Notice tone="error">{error}</Notice></div>}
      <Card className="mb-4 flex min-h-[10rem] flex-col items-center justify-center text-center">
        <p className={`${direction === 'jp2id' ? 'jp text-4xl font-bold' : 'text-2xl font-semibold'} break-words text-navy`}>{q.prompt}</p>
        {q.promptReading && picked !== null && <p className="jp mt-2 text-lg text-navy/60">{q.promptReading}</p>}
        <p className="mt-3 text-xs text-navy/50">{direction === 'jp2id' ? 'Pilih arti yang benar' : 'Pilih kosakata yang benar'}</p>
      </Card>
      <div className="space-y-2" role="group" aria-label="Pilihan jawaban">
        {q.options.map((opt) => {
          const isAns = opt === q.answer
          const state = picked === null ? '' : isAns ? 'border-success bg-success-soft' : picked === opt ? 'border-red-400 bg-red-50' : 'opacity-60'
          return (
            <button key={opt} type="button" onClick={() => choose(opt)} disabled={picked !== null}
              className={`flex w-full items-center justify-between rounded-xl border border-navy/15 bg-white px-4 py-3 text-left text-navy transition-colors hover:bg-navy-50 disabled:cursor-default ${direction === 'id2jp' ? 'jp text-lg font-semibold' : ''} ${state}`}>
              <span>{opt}</span>
              {picked !== null && isAns && <Check className="h-5 w-5 text-success" aria-label="Benar" />}
              {picked === opt && !isAns && <X className="h-5 w-5 text-red-500" aria-label="Salah" />}
            </button>
          )
        })}
      </div>
      {picked !== null && (
        <div className="mt-4 space-y-3">
          <Notice tone={picked === q.answer ? 'success' : 'error'}>
            {picked === q.answer ? 'Benar!' : <>Jawaban yang benar: <strong className="jp">{q.answer}</strong>. Kartu ini akan muncul lagi.</>}
          </Notice>
          <Button className="w-full" onClick={next}>Lanjut</Button>
        </div>
      )}
    </div>
  )
}

export function ReviewLink({ children = 'Ke Daily Review' }) {
  return <Link to="/review" className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-3 text-sm font-semibold text-white"><RotateCcw className="h-4 w-4" />{children}</Link>
}
