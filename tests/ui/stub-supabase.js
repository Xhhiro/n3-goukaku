export const calls = []
export let rpcImpl = async () => ({ data: { xp: 3 }, error: null })
export const setRpc = (f) => { rpcImpl = f }
export const supabase = { rpc: (name, args) => { calls.push({ name, args }); return rpcImpl(name, args) } }
export const isSupabaseConfigured = true
