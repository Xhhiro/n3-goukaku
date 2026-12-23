import { Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, Spinner } from '../components/ui'
import { ReviewLink } from '../components/sessions'

/** Memuat status hari dan menolak: hari terkunci, atau materi baru saat review masih tertunda. */
export default function StudyGate({ days, loading, dayId, dueCount, backTo, children }) {
  if (loading) return <Spinner />
  const day = days.find((d) => d.id === dayId)
  if (!day) {
    return <Card><p className="text-navy/80">Hari ini tidak tersedia atau belum dipublikasikan.</p><Link to={backTo} className="mt-3 inline-block text-sm font-semibold text-navy underline">Kembali</Link></Card>
  }
  if (day.locked) {
    return <Card className="space-y-2"><Lock className="h-6 w-6 text-navy/50" /><p className="font-semibold text-navy">Hari {day.dayNumber} masih terkunci</p><p className="text-sm text-navy/70">Selesaikan hari sebelumnya terlebih dahulu.</p></Card>
  }
  if (!day.started && dueCount > 0) {
    return (
      <Card className="space-y-3">
        <p className="font-semibold text-navy">Selesaikan review dulu</p>
        <p className="text-sm text-navy/70">Ada {dueCount} item yang harus kamu review sebelum membuka materi baru.</p>
        <ReviewLink />
      </Card>
    )
  }
  return children(day)
}
