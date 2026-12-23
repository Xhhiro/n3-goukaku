import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { FlashcardSession } from '../components/sessions'
import { Button, Card, Notice, Spinner } from '../components/ui'

const LABEL = { kanji: 'Kanji', vocabulary: 'Kotoba', grammar: 'Bunpou' }
const TYPES = ['kanji', 'vocabulary', 'grammar']

export default function Review() {
  const { session, refreshProfile } = useAuth()
  const userId = session.user.id
  const [state, setState] = useState({ loading: true, error: '', sets: {} })
  const [active, setActive] = useState(null)

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }))
    const { data: due, error } = await supabase.from('daily_reviews').select('item_type,item_id')
      .eq('user_id', userId).lte('due_at', new Date().toISOString()).in('item_type', TYPES)
      .order('due_at').limit(60)
    if (error) return setState({ loading: false, error: 'Antrean review belum dapat dimuat.', sets: {} })
    const sets = {}
    for (const type of TYPES) {
      const ids = due.filter((d) => d.item_type === type).map((d) => d.item_id)
      if (!ids.length) continue
      const { data, error: e2 } = await supabase.from(type).select('*').in('id', ids)   // tabel: kanji | vocabulary | grammar
      if (e2) return setState({ loading: false, error: 'Materi review belum dapat dimuat.', sets: {} })
      const order = new Map(ids.map((id, i) => [id, i]))
      sets[type] = data.sort((a, b) => order.get(a.id) - order.get(b.id))
    }
    setState({ loading: false, error: '', sets })
  }, [userId])

  useEffect(() => { load() }, [load])

  const finish = useCallback(() => { refreshProfile() }, [refreshProfile])
  const types = Object.keys(state.sets)

  if (state.loading) return <Spinner />
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-navy">Daily Review</h1>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      {!state.error && types.length === 0 && (
        <Card className="space-y-2">
          <p className="font-semibold text-navy">Tidak ada review yang jatuh tempo</p>
          <p className="text-sm text-navy/70">Item yang kamu jawab benar akan muncul lagi sesuai jadwal. Materi baru sudah terbuka.</p>
          <Link to="/" className="inline-block text-sm font-semibold text-navy underline">Ke beranda</Link>
        </Card>
      )}
      {!active && types.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-navy/70">Selesaikan review berikut sebelum membuka materi baru.</p>
          {types.map((t) => (
            <button key={t} onClick={() => setActive(t)} className="block w-full text-left">
              <Card className="flex items-center justify-between p-4 hover:bg-navy-50">
                <span className="font-semibold text-navy">{LABEL[t]}</span>
                <span className="rounded-full bg-success px-3 py-1 text-sm font-bold text-white">{state.sets[t].length}</span>
              </Card>
            </button>
          ))}
        </div>
      )}
      {active && (
        <FlashcardSession
          key={active} items={state.sets[active]} itemType={active} mode="daily_review" onFinish={finish}
          doneActions={<Button className="w-full" onClick={() => { setActive(null); load() }}>Selesai</Button>}
        />
      )}
    </div>
  )
}
