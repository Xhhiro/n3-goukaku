import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BookOpen, ListChecks, Type } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useDays } from '../hooks/useDays'
import { FlashcardSession, QuizSession } from '../components/sessions'
import { Card, Notice, Spinner } from '../components/ui'
import DayList from './DayList'
import StudyGate from './StudyGate'

export function KotobaList() {
  return <DayList part="kotoba" title="Kotoba" basePath="/kotoba" unit="kosakata & frasa" showWrongReview />
}

const MODES = [
  { id: 'flashcard', icon: BookOpen, title: 'Flashcard', desc: 'Balik kartu, tandai ingat atau belum.' },
  { id: 'tebak', icon: Type, title: 'Tebak arti', desc: 'Lihat kata Jepang, pilih artinya.' },
  { id: 'pilih', icon: ListChecks, title: 'Pilih kosakata', desc: 'Lihat arti, pilih kosakata yang benar.' },
]

export function KotobaDay() {
  const { dayId } = useParams()
  const { refreshProfile } = useAuth()
  const { loading, days, dueCount } = useDays('kotoba')
  const [items, setItems] = useState(null)
  const [mode, setMode] = useState(null)
  const [error, setError] = useState('')
  const [completion, setCompletion] = useState(null)

  useEffect(() => {
    supabase.from('study_day_vocabulary').select('position,vocabulary(*)').eq('study_day_id', dayId).order('position')
      .then(({ data, error }) => {
        if (error) setError('Kosakata belum dapat dimuat.')
        else setItems(data.map((r) => r.vocabulary).filter(Boolean))
      })
  }, [dayId])

  const onFinish = useCallback(async () => {
    const { data, error } = await supabase.rpc('complete_day_part', { p_study_day_id: dayId, p_part: 'kotoba' })
    if (error) setError('Progres belum tersimpan. Coba selesaikan sesi lagi.')
    else setCompletion(data)
    refreshProfile()
  }, [dayId, refreshProfile])

  const doneActions = (
    <div className="space-y-3">
      {completion?.day_completed && <Notice tone="success">Hari selesai. Hari berikutnya terbuka.</Notice>}
      {completion && !completion.day_completed && <Notice>Bagian Kotoba selesai. Selesaikan juga Kanji hari ini.</Notice>}
      <div className="flex gap-2">
        <button onClick={() => { setMode(null); setCompletion(null) }} className="flex-1 rounded-xl bg-navy-50 px-4 py-3 text-sm font-semibold text-navy">Mode lain</button>
        <Link to="/kotoba" className="flex-1 rounded-xl bg-navy px-4 py-3 text-center text-sm font-semibold text-white">Daftar hari</Link>
      </div>
    </div>
  )

  return (
    <StudyGate days={days} loading={loading} dayId={dayId} dueCount={dueCount} backTo="/kotoba">
      {(day) => (
        <div>
          <h1 className="mb-4 text-xl font-bold text-navy">Kotoba · Hari {day.dayNumber}</h1>
          {error && <div className="mb-3"><Notice tone="error">{error}</Notice></div>}
          {!items ? <Spinner /> : items.length === 0 ? <Notice>Tidak ada kosakata pada hari ini.</Notice> : !mode ? (
            <div className="space-y-2">
              <p className="mb-2 text-sm text-navy/70">{items.length} kosakata & frasa. Pilih mode latihan:</p>
              {MODES.map(({ id, icon: Icon, title, desc }) => (
                <button key={id} onClick={() => setMode(id)} className="block w-full text-left">
                  <Card className="flex items-center gap-3 p-4 hover:bg-navy-50">
                    <span className="rounded-xl bg-sky-soft p-2"><Icon className="h-5 w-5 text-navy" aria-hidden="true" /></span>
                    <span><span className="block font-semibold text-navy">{title}</span><span className="text-sm text-navy/60">{desc}</span></span>
                  </Card>
                </button>
              ))}
            </div>
          ) : mode === 'flashcard' ? (
            <FlashcardSession items={items} itemType="vocabulary" mode="flashcard" dayId={dayId} onFinish={onFinish} doneActions={doneActions} />
          ) : (
            <QuizSession items={items} pool={items} direction={mode === 'tebak' ? 'jp2id' : 'id2jp'} mode={mode === 'tebak' ? 'tebak_arti' : 'pilih_kosakata'} dayId={dayId} onFinish={onFinish} doneActions={doneActions} />
          )}
        </div>
      )}
    </StudyGate>
  )
}

/** Review semua kosakata yang terakhir dijawab salah (lintas hari). */
export function KotobaWrong() {
  const { session } = useAuth()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    (async () => {
      const { data: rv, error: e1 } = await supabase.from('daily_reviews').select('item_id,source_study_day_id')
        .eq('user_id', session.user.id).eq('item_type', 'vocabulary').eq('last_result', 'wrong').limit(50)
      if (e1) return setError('Daftar kosakata salah belum dapat dimuat.')
      if (!rv.length) return setItems([])
      const { data, error: e2 } = await supabase.from('vocabulary').select('*').in('id', rv.map((r) => r.item_id))
      if (e2) return setError('Kosakata belum dapat dimuat.')
      setItems(data)
    })()
  }, [session.user.id])

  return (
    <div>
      <h1 className="mb-4 text-xl font-bold text-navy">Review kosakata yang salah</h1>
      {error && <Notice tone="error">{error}</Notice>}
      {!items && !error && <Spinner />}
      {items && items.length === 0 && <Card><p className="text-navy/70">Tidak ada kosakata salah. Bagus!</p></Card>}
      {items && items.length > 0 && (
        <FlashcardSession items={items} itemType="vocabulary" mode="review_salah"
          doneActions={<Link to="/kotoba" className="block rounded-xl bg-navy px-4 py-3 text-center text-sm font-semibold text-white">Kembali</Link>} />
      )}
    </div>
  )
}
