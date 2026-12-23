import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Lock } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { shuffle } from '../lib/session'
import { QuizSession } from '../components/sessions'
import { Button, Card, Notice, Spinner } from '../components/ui'

const TEST_SIZE = 15

export default function Week() {
  const { session, refreshProfile } = useAuth()
  const userId = session.user.id
  const [weeks, setWeeks] = useState(null)
  const [error, setError] = useState('')
  const [test, setTest] = useState(null)        // { week, items }
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [d, p] = await Promise.all([
      supabase.from('study_days').select('id,day_number,study_weeks(week_number)').eq('status', 'published').order('day_number'),
      supabase.from('student_progress').select('study_day_id,completed_at').eq('user_id', userId),
    ])
    if (d.error || p.error) return setError('Data minggu belum dapat dimuat.')
    const done = new Set(p.data.filter((x) => x.completed_at).map((x) => x.study_day_id))
    const map = new Map()
    for (const day of d.data) {
      const w = day.study_weeks?.week_number
      if (!w) continue
      if (!map.has(w)) map.set(w, { week: w, days: [] })
      map.get(w).days.push({ id: day.id, n: day.day_number, done: done.has(day.id) })
    }
    setWeeks([...map.values()].sort((a, b) => a.week - b.week))
  }, [userId])
  useEffect(() => { load() }, [load])

  async function startTest(w) {
    setBusy(true); setError('')
    const { data, error } = await supabase.from('study_day_vocabulary').select('vocabulary(*)').in('study_day_id', w.days.map((d) => d.id))
    setBusy(false)
    const pool = (data ?? []).map((r) => r.vocabulary).filter(Boolean)
    if (error || pool.length < 4) return setError('Kosakata minggu ini belum cukup untuk membuat tes.')
    setTest({ week: w.week, pool, items: shuffle(pool).slice(0, TEST_SIZE) })
  }

  if (test) {
    return (
      <div>
        <h1 className="mb-4 text-xl font-bold text-navy">Tes mingguan · Minggu {test.week}</h1>
        <QuizSession items={test.items} pool={test.pool} direction="jp2id" mode="weekly_test" onFinish={refreshProfile}
          doneActions={<Button className="w-full" onClick={() => { setTest(null); load() }}>Selesai</Button>} />
      </div>
    )
  }

  if (!weeks && !error) return <Spinner />
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy">Minggu belajar</h1>
      {error && <Notice tone="error">{error}</Notice>}
      {weeks?.length === 0 && <Card><p className="text-navy/70">Belum ada minggu yang dipublikasikan.</p></Card>}
      {weeks?.map((w) => {
        const done = w.days.filter((d) => d.done).length
        const complete = done === w.days.length
        return (
          <Card key={w.week} className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-navy">Minggu {w.week}</p>
              <span className="text-sm tabular-nums text-navy/60">{done}/{w.days.length} hari</span>
            </div>
            <div className="flex gap-1.5" aria-label={`Hari selesai ${done} dari ${w.days.length}`}>
              {w.days.map((d) => <span key={d.id} className={`h-2 flex-1 rounded-full ${d.done ? 'bg-success' : 'bg-navy-50'}`} title={`Hari ${d.n}`} />)}
            </div>
            <div className="flex gap-2">
              <Link to="/review" className="flex-1 rounded-xl bg-navy-50 px-4 py-2.5 text-center text-sm font-semibold text-navy">Weekly review</Link>
              <Button variant={complete ? 'success' : 'soft'} className="flex-1 py-2.5" disabled={!complete || busy} onClick={() => startTest(w)}>
                {complete ? <><Check className="h-4 w-4" /> Tes mingguan</> : <><Lock className="h-4 w-4" /> Tes mingguan</>}
              </Button>
            </div>
          </Card>
        )
      })}
      <p className="text-xs text-navy/50">Tes mingguan dibuat dari kosakata hari-hari pada minggu itu. Sumber PDF tidak memuat soal tes.</p>
    </div>
  )
}
