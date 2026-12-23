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
      // Rencana belajar yang sudah dipublikasikan admin
      const { data: plan, error: planErr } = await supabase
        .from('study_plans').select('id,name').eq('status', 'published')
        .order('created_at', { ascending: true }).limit(1).maybeSingle()
      if (planErr) throw planErr

      const nowIso = new Date().toISOString()
      const { count: dueCount, error: dueErr } = await supabase
        .from('daily_reviews').select('*', { count: 'exact', head: true })
        .eq('user_id', userId).lte('due_at', nowIso)
      if (dueErr) throw dueErr

      if (!plan) {
        setState({ loading: false, error: '', data: { plan: null, days: [], completed: 0, today: null, dueCount: dueCount ?? 0 } })
        return
      }

      const [{ data: days, error: daysErr }, { data: progress, error: progErr }] = await Promise.all([
        supabase.from('study_days')
          .select('id,day_number,day_in_week,day_type,title,study_weeks(week_number,title)')
          .eq('plan_id', plan.id).eq('status', 'published').order('day_number'),
        supabase.from('student_progress').select('study_day_id,completed_at').eq('user_id', userId),
      ])
      if (daysErr) throw daysErr
      if (progErr) throw progErr

      const doneIds = new Set((progress ?? []).filter((p) => p.completed_at).map((p) => p.study_day_id))
      const completed = days.filter((d) => doneIds.has(d.id)).length
      const todayDay = days.find((d) => !doneIds.has(d.id)) ?? null

      let today = null
      if (todayDay) {
        const [kanji, kotoba, bunpou] = await Promise.all([
          count('study_day_kanji', 'study_day_id', todayDay.id),
          count('study_day_vocabulary', 'study_day_id', todayDay.id),
          count('study_day_grammar', 'study_day_id', todayDay.id),
        ])
        today = { ...todayDay, counts: { kanji, kotoba, bunpou } }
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
