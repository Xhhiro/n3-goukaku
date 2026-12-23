// Edge Function: admin membuat akun murid.
// SUPABASE_SERVICE_ROLE_KEY disediakan otomatis oleh Supabase di runtime fungsi
// dan TIDAK PERNAH dikirim ke frontend.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method tidak diizinkan' }, 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  // 1. Verifikasi pemanggil memakai JWT miliknya
  const caller = createClient(url, anon, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: userData, error: userErr } = await caller.auth.getUser()
  if (userErr || !userData.user) return json({ error: 'Tidak terautentikasi' }, 401)

  // 2. Pastikan pemanggil admin aktif (dibaca lewat RLS)
  const { data: prof } = await caller
    .from('profiles').select('role,is_active').eq('id', userData.user.id).maybeSingle()
  if (!prof || prof.role !== 'admin' || !prof.is_active) return json({ error: 'Hanya admin' }, 403)

  // 3. Validasi input
  let body: { email?: string; password?: string; full_name?: string }
  try { body = await req.json() } catch { return json({ error: 'Body bukan JSON' }, 400) }
  const email = (body.email ?? '').trim().toLowerCase()
  const password = body.password ?? ''
  const full_name = (body.full_name ?? '').trim()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Email tidak valid' }, 400)
  if (password.length < 8) return json({ error: 'Password minimal 8 karakter' }, 400)
  if (!full_name) return json({ error: 'Nama wajib diisi' }, 400)

  // 4. Buat user dengan service role. Role profil selalu 'student' (trigger DB).
  const admin = createClient(url, service)
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name },
  })
  if (error) return json({ error: error.message }, 400)
  return json({ id: data.user?.id, email })
})
