import { Building2, Globe } from 'lucide-react'

export function normalizeVisitorCategory(cat) {
  return String(cat || '').trim().toLowerCase() === 'internal' ? 'Internal' : 'External'
}

export default function VisitorCategoryBadge({ category, size = 'sm' }) {
  const isInternal = normalizeVisitorCategory(category) === 'Internal'
  const compact = size === 'xs'

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        fontSize: compact ? '0.66rem' : '0.72rem',
        fontWeight: 800,
        padding: compact ? '2px 7px' : '3px 9px',
        borderRadius: 999,
        whiteSpace: 'nowrap',
        letterSpacing: '0.02em',
        background: isInternal ? '#eef2ff' : '#eff6ff',
        color: isInternal ? '#4338ca' : '#1d4ed8',
        border: `1px solid ${isInternal ? '#c7d2fe' : '#bfdbfe'}`
      }}
    >
      {isInternal ? <Building2 size={compact ? 10 : 11} /> : <Globe size={compact ? 10 : 11} />}
      {isInternal ? 'Fujifilm Overseas Visitor' : 'External Visitor'}
    </span>
  )
}
