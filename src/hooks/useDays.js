```javascript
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

    setState((s) => ({ ...s, loading: true, error: '' }))

    try {
      const [d, p] = await Promise.all([
        supabase
          .from('study_days')
          .select(`
            id,
            day_number,
            title,
            study_day_kanji(count),
            study_day_vocabulary(count),
            study_day_grammar(count)
          `)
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

      if (d.error) throw d.error
      if (p.error) throw p.error

      const prog = new Map(
        (p.data ?? []).map((x) => [x.study_day_id, x])
      )

      const firstOpen = (d.data ?? []).find(
        (x) => !prog.get(x.id)?.completed_at
      )?.day_number ?? Infinity

      const days = (d.data ?? [])
        .map((x) => {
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
            week: null,
            count,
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
        .filter((x) => x.count > 0)

      setState({
        loading: false,
        error: '',
        days,
        dueCount: 0,
        wrongCount: 0
      })

    } catch (e) {
      console.error(e)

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

  return { ...state, reload: load }
}
```
