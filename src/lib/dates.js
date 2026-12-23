// Batas hari memakai Asia/Jakarta, sama dengan fungsi SQL record_activity().
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' })

export const todayJakarta = () => fmt.format(new Date())

export function yesterdayJakarta() {
  return fmt.format(new Date(Date.now() - 24 * 60 * 60 * 1000))
}

// Streak yang tersimpan baru "mati" saat dibuka lagi; untuk tampilan, hitung efektifnya.
export function effectiveStreak(profile) {
  if (!profile?.last_active_date) return 0
  const last = profile.last_active_date
  return last === todayJakarta() || last === yesterdayJakarta() ? profile.current_streak : 0
}
