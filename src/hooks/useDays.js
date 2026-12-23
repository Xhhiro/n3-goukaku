
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

/** Hari belajar + progres murid + status kunci */
export function useDays(part) {
  const { session } = useAuth()
  const userId = session?.user?.id

  const [state, setState] = useState({
    loading: true,
    error: '',
    days: [],
    dueCount: 0,
    wrongCount: 0
  })

  const load = useCallback(async () => {
    if (!userId) return

    setState((s) => ({
      ...s,
      loading: true,
      error: ''
    }))

    try {
      const { data: plan, error: planErr } = await supabase
        .from('study_plans')
        .select('id')
        .eq('jlpt_level', 'N3')
        .limit(1)
        .maybeSingle()

      if (planErr) throw planErr
      if (!plan) throw new Error('Study plan N3 tidak ditemukan.')

      const [
        { data: daysData, error: daysErr },
        { data: progress, error: progressErr }
      ] = await Promise.all([
        supabase
          .from('study_days')
          .select(`
            id,
            day_number,
            title,
            is_review_day,
            study_day_kanji(count),
            study_day_vocabulary(count),
            study_day_grammar(count)
          `)
          .eq('study_plan_id', plan.id)
          .order('day_number', { ascending: true }),

        supabase
          .from('user_day_progress')
          .select(`
            study_day_id,
            kanji_completed,
            vocabulary_completed,
            grammar_completed,
            completed_at
          `)
          .eq('user_id', userId)
      ])

      if (daysErr) throw daysErr
      if (progressErr) throw progressErr

      const allDays = daysData ?? []
      const allProgress = progress ?? []

      const prog = new Map(
        allProgress.map((x) => [x.study_day_id, x])
      )

      // Hari pertama yang belum selesai
      const firstOpen = allDays.find(
        (x) => !prog.get(x.id)?.completed_at
      )?.day_number ?? Infinity

      // Tampilkan seluruh Day 1–60
      const days = allDays.map((x) => {
        const pr = prog.get(x.id)

        const count = (
          part === 'kanji'
            ? x.study_day_kanji
            : part === 'kotoba'
              ? x.study_day_vocabulary
              : x.study_day_grammar
        )?.[0]?.count ?? 0

        return {
          id: x.id,
          dayNumber: x.day_number,
          title: x.title,
          week: null,
          count,
          isReviewDay: x.is_review_day,
          hasContent: count > 0,
          started: !!pr,
          dayDone: !!pr?.completed_at,

          partDone:
            part === 'kanji'
              ? !!pr?.kanji_completed
              : part === 'kotoba'
                ? !!pr?.vocabulary_completed
                : !!pr?.grammar_completed,

          locked: x.day_number > firstOpen
        }
      })

      setState({
        loading: false,
        error: '',
        days,
        dueCount: 0,
        wrongCount: 0
      })

    } catch (e) {
      console.error('useDays error:', e)

      setState((s) => ({
        ...s,
        loading: false,
        error: 'Daftar materi gagal dimuat.'
      }))
    }
  }, [userId, part])

  useEffect(() => {
    load()
  }, [load])

  return {
    ...state,
    reload: load
  }
}


    } catch (e) {
      console.error('useDays error:', e)

      setState((s) => ({
        ...s,
        loading: false,
        error: 'Daftar hari belum dapat dimuat.'
      }))
    }
  }, [userId, part])

  useEffect(() => {
    load()
  }, [load])

  return {
    ...state,
    reload: load
  }
}
