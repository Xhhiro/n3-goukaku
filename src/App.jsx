import { Navigate, Route, Routes } from 'react-router-dom'
import { isSupabaseConfigured } from './lib/supabase'
import { RequireAdmin, RequireAuth } from './components/ProtectedRoute'
import AppShell from './components/AppShell'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import { KanjiList, KanjiDay } from './pages/Kanji'
import { KotobaList, KotobaDay, KotobaWrong } from './pages/Kotoba'
import Review from './pages/Review'
import { BunpouList, BunpouDay } from './pages/Bunpou'
import Week from './pages/Week'
import AdminContent from './pages/admin/AdminContent'
import Leaderboard from './pages/Leaderboard'
import AdminHome from './pages/admin/AdminHome'
import AdminStudents from './pages/admin/AdminStudents'

function MissingEnv() {
  return (
    <div className="mx-auto max-w-md p-6">
      <h1 className="mb-2 text-xl font-bold text-navy">Konfigurasi belum lengkap</h1>
      <p className="text-sm text-navy/80">
        Isi <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code> di <code>.env.local</code>{' '}
        (lokal) atau Environment Variables Vercel, lalu jalankan ulang.
      </p>
    </div>
  )
}

export default function App() {
  if (!isSupabaseConfigured) return <MissingEnv />

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<Dashboard />} />
          <Route path="kanji" element={<KanjiList />} />
          <Route path="kanji/:dayId" element={<KanjiDay />} />
          <Route path="kotoba" element={<KotobaList />} />
          <Route path="kotoba/salah" element={<KotobaWrong />} />
          <Route path="kotoba/:dayId" element={<KotobaDay />} />
          <Route path="bunpou" element={<BunpouList />} />
          <Route path="bunpou/:dayId" element={<BunpouDay />} />
          <Route path="minggu" element={<Week />} />
          <Route path="review" element={<Review />} />
          <Route path="leaderboard" element={<Leaderboard />} />
          <Route element={<RequireAdmin />}>
            <Route path="admin" element={<AdminHome />} />
            <Route path="admin/students" element={<AdminStudents />} />
            <Route path="admin/content" element={<AdminContent />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
