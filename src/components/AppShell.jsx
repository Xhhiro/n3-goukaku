import { NavLink, Outlet } from 'react-router-dom'
import { BookOpen, CalendarDays, Home, Languages, LogOut, PenSquare, RefreshCw, Shield, Trophy } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const studentNav = [
  { to: '/', label: 'Beranda', icon: Home, end: true },
  { to: '/kanji', label: 'Kanji', icon: Languages },
  { to: '/kotoba', label: 'Kotoba', icon: BookOpen },
  { to: '/bunpou', label: 'Bunpou', icon: PenSquare },
  { to: '/review', label: 'Review', icon: RefreshCw },
]

function NavItem({ to, label, icon: Icon, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex flex-1 flex-col items-center gap-1 rounded-xl px-2 py-2 text-xs font-medium transition-colors md:flex-none md:flex-row md:gap-3 md:px-4 md:py-3 md:text-sm ${
          isActive ? 'bg-navy text-white' : 'text-navy/70 hover:bg-navy-50'
        }`
      }
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
      <span>{label}</span>
    </NavLink>
  )
}

export default function AppShell() {
  const { profile, isAdmin, signOut } = useAuth()
  const items = [
    ...studentNav,
    { to: '/minggu', label: 'Minggu', icon: CalendarDays },
    { to: '/leaderboard', label: 'Peringkat', icon: Trophy },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', icon: Shield }] : []),
  ]

  return (
    <div className="min-h-screen bg-paper md:flex">
      {/* Sidebar (tablet/desktop) */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-navy/10 bg-white p-4 md:flex">
        <div className="mb-6 px-2 pt-2">
          <p className="font-jp text-xl font-bold text-navy">N3 合格</p>
          <p className="text-xs text-navy/60">N3 GOUKAKU</p>
        </div>
        <nav className="flex flex-1 flex-col gap-1" aria-label="Navigasi utama">
          {items.map((i) => <NavItem key={i.to} {...i} />)}
        </nav>
        <div className="border-t border-navy/10 pt-3">
          <p className="truncate px-2 text-sm font-semibold text-navy">{profile?.full_name || profile?.email}</p>
          <button onClick={signOut} className="mt-2 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-navy/70 hover:bg-navy-50">
            <LogOut className="h-4 w-4" aria-hidden="true" /> Keluar
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-navy/10 bg-white px-4 py-3 md:hidden">
          <p className="font-jp text-lg font-bold text-navy">N3 合格</p>
          <div className="flex items-center gap-1">
            <NavLink to="/minggu" aria-label="Minggu" className="rounded-xl p-2 text-navy/70 hover:bg-navy-50">
              <CalendarDays className="h-5 w-5" />
            </NavLink>
            <NavLink to="/leaderboard" aria-label="Peringkat" className="rounded-xl p-2 text-navy/70 hover:bg-navy-50">
              <Trophy className="h-5 w-5" />
            </NavLink>
            {isAdmin && (
              <NavLink to="/admin" aria-label="Admin" className="rounded-xl p-2 text-navy/70 hover:bg-navy-50">
                <Shield className="h-5 w-5" />
              </NavLink>
            )}
            <button onClick={signOut} aria-label="Keluar" className="rounded-xl p-2 text-navy/70 hover:bg-navy-50">
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-28 pt-5 md:px-8 md:pb-10 md:pt-8">
          <Outlet />
        </main>

        {/* Bottom nav (mobile) */}
        <nav
          aria-label="Navigasi utama"
          className="fixed inset-x-0 bottom-0 z-20 flex gap-1 border-t border-navy/10 bg-white px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 md:hidden"
        >
          {studentNav.map((i) => <NavItem key={i.to} {...i} />)}
        </nav>
      </div>
    </div>
  )
}
