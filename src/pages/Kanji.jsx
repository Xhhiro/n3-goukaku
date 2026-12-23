import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useDays } from '../hooks/useDays'
import { FlashcardSession } from '../components/sessions'
import { Notice, Spinner } from '../components/ui'
import DayList from './DayList'
import StudyGate from './StudyGate'

export function KanjiList() {
  return <DayList part="kanji" title="Kanji" basePath="/kanji" unit="kanji" />
}

export function KanjiDay() {
  const { dayId } = useParams()
  const { refreshProfile } = useAuth()
  const { loading, days, dueCount } = useDays('kanji')
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [completion, setCompletion] = useState(null)

  useEffect(() => {
    supabase.from('study_day_kanji').select('position,kanji(*)').eq('study_day_id', dayId).order('position')
      .then(({ data, error }) => {
        if (error) setError('Kartu kanji belum dapat dimuat.')
        else setItems(data.map((r) => r.kanji).filter(Boolean))
      })
  }, [dayId])

  const onFinish = useCallback(async () => {
    const { data, error } = await supabase.rpc('complete_day_part', { p_study_day_id: dayId, p_part: 'kanji' })
    if (error) setError('Progres belum tersimpan. Coba selesaikan sesi lagi.')
    else setCompletion(data)
    refreshProfile()
  }, [dayId, refreshProfile])

  return (
    <StudyGate days={days} loading={loading} dayId={dayId} dueCount={dueCount} backTo="/kanji">
      {(day) => (
        <div>
          <h1 className="mb-4 text-xl font-bold text-navy">Kanji · Hari {day.dayNumber}</h1>
          {error && <div className="mb-3"><Notice tone="error">{error}</Notice></div>}
          {!items ? <Spinner /> : items.length === 0 ? <Notice>Tidak ada kanji pada hari ini.</Notice> : (
            <FlashcardSession
              items={items} itemType="kanji" mode="flashcard" dayId={dayId} onFinish={onFinish}
              doneActions={
                <div className="space-y-3">
                  {completion?.day_completed && <Notice tone="success">Hari {day.dayNumber} selesai. Hari berikutnya terbuka.</Notice>}
                  {completion && !completion.day_completed && <Notice>Bagian Kanji selesai. Lanjutkan ke Kotoba untuk menuntaskan hari ini.</Notice>}
                  <div className="flex gap-2">
                    <Link to="/kanji" className="flex-1 rounded-xl bg-navy-50 px-4 py-3 text-center text-sm font-semibold text-navy">Daftar hari</Link>
                    <Link to="/kotoba" className="flex-1 rounded-xl bg-navy px-4 py-3 text-center text-sm font-semibold text-white">Ke Kotoba</Link>
                  </div>
                </div>
              }
            />
          )}
        </div>
      )}
    </StudyGate>
  )
}
