
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

const count = async (table, column, value) => {
  const { count, error } = await supabase
    .from(table)
    .select('*', { count: 'exact', head: true })
    .eq(column, value)

  if (error) throw error
  return count ?? 0
}

export function useDashboard() {
  const { session } = useAuth()
  const userId = session?.user?.id

  const [state, setState] = useState({
    loading: true,
    error: '',
    data: null
  })

  const load = useCallback(async () => {
    if (!userId) return

    setState((s) => ({ ...s, loading: true, error: '' }))

    try {
      // Ambil rencana belajar
      const { data: plan, error: planErr } = await supabase
        .from('study_plans')
        .select('id, name')
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle()

      if (planErr) throw planErr

      // Review sementara dinonaktifkan
      // karena tabel daily_reviews belum tersedia.
      const safeDueCount = 0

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

      // Ambil daftar hari dan progres pengguna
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

      // Menghitung hari yang sudah selesai
      const doneIds = new Set(
        (progress ?? [])
          .filter((p) => p.completed_at)
          .map((p) => p.study_day_id)
      )

      const completed = (days ?? []).filter(
        (d) => doneIds.has(d.id)
      ).length

      // Menentukan hari belajar berikutnya
      const todayDay = (days ?? []).find(
        (d) => !doneIds.has(d.id)
      ) ?? null

      let today = null

      if (todayDay) {
        const [kanji, kotoba, bunpou] = await Promise.all([
          count('study_day_kanji', 'study_day_id', todayDay.id),
          count('study_day_vocabulary', 'study_day_id', todayDay.id),
          count('study_day_grammar', 'study_day_id', todayDay.id)
        ])

        today = {
          ...todayDay,
          counts: {
            kanji,
            kotoba,
            bunpou
          }
        }
      }

      setState({
        loading: false,
        error: '',
        data: {
          plan,
          days: days ?? [],
          completed,
          today,
          dueCount: safeDueCount
        }
      })

    } catch (e) {
      console.error('Dashboard error:', e)

      setState({
        loading: false,
        error: 'Data belajar belum dapat dimuat. Coba muat ulang halaman.',
        data: null
      })
    }
  }, [userId])

  useEffect(() => {
    load()
  }, [load])

  return {
    ...state,
    reload: load
  }
}
