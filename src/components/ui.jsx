import { Loader2 } from 'lucide-react'

export function Spinner({ full = false }) {
  return (
    <div className={`flex items-center justify-center ${full ? 'min-h-screen' : 'py-10'}`} role="status" aria-label="Memuat">
      <Loader2 className="h-6 w-6 animate-spin text-navy" />
    </div>
  )
}

export function Card({ className = '', children, ...rest }) {
  return (
    <div className={`rounded-card border border-navy/10 bg-white p-5 ${className}`} {...rest}>
      {children}
    </div>
  )
}

export function Button({ variant = 'primary', className = '', ...props }) {
  const styles = {
    primary: 'bg-navy text-white hover:bg-navy-700 disabled:bg-navy/40',
    success: 'bg-success text-white hover:brightness-95 disabled:opacity-50',
    soft: 'bg-sky-soft text-navy hover:bg-sky/30',
    ghost: 'text-navy hover:bg-navy-50',
  }
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy disabled:cursor-not-allowed ${styles[variant]} ${className}`}
      {...props}
    />
  )
}

export function Field({ label, id, ...props }) {
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1.5 block text-sm font-medium text-navy">{label}</span>
      <input
        id={id}
        className="w-full rounded-xl border border-navy/20 bg-white px-4 py-3 text-base text-navy placeholder:text-navy/40 focus:border-navy focus:outline-none focus:ring-2 focus:ring-sky"
        {...props}
      />
    </label>
  )
}

export function Notice({ tone = 'info', children }) {
  const tones = {
    info: 'bg-sky-soft text-navy',
    error: 'bg-red-50 text-red-800',
    success: 'bg-success-soft text-success',
  }
  return <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 text-sm ${tones[tone]}`}>{children}</div>
}
