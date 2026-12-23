import { Link } from 'react-router-dom'
import { BookOpen, CalendarDays, Check, Flame, Languages, PenSquare, RefreshCw, Sparkles } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useDashboard } from '../hooks/useDashboard'
import { effectiveStreak } from '../lib/dates'
import { Card, Notice, Spinner } from '../components/ui'

function Stat({ icon: Icon, label, value, tone = 'text-navy' }) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <Icon className={`h-5 w-5 shrink-0 ${tone}`} aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-xs text-navy/60">{label}</p>
        <p className="truncate text-lg font-bold tabular-nums text-navy">{value}</p>
      </div>
    </Card>
  )
}

function MaterialChip({ label, n }) {
  return (
    <div className="flex-1 rounded-xl bg-white/10 px-3 py-2 text-center">
      <p className="text-xl font-bold tabular-nums">{n}</p>
      <p className="text-xs text-white/70">{label}</p>
    </div>
  )
}

function TodayCard({ today, dueCount, hasPlan, allDone }) {
  if (!hasPlan) {
    return (
      <Card className="bg-sky-soft">
        <p className="font-semibold text-navy">Materi belum tersedia</p>
        <p className="mt-1 text-sm text-navy/70">Admin belum mempublikasikan rencana belajar. Kamu akan melihat materi hari ini di sini setelah dipublikasikan.</p>
      </Card>
    )
  }
  if (allDone) {
    return (
      <Card className="bg-success-soft">
        <p className="flex items-center gap-2 font-semibold text-success"><Check className="h-5 w-5" /> Semua hari sudah selesai</p>
        <p className="mt-1 text-sm text-navy/70">Lanjutkan dengan Daily Review agar ingatanmu tetap terjaga.</p>
      </Card>
    )
  }
  const week = today.study_weeks
  return (
    <section aria-labelledby="today-heading" className="rounded-card bg-navy p-5 text-white">
      <p id="today-heading" className="text-sm text-white/70">Belajar hari ini</p>
      <div className="mt-1 flex items-baseline gap-3">
        <p className="text-5xl font-bold tabular-nums">Hari {today.day_number}</p>
        {week && <p className="text-sm text-white/70">Minggu {week.week_number}</p>}
      </div>
      {today.title && today.title !== `Hari ${today.day_number}` && <p className="jp mt-1 text-white/90">{today.title}</p>}
      <div className="mt-4 flex gap-2">
        <MaterialChip label="Kanji" n={today.counts.kanji} />
        <MaterialChip label="Kotoba" n={today.counts.kotoba} />
        <MaterialChip label="Bunpou" n={today.counts.bunpou} />
      </div>
      {dueCount > 0 && (
        <p className="mt-4 rounded-xl bg-white/10 px-3 py-2 text-sm">
          Ada {dueCount} item review yang menunggu. Selesaikan dulu sebelum materi baru.
        </p>
      )}
    </section>
  )
}

const actions = [
  { to: '/kanji', label: 'Kanji', icon: Languages },
  { to: '/kotoba', label: 'Kotoba', icon: BookOpen },
  { to: '/bunpou', label: 'Bunpou', icon: PenSquare },
  { to: '/review', label: 'Daily Review', icon: RefreshCw },
]

export default function Dashboard() {
  const { profile } = useAuth()
  const { loading, error, data } = useDashboard()
  const firstName = (profile?.full_name || '').split(' ')[0] || 'teman'

  if (loading) return <Spinner />

  const total = data?.days.length ?? 0
  const pct = total ? Math.round((data.completed / total) * 100) : 0

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-navy">Halo, {firstName}</h1>
        <p className="text-sm text-navy/60">Lanjutkan perjalananmu menuju N3.</p>
      </header>

      {error && <Notice tone="error">{error}</Notice>}

      {data && (
        <>
          <TodayCard today={data.today} dueCount={data.dueCount} hasPlan={!!data.plan} allDone={!!data.plan && !data.today} />

          <Card>
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-semibold text-navy">Progres keseluruhan</span>
              <span className="tabular-nums text-navy/70">{data.completed}/{total} hari · {pct}%</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-navy-50" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progres keseluruhan">
              <div className="h-full rounded-full bg-success transition-all" style={{ width: `${pct}%` }} />
            </div>
          </Card>
        </>
      )}

      <div className="grid grid-cols-3 gap-3">
        <Link to="/minggu" className="contents"><Stat icon={CalendarDays} label="Minggu ini" value={data?.today?.study_weeks ? `Minggu ${data.today.study_weeks.week_number}` : '–'} tone="text-sky" /></Link>
        <Stat icon={Flame} label="Streak" value={`${effectiveStreak(profile)} hari`} tone="text-orange-500" />
        <Stat icon={Sparkles} label={`Total XP · Lv ${profile?.level ?? 1}`} value={profile?.xp_total ?? 0} tone="text-success" />
      </div>

      <nav aria-label="Pintasan belajar" className="grid grid-cols-2 gap-3">
        {actions.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className="relative flex items-center gap-3 rounded-card border border-navy/10 bg-white p-4 font-semibold text-navy transition-colors hover:bg-navy-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy">
            <span className="rounded-xl bg-sky-soft p-2"><Icon className="h-5 w-5" aria-hidden="true" /></span>
            {label}
            {to === '/review' && data?.dueCount > 0 && (
              <span className="absolute right-3 top-3 rounded-full bg-success px-2 py-0.5 text-xs font-bold text-white">{data.dueCount}</span>
            )}
          </Link>
        ))}
      </nav>
    </div>
  )
}
