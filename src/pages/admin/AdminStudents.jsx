import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Button, Card, Field, Notice, Spinner } from '../../components/ui'

export default function AdminStudents() {
  const [students, setStudents] = useState(null)
  const [listError, setListError] = useState('')
  const [form, setForm] = useState({ full_name: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null) // {tone, text}

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('id,email,full_name,is_active,xp_total,level,current_streak,last_active_date')
      .eq('role', 'student').order('created_at', { ascending: false })
    if (error) setListError('Daftar murid tidak dapat dimuat.')
    else setStudents(data)
  }, [])

  useEffect(() => { load() }, [load])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function createStudent(e) {
    e.preventDefault()
    setBusy(true); setMsg(null)
    // JWT admin otomatis dikirim; fungsi memverifikasi role admin di server.
    const { data, error } = await supabase.functions.invoke('admin-create-user', { body: form })
    setBusy(false)
    if (error || data?.error) {
      let text = data?.error
      if (!text && error?.context?.json) { try { text = (await error.context.json()).error } catch { /* abaikan */ } }
      setMsg({ tone: 'error', text: text || 'Gagal membuat akun.' })
      return
    }
    setMsg({ tone: 'success', text: `Akun ${form.email} dibuat. Berikan email dan password ke murid.` })
    setForm({ full_name: '', email: '', password: '' })
    load()
  }

  async function toggleActive(s) {
    const { error } = await supabase.from('profiles').update({ is_active: !s.is_active }).eq('id', s.id)
    if (error) setMsg({ tone: 'error', text: 'Status tidak dapat diubah.' })
    else setStudents((list) => list.map((x) => (x.id === s.id ? { ...x, is_active: !s.is_active } : x)))
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-navy">Murid</h1>

      <Card>
        <h2 className="mb-4 font-semibold text-navy">Buat akun murid</h2>
        <form onSubmit={createStudent} className="space-y-3">
          {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
          <Field id="full_name" label="Nama lengkap" required value={form.full_name} onChange={set('full_name')} />
          <Field id="s_email" label="Email" type="email" required value={form.email} onChange={set('email')} />
          <Field id="s_password" label="Password sementara (min. 8 karakter)" type="text" minLength={8} required value={form.password} onChange={set('password')} autoComplete="off" />
          <Button type="submit" disabled={busy} className="w-full">{busy ? 'Membuat…' : 'Buat akun'}</Button>
        </form>
      </Card>

      {listError && <Notice tone="error">{listError}</Notice>}
      {!students && !listError && <Spinner />}
      {students && students.length === 0 && <Card><p className="text-navy/70">Belum ada murid. Buat akun pertama di atas.</p></Card>}
      {students && students.length > 0 && (
        <Card className="divide-y divide-navy/10 p-0">
          {students.map((s) => (
            <div key={s.id} className="flex items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-navy">{s.full_name || s.email}</p>
                <p className="truncate text-xs text-navy/60">{s.email} · Lv {s.level} · {s.xp_total} XP · streak {s.current_streak}</p>
              </div>
              <Button variant={s.is_active ? 'soft' : 'success'} className="px-3 py-2" onClick={() => toggleActive(s)}>
                {s.is_active ? 'Nonaktifkan' : 'Aktifkan'}
              </Button>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
