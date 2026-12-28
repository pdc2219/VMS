import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Search, User, Phone, Building2, Briefcase, Clock, CheckCircle2,
  X, LogOut, Loader2, RefreshCw, Users, UserCheck, UserX,
  AlertCircle, ShieldAlert, Sparkles, Filter
} from 'lucide-react'
import { visitorsApi } from '../api/client'
import { useToast } from '../components/Toast'
import VisitorCategoryBadge, { normalizeVisitorCategory } from '../components/VisitorCategoryBadge'

// ── Helpers ─────────────────────────────────────────────────────────────
function parseDate(value) {
  if (!value) return null
  return value instanceof Date ? value : new Date(value)
}

function formatDateTime(value) {
  const d = parseDate(value)
  if (!d) return '—'
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

function formatTimeOnly(value) {
  const d = parseDate(value)
  if (!d) return '—'
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

function computeDuration(checkInValue, checkOutValue) {
  const checkIn = parseDate(checkInValue)
  const checkOut = parseDate(checkOutValue || new Date())
  if (!checkIn) return '—'

  const diffMs = checkOut.getTime() - checkIn.getTime()
  if (diffMs <= 0) return '< 1 min'

  const totalMins = Math.floor(diffMs / 60_000)
  const hours = Math.floor(totalMins / 60)
  const mins = totalMins % 60

  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`
  if (hours > 0) return `${hours}h`
  return `${mins}m`
}

function AvatarCell({ src, name }) {
  const [imgErr, setImgErr] = useState(false)
  if (src && !imgErr) {
    return (
      <img
        src={src}
        alt={name}
        style={{
          width: 36, height: 36, minWidth: 36, minHeight: 36, maxWidth: 36, maxHeight: 36,
          display: 'block', borderRadius: '50%',
          objectFit: 'cover', border: '1px solid #e2e8f0', flexShrink: 0
        }}
        onError={() => setImgErr(true)}
      />
    )
  }
  const initials = (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase())
    .join('')

  return (
    <div style={{
      width: 36, height: 36, borderRadius: '50%',
      background: '#f1f5f9', border: '1px solid #cbd5e1',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: '0.75rem', fontWeight: 700, color: '#334155',
      flexShrink: 0
    }}>
      {initials || <User size={16} />}
    </div>
  )
}

// ── Main CheckOut Component ─────────────────────────────────────────────
export default function CheckOut({ onCheckout }) {
  const toast = useToast()

  const [visitors, setVisitors] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [selected, setSelected] = useState(null)
  const [checkingOutId, setCheckingOutId] = useState(null)
  const [lastCheckedOut, setLastCheckedOut] = useState(null)

  const searchInputRef = useRef(null)

  // ── Fetch active visitors currently inside ────────────────────────────
  const fetchInsideVisitors = useCallback(async () => {
    setLoading(true)
    try {
      const [allRes, statsRes] = await Promise.all([
        visitorsApi.getAll({ pageSize: 100, status: 'in' }),
        visitorsApi.dashboard().catch(() => ({ data: null }))
      ])

      const list = allRes.data?.visitors || allRes.data || []
      // Ensure only visitors who are currently inside
      const insideOnly = list.filter(v => {
        const s = (v.status || '').toLowerCase()
        return s === 'in' || s === 'checked-in' || s === 'inside'
      })

      setVisitors(insideOnly)
      if (statsRes.data) {
        setStats(statsRes.data)
      }
    } catch {
      toast('Failed to load active visitors', 'error')
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    fetchInsideVisitors()
  }, [fetchInsideVisitors])

  // ── Search & Category filter ──────────────────────────────────────────
  const filteredVisitors = visitors.filter(v => {
    const matchCategory = categoryFilter === 'All' || normalizeVisitorCategory(v.visitorCategory) === categoryFilter
    if (!matchCategory) return false
    if (!query.trim()) return true
    const q = query.toLowerCase().trim()
    const name = (v.name || v.visitorName || '').toLowerCase()
    const mobile = (v.mobile || '').toLowerCase()
    const badge = (v.badgeId || v.id?.toString() || '').toLowerCase()
    const company = (v.company || '').toLowerCase()
    const host = (v.employeeName || v.hostName || '').toLowerCase()
    const purpose = (v.purpose || '').toLowerCase()

    return name.includes(q) || mobile.includes(q) || badge.includes(q) ||
           company.includes(q) || host.includes(q) || purpose.includes(q)
  })

  // ── Checkout Action ───────────────────────────────────────────────────
  const handlePerformCheckOut = async (visitor) => {
    const targetId = visitor.id || visitor._id
    if (!targetId) return

    setCheckingOutId(targetId)
    try {
      const res = await visitorsApi.checkOut(targetId)
      const checkOutTime = res.data?.checkOutTime || new Date().toISOString()
      const duration = computeDuration(visitor.checkInTime || visitor.checkIn, checkOutTime)

      const resultObj = {
        name: visitor.name || visitor.visitorName,
        badgeId: visitor.badgeId || targetId,
        company: visitor.company,
        duration,
        checkOutTime: formatTimeOnly(checkOutTime)
      }

      setLastCheckedOut(resultObj)
      toast(`${visitor.name || 'Visitor'} successfully checked out! Duration: ${duration}`, 'success')

      // Notify parent to update badge counter
      if (typeof onCheckout === 'function') {
        onCheckout(visitor, res.data)
      }

      // Close selection if it was the selected one
      if (selected && (selected.id === targetId || selected._id === targetId)) {
        setSelected(null)
      }

      // Refresh data
      fetchInsideVisitors()
    } catch (err) {
      toast(err.response?.data?.message || 'Check-out request failed. Please try again.', 'error')
    } finally {
      setCheckingOutId(null)
    }
  }

  return (
    <div className="erp-page-container animate-in">
      {/* ── Page Top Bar ── */}
      <div className="erp-page-top-bar" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 8,
            background: '#fee2e2', color: '#dc2626',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: '1px solid #fecaca'
          }}>
            <LogOut size={20} />
          </div>
          <div>
            <h2 className="erp-page-heading" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>
              Visitor Check-Out
            </h2>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
              Record visitor departure, log visit duration, and clear active passes
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="erp-count-badge" style={{ background: '#ecfdf5', color: '#059669', borderColor: '#a7f3d0' }}>
            {visitors.length} Active Inside
          </span>
          <button
            className="btn btn-secondary btn-sm"
            onClick={fetchInsideVisitors}
            disabled={loading}
            title="Refresh active visitors"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 32 }}
          >
            <RefreshCw size={13} className={loading ? 'spinner' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* ── Stats Bar ── */}
      <div className="erp-metrics-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 16 }}>
        <div className="erp-metric-card" style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="metric-icon-box green">
            <UserCheck size={20} />
          </div>
          <div className="metric-details">
            <span className="metric-label">CURRENTLY INSIDE</span>
            <span className="metric-value" style={{ color: '#059669' }}>{visitors.length}</span>
            <span className="metric-subtext">awaiting checkout</span>
          </div>
        </div>

        <div className="erp-metric-card" style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="metric-icon-box orange">
            <LogOut size={20} />
          </div>
          <div className="metric-details">
            <span className="metric-label">CHECKED OUT TODAY</span>
            <span className="metric-value" style={{ color: '#d97706' }}>
              {stats?.checkedOut ?? 0}
            </span>
            <span className="metric-subtext">departed visitors</span>
          </div>
        </div>

        <div className="erp-metric-card" style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="metric-icon-box grey">
            <Users size={20} />
          </div>
          <div className="metric-details">
            <span className="metric-label">TOTAL TODAY</span>
            <span className="metric-value">{stats?.totalToday ?? (visitors.length + (stats?.checkedOut || 0))}</span>
            <span className="metric-subtext">total premises entries</span>
          </div>
        </div>
      </div>

      {/* ── Last Checkout Notification Banner ── */}
      {lastCheckedOut && (
        <div style={{
          background: '#f0fdf4',
          border: '1px solid #86efac',
          borderRadius: 8,
          padding: '12px 16px',
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          animation: 'fadeIn 0.2s ease'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 30, height: 30, borderRadius: '50%', background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16a34a' }}>
              <CheckCircle2 size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#15803d' }}>
                {lastCheckedOut.name} checked out successfully
              </div>
              <div style={{ fontSize: '0.78rem', color: '#166534' }}>
                Exit Time: <strong>{lastCheckedOut.checkOutTime}</strong> · Duration on premises: <strong>{lastCheckedOut.duration}</strong>
              </div>
            </div>
          </div>
          <button
            onClick={() => setLastCheckedOut(null)}
            style={{ color: '#15803d', padding: 4, borderRadius: 4 }}
            title="Dismiss"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ── Filters & Search Toolbar ── */}
      <div className="erp-toolbar" style={{ marginBottom: 14, background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="erp-toolbar-left" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="erp-search-box-sm" style={{ width: 280 }}>
            <Search size={14} />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search by name, mobile, badge, company…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              style={{ width: '100%', height: 32 }}
            />
          </div>
          {query && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => { setQuery(''); searchInputRef.current?.focus() }}
              style={{ height: 32, padding: '0 10px' }}
            >
              Clear
            </button>
          )}
        </div>

        <div className="erp-toolbar-right" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <select
            className="form-select form-select-sm"
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
            style={{ height: 32, fontSize: '0.78rem', width: 148 }}
            title="Filter by Internal / External Visitor"
          >
            <option value="All">All Categories</option>
            <option value="External">External Visitor</option>
            <option value="Internal">Fujifilm Overseas Visitor</option>
          </select>
          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
            Showing {filteredVisitors.length} of {visitors.length} inside
          </span>
        </div>
      </div>

      {/* ── Main Layout: Table + Selection Drawer (if active) ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: selected ? '1fr 360px' : '1fr',
        gap: 16,
        alignItems: 'start'
      }}>
        {/* ── Active Visitors Table Card ── */}
        <div className="erp-card no-padding overflow-hidden" style={{ background: '#ffffff', borderRadius: 8, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div className="table-wrapper" style={{ border: 'none', borderRadius: 0 }}>
            <table className="erp-table">
              <thead>
                <tr>
                  <th style={{ width: 50 }}>Photo</th>
                  <th>Name / Company</th>
                  <th>Category / Mobile / Purpose</th>
                  <th>Host / Location</th>
                  <th>Check-In &amp; Duration</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right', width: 120 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '48px 0', gap: 10, color: '#64748b' }}>
                        <Loader2 size={20} className="spinner" /> Loading active visitors…
                      </div>
                    </td>
                  </tr>
                ) : filteredVisitors.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <div style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '48px 20px',
                        color: '#64748b'
                      }}>
                        {query ? (
                          <>
                            <Search size={38} color="#94a3b8" style={{ marginBottom: 10 }} />
                            <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#1e293b', marginBottom: 4 }}>
                              No matching visitors inside
                            </div>
                            <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                              No active visitors match your search "{query}".
                            </div>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 size={42} color="#10b981" style={{ marginBottom: 10 }} />
                            <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#1e293b', marginBottom: 4 }}>
                              All Visitors Checked Out
                            </div>
                            <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                              There are currently no active visitors inside the premises.
                            </div>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredVisitors.map((v, idx) => {
                    const id = v.id || v._id
                    const name = v.name || v.visitorName || '—'
                    const badgeId = v.badgeId || id?.toString()?.slice(-8)?.toUpperCase() || '—'
                    const host = v.employeeName || v.hostName || v.hostEmployee || '—'
                    const checkInTime = v.checkInTime || v.checkIn
                    const elapsed = computeDuration(checkInTime)
                    const isCheckingOut = checkingOutId === id
                    const isSelected = selected && (selected.id === id || selected._id === id)

                    return (
                      <tr
                        key={id}
                        className={isSelected ? 'row-selected' : ''}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setSelected(v)}
                      >
                        <td style={{ width: 50 }}>
                          <AvatarCell src={v.photoBase64 || v.photoUrl || v.photo} name={name} />
                        </td>

                        <td style={{ fontWeight: 600 }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            <span style={{ color: '#0f172a', fontWeight: 700 }}>{name}</span>
                            {v.company && (
                              <span style={{ fontSize: '0.73rem', color: '#64748b', fontWeight: 500 }}>
                                {v.company}
                              </span>
                            )}
                            <span style={{ fontFamily: 'monospace', fontSize: '0.68rem', color: '#475569' }}>
                              {badgeId}
                            </span>
                          </div>
                        </td>

                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-start' }}>
                            <VisitorCategoryBadge category={v.visitorCategory} size="xs" />
                            <span style={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.78rem', fontWeight: 600, color: '#1e293b' }}>
                              {v.mobile || '—'}
                            </span>
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              {v.purpose || '—'}
                            </span>
                          </div>
                        </td>

                        <td>
                          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0f172a' }}>{host}</div>
                          <div style={{ fontSize: '0.71rem', color: '#3730a3', fontWeight: 600, marginTop: 1 }}>
                            {v.branchName || 'HO Common'}
                          </div>
                        </td>

                        <td style={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.78rem', color: '#475569', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Clock size={12} color="#94a3b8" />
                            {formatTimeOnly(checkInTime)}
                          </div>
                          <div style={{ fontSize: '0.71rem', color: '#15803d', fontWeight: 700, marginTop: 2 }}>
                            Inside: {elapsed}
                          </div>
                        </td>

                        <td>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            color: '#15803d',
                            background: '#dcfce7',
                            padding: '3px 8px',
                            borderRadius: 999
                          }}>
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#16a34a' }} />
                            Inside
                          </span>
                        </td>

                        <td style={{ textAlign: 'right' }} onClick={e => e.stopPropagation()}>
                          <button
                            className="btn btn-sm"
                            onClick={() => handlePerformCheckOut(v)}
                            disabled={isCheckingOut}
                            style={{
                              background: '#dc2626',
                              color: '#ffffff',
                              border: '1px solid #dc2626',
                              borderRadius: 5,
                              padding: '4px 10px',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5
                            }}
                          >
                            {isCheckingOut ? (
                              <Loader2 size={13} className="spinner" />
                            ) : (
                              <LogOut size={13} />
                            )}
                            Check Out
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── Selected Visitor Details Card (Right Sidebar) ── */}
        {selected && (
          <div style={{
            background: '#ffffff',
            borderRadius: 8,
            border: '1px solid #cbd5e1',
            padding: '20px',
            boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
            position: 'sticky',
            top: 60
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.04em' }}>
                Exit Clearance Details
              </span>
              <button
                onClick={() => setSelected(null)}
                style={{ color: '#94a3b8', padding: 4 }}
                title="Close panel"
              >
                <X size={16} />
              </button>
            </div>

            {/* Profile Row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16, paddingBottom: 16, borderBottom: '1px solid #f1f5f9' }}>
              <AvatarCell src={selected.photoBase64 || selected.photoUrl || selected.photo} name={selected.name || selected.visitorName} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
                  {selected.name || selected.visitorName}
                </h3>
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 2 }}>
                  {selected.company || 'Individual Visitor'}
                </div>
              </div>
            </div>

            {/* Details Grid */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                <span style={{ color: '#64748b' }}>Badge ID:</span>
                <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f172a' }}>
                  {selected.badgeId || selected.id}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                <span style={{ color: '#64748b' }}>Mobile:</span>
                <span style={{ fontWeight: 600, color: '#0f172a' }}>
                  {selected.mobile || '—'}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                <span style={{ color: '#64748b' }}>Host Employee:</span>
                <span style={{ fontWeight: 600, color: '#0f172a' }}>
                  {selected.employeeName || selected.hostName || selected.hostEmployee || '—'}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                <span style={{ color: '#64748b' }}>Purpose:</span>
                <span style={{ fontWeight: 600, color: '#0f172a' }}>
                  {selected.purpose || 'Meeting'}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                <span style={{ color: '#64748b' }}>Entry Time:</span>
                <span style={{ fontWeight: 600, color: '#0f172a' }}>
                  {formatDateTime(selected.checkInTime || selected.checkIn)}
                </span>
              </div>

              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: '#f8fafc',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid #e2e8f0',
                marginTop: 4
              }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569' }}>Total Time Inside:</span>
                <span style={{ fontSize: '0.88rem', fontWeight: 800, color: '#059669' }}>
                  {computeDuration(selected.checkInTime || selected.checkIn)}
                </span>
              </div>
            </div>

            {/* Check-Out Action Button */}
            <button
              className="btn btn-full"
              onClick={() => handlePerformCheckOut(selected)}
              disabled={checkingOutId === (selected.id || selected._id)}
              style={{
                background: '#ef4444',
                color: '#ffffff',
                height: 40,
                borderRadius: 6,
                fontWeight: 700,
                fontSize: '0.88rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8
              }}
            >
              {checkingOutId === (selected.id || selected._id) ? (
                <>
                  <Loader2 size={16} className="spinner" /> Recording Check-Out…
                </>
              ) : (
                <>
                  <LogOut size={16} /> Confirm &amp; Check Out
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
