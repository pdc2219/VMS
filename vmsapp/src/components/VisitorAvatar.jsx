import { useState } from 'react'
import { User } from 'lucide-react'

function normalizeTenDigits(val) {
  const digits = String(val || '').replace(/\D/g, '')
  return digits.length >= 10 ? digits.slice(-10) : digits
}

/**
 * Builds a lookup map { [10DigitMobile]: photoSrc } from any combination of
 * visitor and appointment record arrays.
 */
export function buildPhotoMapByMobile(...lists) {
  const map = {}
  for (const list of lists) {
    if (!Array.isArray(list)) continue
    for (const item of list) {
      const src = item?.photoBase64 || item?.photoUrl || item?.photo
      if (!src) continue
      const mob = normalizeTenDigits(item?.visitorMobile || item?.mobile)
      if (mob && !map[mob]) {
        map[mob] = src
      }
    }
  }
  return map
}

export default function VisitorAvatar({
  src,
  name = '',
  mobile = '',
  photoMap = null,
  size = 36,
  borderColor = '#cbd5e1'
}) {
  const [imgErr, setImgErr] = useState(false)
  const mob = normalizeTenDigits(mobile)
  const resolvedSrc = src || (mob && photoMap ? photoMap[mob] : '') || ''

  if (resolvedSrc && !imgErr) {
    return (
      <img
        src={resolvedSrc}
        alt={name || 'Visitor'}
        onError={() => setImgErr(true)}
        style={{
          width: size,
          height: size,
          minWidth: size,
          minHeight: size,
          maxWidth: size,
          maxHeight: size,
          display: 'block',
          borderRadius: '50%',
          objectFit: 'cover',
          border: `1.5px solid ${borderColor}`,
          flexShrink: 0,
          background: '#f8fafc'
        }}
      />
    )
  }

  const initials = String(name || '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase())
    .join('')

  return (
    <div
      style={{
        width: size,
        height: size,
        minWidth: size,
        minHeight: size,
        borderRadius: '50%',
        background: '#f1f5f9',
        border: `1.5px solid ${borderColor}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: Math.max(10, Math.round(size * 0.34)),
        fontWeight: 700,
        color: '#475569',
        flexShrink: 0
      }}
      title={name || 'Visitor'}
    >
      {initials || <User size={Math.max(14, Math.round(size * 0.45))} />}
    </div>
  )
}
