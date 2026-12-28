import { useState, useEffect, useCallback, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  Calendar, Search, Filter, RefreshCw, Download, Users,
  UserCheck, UserX, Clock, Loader2, Printer,
  ChevronUp, ChevronDown, Minus, ClipboardList
} from 'lucide-react'
import { visitorsApi } from '../api/client'
import { useToast } from '../components/Toast'
import VisitorCategoryBadge, { normalizeVisitorCategory } from '../components/VisitorCategoryBadge'
import VisitorAvatar from '../components/VisitorAvatar'
import { formatDurationMinutes } from '../utils/duration'

// ── Helpers ───────────────────────────────────────────────────
function toLocalDate(date) {
  const d = new Date(date)
  return isNaN(d) ? '—' : d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
}

function formatDuration(checkIn, checkOut) {
  if (!checkOut) return <span style={{ color: 'var(--text-muted)' }}>—</span>
  const diff = Math.floor((new Date(checkOut) - new Date(checkIn)) / 60000)
  if (diff < 0 || Number.isNaN(diff)) return <span style={{ color: 'var(--text-muted)' }}>—</span>
  return formatDurationMinutes(diff)
}

function todayStr() {
  const d = new Date()
  const offset = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - offset).toISOString().slice(0, 10)
}


// ── Status Badge ──────────────────────────────────────────────
function StatusBadge({ status }) {
  const isIn = status === 'in' || status === 'checked-in' || status === 'Inside'
  return (
    <span className={`badge ${isIn ? 'badge-success' : 'badge-danger'}`}>
      <span className="badge-dot" />
      {isIn ? 'In' : 'Out'}
    </span>
  )
}

// ── Empty State ───────────────────────────────────────────────
function EmptyState({ filtered }) {
  return (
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
          <Users size={38} color="#94a3b8" style={{ marginBottom: 10 }} />
          <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#1e293b', marginBottom: 4 }}>
            {filtered ? 'No matches found' : 'No visitors today'}
          </div>
          <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
            {filtered ? 'Try adjusting your search or filter.' : 'Check-in a visitor to see them here.'}
          </div>
        </div>
      </td>
    </tr>
  )
}

// ── Sortable Column Header ────────────────────────────────────
function SortTh({ label, field, sortField, sortDir, onSort }) {
  const active = sortField === field
  return (
    <th style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => onSort(field)}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        {label}
        {active
          ? (sortDir === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)
          : <Minus size={12} style={{ opacity: 0.3 }} />
        }
      </span>
    </th>
  )
}

