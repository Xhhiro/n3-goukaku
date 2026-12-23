import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

/** Hari terpublikasi + progres murid + status kunci. part: 'kanji' | 'kotoba' | 'bunpou' */
export function useDays(part) {
  const { session } = useAuth()
  const userId = session?.user?.id
  const [state, setState] = useState({ loading: true, error: '', days: [], dueCount: 0, wrongCount: 0 })

  const load = useCallback(async () => {
    if (!userId) return
    try {
      const [d, p, due, wrong] = await Promise.all([
        supabase.from('study_days')
          .select('id,day_number,title,study_weeks(week_number),study_day_kanji(count),study_day_vocabulary(count),study_day_grammar(count)')
          .eq('status', 'published').order('day_number'),
        supabase.from('student_progress').select('study_day_id,kanji_done,kotoba_done,grammar_done,completed_at').eq('user_id', userId),
        supabase.from('daily_reviews').select('*', { count: 'exact', head: true }).eq('user_id', userId).lte('due_at', new Date().toISOString()),
        supabase.from('daily_reviews').select('*', { count: 'exact', head: true }).eq('user_id', userId).eq('item_type', 'vocabulary').eq('last_result', 'wrong'),
      ])
      for (const r of [d, p, due, wrong]) if (r.error) throw r.error

      const prog = new Map(p.data.map((x) => [x.study_day_id, x]))
      const firstOpen = d.data.find((x) => !prog.get(x.id)?.completed_at)?.day_number ?? Infinity
      const days = d.data
        .map((x) => {
          const pr = prog.get(x.id)
          const count = (part === 'kanji' ? x.study_day_kanji : part === 'kotoba' ? x.study_day_vocabulary : x.study_day_grammar)?.[0]?.count ?? 0
          return {
            id: x.id, dayNumber: x.day_number, week: x.study_weeks?.week_number ?? null, count,
            started: !!pr, dayDone: !!pr?.completed_at,
            partDone: part === 'kanji' ? !!pr?.kanji_done : part === 'kotoba' ? !!pr?.kotoba_done : !!pr?.grammar_done,
            locked: x.day_number > firstOpen,
          }
        })
        .filter((x) => x.count > 0)
      setState({ loading: false, error: '', days, dueCount: due.count ?? 0, wrongCount: wrong.count ?? 0 })
    } catch (e) {
      console.error(e)
      setState((s) => ({ ...s, loading: false, error: 'Daftar hari belum dapat dimuat.' }))
    }
  }, [userId, part])

  useEffect(() => { load() }, [load])
  return { ...state, reload: load }
}
