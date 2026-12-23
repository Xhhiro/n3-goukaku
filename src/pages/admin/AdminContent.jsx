import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, Eye, EyeOff } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { Button, Card, Notice, Spinner } from '../../components/ui'

const TABS = {
  kanji: { label: 'Kanji', table: 'kanji', fields: [['character', 'Kanji'], ['meaning_id', 'Arti'], ['onyomi', 'Onyomi'], ['kunyomi', 'Kunyomi']] },
  grammar: { label: 'Bunpou', table: 'grammar', fields: [['pattern', 'Poin'], ['title', 'Catatan arti'], ['formation', 'Pola'], ['explanation_id', 'Penjelasan (satu butir per baris)']] },
  vocabulary: { label: 'Kotoba', table: 'vocabulary', fields: [['kanji_form', 'Kanji'], ['reading_hiragana', 'Bacaan'], ['meaning_id', 'Arti'], ['related_form', 'Bentuk lain (»)']] },
}
const FLAGGED = 'flagged'

function ItemEditor({ tab, item, onSaved }) {
  const [form, setForm] = useState(() => Object.fromEntries(TABS[tab].fields.map(([k]) => [k, item[k] ?? ''])))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function save() {
    setBusy(true); setErr('')
    const patch = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() === '' ? null : v.trim()]))
    const { error } = await supabase.from(TABS[tab].table).update({ ...patch, needs_review: false, review_note: null }).eq('id', item.id)
    setBusy(false)
    if (error) setErr('Gagal menyimpan: ' + error.message)
    else onSaved(item.id)
  }

  return (
    <Card className={`space-y-3 p-4 ${item.needs_review ? 'border-amber-300 bg-amber-50/40' : ''}`}>
      <p className="text-xs text-navy/50">Hari {item.source_day} · hal. PDF {item.source_page}</p>
      {item.needs_review && (
        <p className="flex items-start gap-2 text-sm text-amber-800"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{item.review_note || 'Perlu diperiksa'}</p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {TABS[tab].fields.map(([k, label]) => (
          <label key={k} className={`block text-xs text-navy/60 ${k === 'explanation_id' ? 'sm:col-span-2' : ''}`}>{label}
            {k === 'explanation_id'
              ? <textarea rows={3} value={form[k]} onChange={set(k)} className="jp mt-1 w-full rounded-lg border border-navy/20 bg-white px-3 py-2 text-base text-navy focus:border-navy focus:outline-none focus:ring-2 focus:ring-sky" />
              : <input value={form[k]} onChange={set(k)} className="jp mt-1 w-full rounded-lg border border-navy/20 bg-white px-3 py-2 text-base text-navy focus:border-navy focus:outline-none focus:ring-2 focus:ring-sky" />}
          </label>
        ))}
      </div>
      {tab === 'kanji' && Array.isArray(item.examples) && item.examples.length > 0 && (
        <p className="jp text-xs text-navy/60">{item.examples.map((e) => `${e.word}（${e.reading}）${e.meaning}`).join(' · ')}</p>
      )}
      {tab === 'grammar' && Array.isArray(item.examples) && (
        <ul className="jp space-y-1 text-xs text-navy/60">
          {item.examples.map((e, i) => <li key={i}>{e.is_incorrect ? '❌ ' : ''}{e.jp} — {e.translation_id || <em>tanpa terjemahan</em>}</li>)}
        </ul>
      )}
      {err && <Notice tone="error">{err}</Notice>}
      <Button variant="success" className="w-full py-2" onClick={save} disabled={busy}><Check className="h-4 w-4" />{item.needs_review ? 'Simpan & tandai sudah dicek' : 'Simpan'}</Button>
    </Card>
  )
}

export default function AdminContent() {
  const [tab, setTab] = useState('kanji')
  const [days, setDays] = useState(null)
  const [flags, setFlags] = useState({})            // { dayNumber: jumlah }
  const [view, setView] = useState(FLAGGED)         // 'flagged' | nomor hari
  const [items, setItems] = useState(null)
  const [msg, setMsg] = useState(null)
  const [busyDay, setBusyDay] = useState(null)
  const cfg = TABS[tab]

  const loadMeta = useCallback(async () => {
    const [d, fk, fv, fg] = await Promise.all([
      supabase.from('study_days').select('id,day_number,status,study_day_kanji(count),study_day_vocabulary(count),study_day_grammar(count)').order('day_number'),
      supabase.from('kanji').select('source_day').eq('needs_review', true),
      supabase.from('vocabulary').select('source_day').eq('needs_review', true),
      supabase.from('grammar').select('source_day').eq('needs_review', true),
    ])
    if (d.error || fk.error || fv.error || fg.error) return setMsg({ tone: 'error', text: 'Data admin belum dapat dimuat.' })
    setDays(d.data)
    const count = (rows) => rows.reduce((a, r) => ({ ...a, [r.source_day]: (a[r.source_day] || 0) + 1 }), {})
    setFlags({ kanji: count(fk.data), vocabulary: count(fv.data), grammar: count(fg.data) })
  }, [])

  const loadItems = useCallback(async () => {
    setItems(null)
    let q = supabase.from(cfg.table).select('*').order('source_order')
    q = view === FLAGGED ? q.eq('needs_review', true).limit(100) : q.eq('source_day', view)
    const { data, error } = await q
    if (error) return setMsg({ tone: 'error', text: 'Item belum dapat dimuat.' })
    setItems(data)
  }, [cfg.table, view])

  useEffect(() => { loadMeta() }, [loadMeta])
  useEffect(() => { loadItems() }, [loadItems])

  const visibleDays = useMemo(() => (days ?? []).filter((d) => (tab === 'kanji' ? d.study_day_kanji : tab === 'vocabulary' ? d.study_day_vocabulary : d.study_day_grammar)?.[0]?.count > 0), [days, tab])
  const totalFlags = Object.values(flags[tab] ?? {}).reduce((a, b) => a + b, 0)

  async function togglePublish(d) {
    const publish = d.status !== 'published'
    const unresolved = (flags.kanji?.[d.day_number] ?? 0) + (flags.vocabulary?.[d.day_number] ?? 0) + (flags.grammar?.[d.day_number] ?? 0)
    if (publish && unresolved > 0 && !window.confirm(`Hari ${d.day_number} masih punya ${unresolved} item bertanda "perlu diperiksa". Tetap publikasikan?`)) return
    setBusyDay(d.id); setMsg(null)
    const { error } = await supabase.rpc('admin_publish_day', { p_day_id: d.id, p_publish: publish })
    setBusyDay(null)
    if (error) setMsg({ tone: 'error', text: 'Gagal: ' + error.message })
    else { setMsg({ tone: 'success', text: `Hari ${d.day_number} ${publish ? 'dipublikasikan' : 'ditarik ke draft'}.` }); loadMeta() }
  }

  const onSaved = (id) => {
    setItems((list) => (view === FLAGGED ? list.filter((x) => x.id !== id) : list.map((x) => (x.id === id ? { ...x, needs_review: false, review_note: null } : x))))
    loadMeta()
  }

  if (!days) return <Spinner />
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-navy">Materi</h1>
      <div className="flex gap-2" role="tablist">
        {Object.entries(TABS).map(([k, t]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setView(FLAGGED) }}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === k ? 'bg-navy text-white' : 'bg-white text-navy ring-1 ring-navy/15'}`}>{t.label}</button>
        ))}
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <Card className="p-0">
        <p className="border-b border-navy/10 px-4 py-3 text-sm font-semibold text-navy">Publikasi per hari</p>
        <ul className="max-h-72 divide-y divide-navy/10 overflow-y-auto">
          {visibleDays.map((d) => {
            const n = flags[tab]?.[d.day_number] ?? 0
            const pub = d.status === 'published'
            return (
              <li key={d.id} className="flex items-center gap-2 px-4 py-2">
                <button onClick={() => setView(d.day_number)} className={`flex-1 text-left text-sm ${view === d.day_number ? 'font-bold text-navy' : 'text-navy/80'}`}>
                  Hari {d.day_number}
                  {n > 0 && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">{n} cek</span>}
                </button>
                <Button variant={pub ? 'soft' : 'primary'} className="px-3 py-1.5 text-xs" disabled={busyDay === d.id} onClick={() => togglePublish(d)}>
                  {pub ? <><EyeOff className="h-3.5 w-3.5" /> Tarik</> : <><Eye className="h-3.5 w-3.5" /> Publikasikan</>}
                </Button>
              </li>
            )
          })}
        </ul>
      </Card>

      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-navy">{view === FLAGGED ? `Perlu diperiksa (${totalFlags})` : `Hari ${view}`}</h2>
        {view !== FLAGGED && <button onClick={() => setView(FLAGGED)} className="text-sm text-navy underline">Lihat yang perlu diperiksa</button>}
      </div>
      {!items ? <Spinner /> : items.length === 0 ? <Card><p className="text-navy/70">Tidak ada item.</p></Card> : (
        <div className="space-y-3">{items.map((it) => <ItemEditor key={it.id + view} tab={tab} item={it} onSaved={onSaved} />)}</div>
      )}
    </div>
  )
}
