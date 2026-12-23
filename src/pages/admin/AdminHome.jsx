import { Link } from 'react-router-dom'
import { FileCheck2, Users } from 'lucide-react'
import { Card } from '../../components/ui'

const tiles = [
  { to: '/admin/students', icon: Users, title: 'Murid', desc: 'Buat akun, aktifkan/nonaktifkan, lihat XP dan streak.' },
  { to: '/admin/content', icon: FileCheck2, title: 'Materi', desc: 'Periksa hasil ekstraksi PDF, perbaiki, lalu publikasikan per hari.' },
]

export default function AdminHome() {
  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold text-navy">Admin</h1>
      <div className="grid gap-3 sm:grid-cols-2">
        {tiles.map(({ to, icon: Icon, title, desc }) => (
          <Link key={to} to={to}>
            <Card className="h-full transition-colors hover:bg-navy-50">
              <Icon className="mb-3 h-6 w-6 text-navy" aria-hidden="true" />
              <p className="font-semibold text-navy">{title}</p>
              <p className="mt-1 text-sm text-navy/70">{desc}</p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}
