import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronDown, Gamepad2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useDays } from '../hooks/useDays'
import { buildQuestions } from '../lib/bunpou'
import { GameSession, ReplayButton } from '../components/bunpou'
import { GrammarPoint } from '../components/grammar'
import { Button, Card, Notice, Spinner } from '../components/ui'
import DayList from './DayList'
import StudyGate from './StudyGate'

export function BunpouList() {
  return <DayList part="bunpou" title="Bunpou" basePath="/bunpou" unit="poin tata bahasa" />
}

export function BunpouDay() {
  const { dayId } = useParams()
  const { refreshProfile } = useAuth()
  const { loading, days, dueCount } = useDays('bunpou')
  const [grammar, setGrammar] = useState(null)
  const [titles, setTitles] = useState([])
  const [open, setOpen] = useState(null)
  const [round, setRound] = useState(0)             // 0 = belajar; >0 = game ronde ke-n
  const [error, setError] = useState('')
  const [completion, setCompletion] = useState(null)

  useEffect(() => {
    (async () => {
      const [g, t] = await Promise.all([
        supabase.from('study_day_grammar').select('position,grammar(*)').eq('study_day_id', dayId).order('position'),
        supabase.from('grammar').select('pattern').eq('status', 'published'),
      ])
      if (g.error || t.error) return setError('Materi Bunpou belum dapat dimuat.')
      setGrammar(g.data.map((r) => r.grammar).filter(Boolean))
      setTitles([...new Set(t.data.map((x) => x.pattern).filter(Boolean))])
    })()
  }, [dayId])

  // Soal dibuat ulang tiap ronde (tipe & pengecoh diacak)
  const questions = useMemo(() => (round > 0 && grammar ? buildQuestions(grammar, titles) : []), [round, grammar, titles])

  const onFinish = useCallback(async () => {
    const { data, error } = await supabase.rpc('complete_day_part', { p_study_day_id: dayId, p_part: 'bunpou' })
    if (error) setError('Progres belum tersimpan. Coba selesaikan sesi lagi.')
    else setCompletion(data)
    refreshProfile()
  }, [dayId, refreshProfile])

  return (
    <StudyGate days={days} loading={loading} dayId={dayId} dueCount={dueCount} backTo="/bunpou">
      {(day) => (
        <div>
          <h1 className="mb-4 text-xl font-bold text-navy">Bunpou · Hari {day.dayNumber}</h1>
          {error && <div className="mb-3"><Notice tone="error">{error}</Notice></div>}
          {!grammar ? <Spinner /> : grammar.length === 0 ? <Notice>Tidak ada materi Bunpou pada hari ini.</Notice> : round === 0 ? (
            <div className="space-y-3">
              <p className="text-sm text-navy/70">Baca dulu {grammar.length} poin hari ini, lalu mainkan game untuk menyelesaikan bagian Bunpou.</p>
              {grammar.map((g) => (
                <Card key={g.id} className="p-0">
                  <button type="button" className="flex w-full items-center justify-between gap-3 p-4 text-left" aria-expanded={open === g.id} onClick={() => setOpen(open === g.id ? null : g.id)}>
                    <span><span className="jp block text-lg font-bold text-navy">{g.pattern}</span>{g.title && <span className="text-sm text-navy/60">{g.title}</span>}</span>
                    <ChevronDown className={`h-5 w-5 shrink-0 text-navy/50 transition-transform ${open === g.id ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>
                  {open === g.id && <div className="border-t border-navy/10 p-4"><GrammarPoint g={g} /></div>}
                </Card>
              ))}
              <Button variant="success" className="w-full" onClick={() => setRound(1)}><Gamepad2 className="h-5 w-5" /> Mulai game</Button>
            </div>
          ) : questions.length === 0 ? (
            <Notice>Belum ada soal yang bisa dibuat dari contoh hari ini.</Notice>
          ) : (
            <GameSession
              key={round} questions={questions} dayId={dayId} onFinish={onFinish}
              doneActions={
                <div className="space-y-3">
                  {completion?.day_completed && <Notice tone="success">Hari {day.dayNumber} selesai. Hari berikutnya terbuka.</Notice>}
                  {completion && !completion.day_completed && <Notice>Bagian Bunpou selesai. Selesaikan juga Kanji dan Kotoba hari ini.</Notice>}
                  <div className="flex gap-2">
                    <ReplayButton onClick={() => { setCompletion(null); setRound((r) => r + 1) }} />
                    <Link to="/bunpou" className="flex-1 rounded-xl bg-navy px-4 py-3 text-center text-sm font-semibold text-white">Daftar hari</Link>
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
