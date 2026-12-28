/**
 * Formats a duration in total minutes into days (8 hrs = 1 day when > 8 hrs), hours, and minutes.
 */
export function formatDurationMinutes(minutes) {
  if (minutes == null || Number.isNaN(Number(minutes))) return '—'
  const safe = Math.max(0, Math.round(Number(minutes)))
  const parts = []

  let remaining = safe
  if (safe > 480) {
    const days = Math.floor(safe / 480)
    remaining = safe % 480
    parts.push(`${days} ${days === 1 ? 'day' : 'days'}`)
  }

  const hours = Math.floor(remaining / 60)
  const mins = remaining % 60

  if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'hr' : 'hrs'}`)
  if (mins > 0 || parts.length === 0) parts.push(`${mins} ${mins === 1 ? 'min' : 'mins'}`)

  return parts.join(' ')
}
