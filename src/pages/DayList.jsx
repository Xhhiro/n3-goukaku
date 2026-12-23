import { Link } from 'react-router-dom'
import { Check, ChevronRight, Lock, RotateCcw } from 'lucide-react'
import { useDays } from '../hooks/useDays'
import { Card, Notice, Spinner } from '../components/ui'

export default function DayList({ part, title, basePath, unit, showWrongReview = false }) {
  const { loading, error, days, dueCount, wrongCount } = useDays(part)
  if (loading) return <Spinner />

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy">{title}</h1>
      {error && <Notice tone="error">{error}</Notice>}
      {dueCount > 0 && (
        <Link to="/review" className="flex items-center gap-3 rounded-card bg-sky-soft p-4 text-navy">
          <RotateCcw className="h-5 w-5" aria-hidden="true" />
          <span className="flex-1 text-sm"><strong>{dueCount} item</strong> menunggu review. Selesaikan sebelum membuka materi baru.</span>
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </Link>
      )}
      {showWrongReview && wrongCount > 0 && (
        <Link to={`${basePath}/salah`} className="flex items-center gap-3 rounded-card border border-navy/10 bg-white p-4 text-navy">
          <span className="flex-1 text-sm font-semibold">Review kosakata yang salah ({wrongCount})</span>
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </Link>
      )}
      {!error && days.length === 0 && (
        <Card><p className="text-navy/70">Belum ada materi {title} yang dipublikasikan oleh admin.</p></Card>
      )}
      <ul className="space-y-2">
        {days.map((d) => {
          const Inner = (
            <Card className={`flex items-center gap-3 p-4 ${d.locked ? 'opacity-60' : 'hover:bg-navy-50'}`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-sm font-bold tabular-nums text-navy">{d.dayNumber}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-navy">Hari {d.dayNumber}{d.week && <span className="font-normal text-navy/60"> · Minggu {d.week}</span>}</p>
                <p className="text-sm text-navy/60">{d.count} {unit}</p>
              </div>
              {d.locked ? <Lock className="h-5 w-5 text-navy/40" aria-label="Terkunci" />
                : d.partDone ? <Check className="h-5 w-5 text-success" aria-label="Selesai" />
                : <ChevronRight className="h-5 w-5 text-navy/40" aria-hidden="true" />}
            </Card>
          )
          return <li key={d.id}>{d.locked ? Inner : <Link to={`${basePath}/${d.id}`}>{Inner}</Link>}</li>
        })}
      </ul>
    </div>
  )
}
