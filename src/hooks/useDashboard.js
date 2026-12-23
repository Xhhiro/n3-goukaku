import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

const count = async (table, column, value) => {
  const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true }).eq(column, value)
  if (error) throw error
  return count ?? 0
}

export function useDashboard() {
  const { session } = useAuth()
  const userId = session?.user?.id
  const [state, setState] = useState({ loading: true, error: '', data: null })

  const load = useCallback(async () => {
    if (!userId) return
    try {
     // Rencana belajar yang tersedia
const { data: plan, error: planErr } = await supabase
  .from('study_plans')
  .select('id, name')
  .order('created_at', { ascending: true })
  .limit(1)
  .maybeSingle()

if (planErr) throw planErr

const nowIso = new Date().toISOString()

// Menghitung review yang sudah waktunya
const { count: dueCount, error: dueErr } = await supabase
  .from('daily_reviews')
  .select('*', { count: 'exact', head: true })
  .eq('user_id', userId)
  .lte('due_at', nowIso)

// Jika tabel daily_reviews belum tersedia,
// sementara gunakan jumlah 0.
const safeDueCount = dueErr ? 0 : (dueCount ?? 0)

if (!plan) {
  setState({
    loading: false,
    error: '',
    data: {
      plan: null,
      days: [],
      completed: 0,
      today: null,
      dueCount: safeDueCount
    }
  })
  return
}

// Ambil daftar hari belajar
const [
  { data: days, error: daysErr },
  { data: progress, error: progErr }
] = await Promise.all([
  supabase
    .from('study_days')
    .select(`
      id,
      day_number,
      title,
      description,
      study_day_kanji(count),
      study_day_vocabulary(count),
      study_day_grammar(count)
    `)
    .eq('study_plan_id', plan.id)
    .order('day_number', { ascending: true }),

  supabase
    .from('user_day_progress')
    .select('study_day_id, completed_at')
    .eq('user_id', userId)
])

if (daysErr) throw daysErr
if (progErr) throw progErr

const doneIds = new Set(
  (progress ?? [])
    .filter((p) => p.completed_at)
    .map((p) => p.study_day_id)
)

const completed = (days ?? []).filter(
  (d) => doneIds.has(d.id)
).length

const todayDay = (days ?? []).find(
  (d) => !doneIds.has(d.id)
) ?? null

let today = null

if (todayDay) {
  const [kanji, kotoba, bunpou] = await Promise.all([
    count('study_day_kanji', 'study_day_id', todayDay.id),
    count('study_day_vocabulary', 'study_day_id', todayDay.id),
    count('study_day_grammar', 'study_day_id', todayDay.id),
  ])

  today = {
    ...todayDay,
    counts: { kanji, kotoba, bunpou }
  }
}
      setState({ loading: false, error: '', data: { plan, days, completed, today, dueCount: dueCount ?? 0 } })
    } catch (e) {
      setState({ loading: false, error: 'Data belajar belum dapat dimuat. Coba muat ulang halaman.', data: null })
      console.error(e)
    }
  }, [userId])

  useEffect(() => { load() }, [load])
  return { ...state, reload: load }
}
