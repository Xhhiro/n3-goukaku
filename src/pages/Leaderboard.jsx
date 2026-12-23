import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { Card, Notice, Spinner } from '../components/ui'

export default function Leaderboard() {
  const { session } = useAuth()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.rpc('get_leaderboard', { p_limit: 20 }).then(({ data, error }) => {
      if (error) setError('Peringkat belum dapat dimuat.')
      else setRows(data)
    })
  }, [])

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold text-navy">Peringkat</h1>
      {error && <Notice tone="error">{error}</Notice>}
      {!rows && !error && <Spinner />}
      {rows && rows.length === 0 && <Card><p className="text-navy/70">Belum ada murid yang mengumpulkan XP.</p></Card>}
      {rows && rows.length > 0 && (
        <Card className="divide-y divide-navy/10 p-0">
          {rows.map((r, i) => (
            <div key={r.user_id} className={`flex items-center gap-3 px-5 py-3 ${r.user_id === session.user.id ? 'bg-sky-soft' : ''}`}>
              <span className="w-6 text-right font-semibold tabular-nums text-navy/60">{i + 1}</span>
              <span className="flex-1 truncate font-medium text-navy">{r.full_name || 'Murid'}</span>
              <span className="text-xs text-navy/60">Lv {r.level}</span>
              <span className="w-16 text-right font-semibold tabular-nums text-navy">{r.xp_total} XP</span>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