// ── Main DailyLog Page ────────────────────────────────────────
export default function DailyLog() {
  const toast = useToast()

  const [date, setDate] = useState(todayStr())
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [visitors, setVisitors] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [sortField, setSortField] = useState('checkIn')
  const [sortDir, setSortDir] = useState('desc')

  const searchDebounce = useRef(null)

  // ── Fetch visitors for chosen date ──
  const fetchVisitors = useCallback(async () => {
    setLoading(true)
    try {
      const res = await visitorsApi.getAll({ date, pageSize: 500 })
      const raw = res.data?.visitors || res.data || []
      setVisitors(Array.isArray(raw) ? raw : [])
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load visitor log.', 'error')
    } finally {
      setLoading(false)
    }
  }, [date, toast])

  // ── Fetch dashboard stats ──
  const fetchStats = useCallback(async () => {
    try {
      const res = await visitorsApi.dashboard()
      setStats(res.data)
    } catch {
      // non-critical
    }
  }, [])

  useEffect(() => {
    fetchVisitors()
    fetchStats()
  }, [fetchVisitors, fetchStats])

  // ── Sorting ──
  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDir('asc')
    }
  }

  // ── Client-side filter + sort ──
  const filtered = visitors
    .filter(v => {
      const q = search.toLowerCase()
      const matchSearch = !q
        || (v.visitorName || v.name || '').toLowerCase().includes(q)
        || (v.mobile || '').includes(q)
        || (v.purpose || '').toLowerCase().includes(q)
        || (v.badgeId || v._id || '').toLowerCase().includes(q)

      const status = (v.status || '').toLowerCase()
      const isIn = status === 'in' || status === 'checked-in' || status === 'inside'
      const matchStatus =
        statusFilter === 'All'
        || (statusFilter === 'In' && isIn)
        || (statusFilter === 'Out' && !isIn)

      const matchCategory =
        categoryFilter === 'All'
        || normalizeVisitorCategory(v.visitorCategory) === categoryFilter

      return matchSearch && matchStatus && matchCategory
    })
    .sort((a, b) => {
      let aVal, bVal
      switch (sortField) {
        case 'name':    aVal = (a.visitorName || a.name || '').toLowerCase(); bVal = (b.visitorName || b.name || '').toLowerCase(); break
        case 'checkIn': aVal = new Date(a.checkIn || 0); bVal = new Date(b.checkIn || 0); break
        case 'checkOut':aVal = new Date(a.checkOut || 0); bVal = new Date(b.checkOut || 0); break
        default:        aVal = 0; bVal = 0
      }
      if (aVal < bVal) return sortDir === 'asc' ? -1 : 1
      if (aVal > bVal) return sortDir === 'asc' ? 1 : -1
      return 0
    })

  // ── CSV Export ──
  const handleExport = async () => {
    setExporting(true)
    try {
      const res = await visitorsApi.exportCsv(date)
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `visitors_${date}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast('CSV exported successfully!', 'success')
    } catch (err) {
      toast(err.response?.data?.message || 'Export failed. Try again.', 'error')
    } finally {
      setExporting(false)
    }
  }

  const isToday = date === todayStr()

  return (
    <div className="erp-page-container animate-in">
      {/* ── Page Header / Sub-header ── */}
      <div className="erp-page-top-bar" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 8,
            background: '#ecfdf5', color: '#059669',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: '1px solid #a7f3d0'
          }}>
            <ClipboardList size={20} />
          </div>
          <div>
            <h2 className="erp-page-heading" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>Daily Visitor Log</h2>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
              {isToday ? "Today's" : `Visitor records for ${date}`} real-time movement &amp; badge log
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="erp-count-badge">{filtered.length} of {visitors.length} Records</span>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => { fetchVisitors(); fetchStats() }}
            disabled={loading}
            title="Refresh"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 32 }}
          >
            <RefreshCw size={13} className={loading ? 'spinner' : ''} />
            Refresh
          </button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={handleExport}
            disabled={exporting || visitors.length === 0}
            title="Export CSV"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 32 }}
          >
            {exporting
              ? <Loader2 size={13} className="spinner" />
              : <Download size={13} />
            }
            Export CSV
          </button>
        </div>
      </div>

      {/* ── Stats Bar (3-Column ERP Metrics Grid) ── */}
      <div className="erp-metrics-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 16 }}>
        <div className="erp-metric-card" style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="metric-icon-box grey">
            <Users size={20} />
          </div>
          <div className="metric-details">
            <span className="metric-label">TOTAL TODAY</span>
            <span className="metric-value">{stats?.totalToday ?? visitors.length}</span>
            <span className="metric-subtext">visitors checked in</span>
          </div>
        </div>

        <div className="erp-metric-card" style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="metric-icon-box green">
            <UserCheck size={20} />
          </div>
          <div className="metric-details">
            <span className="metric-label">CURRENTLY INSIDE</span>
            <span className="metric-value" style={{ color: '#059669' }}>
              {stats?.currentlyInside ?? filtered.filter(v => {
                const s = (v.status || '').toLowerCase()
                return s === 'in' || s === 'checked-in' || s === 'inside'
              }).length}
            </span>
            <span className="metric-subtext">active on premises</span>
          </div>
        </div>

        <div className="erp-metric-card" style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div className="metric-icon-box orange">
            <UserX size={20} />
          </div>
          <div className="metric-details">
            <span className="metric-label">CHECKED OUT</span>
            <span className="metric-value" style={{ color: '#d97706' }}>
              {stats?.checkedOut ?? filtered.filter(v => {
                const s = (v.status || '').toLowerCase()
                return s !== 'in' && s !== 'checked-in' && s !== 'inside'
              }).length}
            </span>
            <span className="metric-subtext">departed visitors</span>
          </div>
        </div>
      </div>

      {/* ── Filters Bar (ERP Action Toolbar) ── */}
      <div className="erp-toolbar" style={{ marginBottom: 14, background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="erp-toolbar-left" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* Date Picker */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Calendar size={14} color="#64748b" />
            <input
              type="date"
              className="erp-input-sm"
              value={date}
              max={todayStr()}
              onChange={e => setDate(e.target.value)}
              style={{ height: 32 }}
            />
          </div>

          {/* Status Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Filter size={14} color="#64748b" />
            <select
              className="erp-select-sm"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              style={{ height: 32 }}
            >
              <option value="All">All Visitors</option>
              <option value="In">Currently In</option>
              <option value="Out">Checked Out</option>
            </select>

            <select
              className="erp-select-sm"
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              style={{ height: 32 }}
              title="Filter by visitor category"
            >
              <option value="All">All Categories</option>
              <option value="External">External Visitor</option>
              <option value="Internal">Fujifilm Overseas Visitor</option>
            </select>
          </div>
        </div>

        <div className="erp-toolbar-right" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {/* Search */}
          <div className="erp-search-box-sm">
            <Search size={14} />
            <input
              type="text"
              placeholder="Search name, mobile, badge…"
              value={search}
              onChange={e => {
                clearTimeout(searchDebounce.current)
                const v = e.target.value
                searchDebounce.current = setTimeout(() => setSearch(v), 200)
              }}
              style={{ width: 220, height: 32 }}
            />
          </div>
        </div>
      </div>

      {/* ── Table Card ── */}
      <div className="erp-card no-padding overflow-hidden" style={{ background: '#ffffff', borderRadius: 8, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
        <div className="table-wrapper" style={{ border: 'none', borderRadius: 0 }}>
          <table className="erp-table">
          <thead>
            <tr>
              <th style={{ width: 52 }}>Photo</th>
              <SortTh label="Name / Company" field="name" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
              <th>Category / Mobile / Purpose</th>
              <th>Host / Location</th>
              <SortTh label="Timing" field="checkIn" sortField={sortField} sortDir={sortDir} onSort={handleSort} />
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 0', gap: 10, color: 'var(--text-muted)' }}>
                    <Loader2 size={20} className="spinner" /> Loading visitor log…
                  </div>
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <EmptyState filtered={!!(search || statusFilter !== 'All')} />
            ) : (
              filtered.map((v, idx) => {
                const name = v.visitorName || v.name || '—'
                const badgeId = v.badgeId || v._id?.slice(-8)?.toUpperCase() || '—'
                const employee = v.employeeName || v.employee?.name || v.hostEmployee || '—'
                const checkInTime = v.checkIn || v.checkInTime
                const checkOutTime = v.checkOut || v.checkOutTime

                return (
                  <tr key={v._id || v.id || idx}>
                    <td style={{ width: 52 }}>
                      <VisitorAvatar src={v.photoBase64 || v.photoUrl || v.photo} name={name} mobile={v.mobile} size={34} />
                    </td>

                    <td style={{ fontWeight: 500, maxWidth: 180 }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        <span style={{ fontWeight: 700, color: '#0f172a' }}>{name}</span>
                        {v.company && (
                          <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                            {v.company}
                          </span>
                        )}
                        <span style={{ fontFamily: 'monospace', fontSize: '0.68rem', color: '#64748b' }}>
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
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                          {v.purpose || '—'}
                        </span>
                      </div>
                    </td>

                    <td style={{ fontSize: '0.82rem' }}>
                      <div style={{ fontWeight: 600, color: '#0f172a' }}>{employee}</div>
                      <div style={{ fontSize: '0.71rem', color: '#3730a3', fontWeight: 600, marginTop: 1 }}>
                        {v.branchName || 'HO Common'}
                      </div>
                    </td>

                    <td style={{ fontVariantNumeric: 'tabular-nums', fontSize: '0.76rem', whiteSpace: 'nowrap' }}>
                      <div>In: <strong>{checkInTime ? toLocalDate(checkInTime) : '—'}</strong></div>
                      <div>Out: <strong>{checkOutTime ? toLocalDate(checkOutTime) : 'Inside'}</strong></div>
                      {checkOutTime && (
                        <div style={{ color: '#2563eb', fontWeight: 700, fontSize: '0.71rem' }}>
                          {formatDuration(checkInTime, checkOutTime)}
                        </div>
                      )}
                    </td>

                    <td>
                      <StatusBadge status={v.status} />
                    </td>

                    <td>
                      {v.badgeCode ? (
                        <Link
                          to={`/b/${v.badgeCode}`}
                          target="_blank"
                          title="Print / View Badge"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '3px 8px',
                            borderRadius: 5,
                            background: '#2563eb',
                            color: '#ffffff',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            textDecoration: 'none'
                          }}
                        >
                          <Printer size={11} /> Badge
                        </Link>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>—</span>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>

      {/* ── Footer note ── */}
      {!loading && visitors.length > 0 && (
        <div style={{ marginTop: 12, fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'right' }}>
          Showing {filtered.length} visitor{filtered.length !== 1 ? 's' : ''} for {date}
        </div>
      )}
    </div>
  )
}
