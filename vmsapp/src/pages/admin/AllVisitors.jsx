import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  History, Search, Download, RefreshCw,
  Eye, CheckCircle2, ChevronRight, SlidersHorizontal, ArrowLeft, ArrowRight,
  Trash2, AlertTriangle, X, MapPin
} from 'lucide-react'
import { visitorsApi, usersApi, branchesApi } from '../../api/client'
import { useToast } from '../../components/Toast'
import VisitorCategoryBadge, { normalizeVisitorCategory } from '../../components/VisitorCategoryBadge'
import VisitorAvatar from '../../components/VisitorAvatar'

function formatTime(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' })
}

function todayStr() {
  const d = new Date()
  const offset = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - offset).toISOString().slice(0, 10)
}

export default function AllVisitors() {
  const toast = useToast()
  const [visitors, setVisitors] = useState([])
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [showCleanModal, setShowCleanModal] = useState(false)
  const [cleanConfirmText, setCleanConfirmText] = useState('')
  const [cleaningDb, setCleaningDb] = useState(false)

  // Filters & Pagination
  const [branches, setBranches] = useState([])
  const [branchFilter, setBranchFilter] = useState('')
  const [search, setSearch] = useState('')
  const [fromDate, setFromDate] = useState(todayStr())
  const [toDate, setToDate] = useState(todayStr())
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [page, setPage] = useState(1)
  const pageSize = 20

  useEffect(() => {
    branchesApi.getAll().then(r => setBranches(r.data || [])).catch(() => setBranches([]))
  }, [])

  const fetchVisitors = useCallback(async () => {
    setLoading(true)
    try {
      if (search.trim()) {
        const res = await visitorsApi.search(search.trim(), branchFilter ? { branchId: branchFilter } : undefined)
        setVisitors(res.data || [])
      } else {
        const res = await visitorsApi.getAll({
          page,
          pageSize,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          status: statusFilter || undefined,
          category: categoryFilter !== 'All' ? categoryFilter : undefined,
          branchId: branchFilter || undefined
        })
        setVisitors(res.data || [])
      }
    } catch (err) {
      console.error(err)
      toast('Failed to load visitor records', 'error')
    } finally {
      setLoading(false)
    }
  }, [search, fromDate, toDate, statusFilter, categoryFilter, branchFilter, page, toast])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchVisitors()
    }, 300)
    return () => clearTimeout(timer)
  }, [fetchVisitors])

  const handleExportCsv = async () => {
    setExporting(true)
    try {
      const res = await visitorsApi.exportCsv({
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        status: statusFilter || undefined,
        category: categoryFilter !== 'All' ? categoryFilter : undefined,
        branchId: branchFilter || undefined
      })
      const blob = new Blob([res.data], { type: 'text/csv' })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = (fromDate || toDate)
        ? `visitors_${fromDate || 'start'}_to_${toDate || 'end'}.csv`
        : `visitors_all_${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      toast('CSV exported successfully', 'success')
    } catch (err) {
      console.error(err)
      toast('Failed to export CSV', 'error')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="erp-page-container animate-in">
      {/* ── Sub-header / Page Title ──────────────────────────────── */}
      <div className="erp-page-top-bar">
        <div className="d-flex-align-center">
          <History size={20} />
          <h2 className="erp-page-heading">Visitor Records</h2>
        </div>
        <span className="erp-count-badge">{visitors.length} Records</span>
      </div>

      {/* ── ERP Action Toolbar ─────────────────────────────────────── */}
      <div className="erp-toolbar">
        <div className="erp-toolbar-left">
          {/* Filter Dropdowns */}
          <select
            className="erp-select-sm"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          >
            <option value="">All Statuses</option>
            <option value="inside">Currently Inside</option>
            <option value="checked-out">Checked Out</option>
          </select>

          <select
            className="erp-select-sm"
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
            title="Filter by visitor category"
          >
            <option value="All">All Categories</option>
            <option value="External">External Visitor</option>
            <option value="Internal">Fujifilm Overseas Visitor</option>
          </select>

          {branches.length > 0 && (
            <select
              className="erp-select-sm"
              value={branchFilter}
              onChange={(e) => { setBranchFilter(e.target.value); setPage(1); }}
              title="Filter by branch"
            >
              <option value="">All Branches</option>
              {branches.filter(b => b.isActive !== false).map(b => (
                <option key={b.id} value={String(b.id)}>{b.name}</option>
              ))}
            </select>
          )}

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>From:</span>
            <input
              type="date"
              className="erp-input-sm"
              value={fromDate}
              onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
              title="From Date"
            />
            <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>To:</span>
            <input
              type="date"
              className="erp-input-sm"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => { setToDate(e.target.value); setPage(1); }}
              title="To Date"
            />
            {(fromDate || toDate) ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => { setFromDate(''); setToDate(''); setPage(1); }}
                title="Clear date filter to show all visitors"
                style={{ fontSize: 11, padding: '2px 8px', height: 28 }}
              >
                All Dates
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => { const t = todayStr(); setFromDate(t); setToDate(t); setPage(1); }}
                title="Filter to today's date"
                style={{ fontSize: 11, padding: '2px 8px', height: 28 }}
              >
                Today
              </button>
            )}
          </div>
        </div>

        <div className="erp-toolbar-right">
          <div className="erp-search-box-sm">
            <Search size={14} />
            <input
              placeholder="Search..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>

          <button className="btn btn-toolbar-action" onClick={handleExportCsv} disabled={exporting}>
            <Download size={14} /> Export CSV
          </button>

          <button className="btn btn-toolbar-action" onClick={fetchVisitors} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spinner' : ''} /> Refresh
          </button>

          <button
            type="button"
            className="btn btn-toolbar-action"
            onClick={() => { setCleanConfirmText(''); setShowCleanModal(true); }}
            style={{ color: '#dc2626', borderColor: '#fecaca', background: '#fef2f2' }}
            title="Clean all visitor & appointment test records"
          >
            <Trash2 size={14} /> Clean Records
          </button>
        </div>
      </div>

      {/* ── ERP Table ────────────────────────────────────────────── */}
      <div className="erp-card no-padding overflow-hidden">
        {loading ? (
          <div className="erp-empty-placeholder">
            <RefreshCw size={24} className="spinner" />
            <span className="mt-8">Loading records...</span>
          </div>
        ) : visitors.length === 0 ? (
          <div className="erp-empty-placeholder">
            <span>No Records Found</span>
          </div>
        ) : (
          <div className="table-wrapper border-none">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 50 }}>Photo</th>
                  <th>Name / Company</th>
                  <th>Category / Mobile / Purpose</th>
                  <th>Host / Location</th>
                  <th>Check-In &amp; Out</th>
                  <th>Status</th>
                  <th className="col-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {visitors
                  .filter(v => categoryFilter === 'All' || normalizeVisitorCategory(v.visitorCategory) === categoryFilter)
                  .map((v) => {
                  const id = v.id || v._id
                  const st = (v.status || '').toLowerCase()
                  const isInside = st === 'in' || st.includes('inside') || st === 'checked-in'

                  return (
                    <tr key={id || v.badgeId}>
                      <td style={{ width: 50 }}>
                        <VisitorAvatar
                          src={v.photoBase64 || v.photoUrl || v.photo}
                          name={v.name}
                          size={34}
                        />
                      </td>
                      <td>
                        <div className="bold-primary">{v.name}</div>
                        {v.company && <div className="text-muted text-sm">{v.company}</div>}
                        <div style={{ fontFamily: 'monospace', fontSize: '0.68rem', color: '#64748b' }}>
                          {v.badgeId || `#${id}`}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-start' }}>
                          <VisitorCategoryBadge category={v.visitorCategory} size="xs" />
                          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#1e293b', fontVariantNumeric: 'tabular-nums' }}>
                            {v.mobile || '—'}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            {v.purpose || '—'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="bold-medium">{v.employeeName || v.hostName || v.hostEmployeeName || '—'}</div>
                        <div style={{ fontSize: '0.72rem', color: '#3730a3', fontWeight: 600, marginTop: 1 }}>
                          {v.branchName || 'HO Common'}
                        </div>
                      </td>
                      <td style={{ fontSize: '0.76rem', color: '#475569', whiteSpace: 'nowrap' }}>
                        <div>In: <strong>{formatTime(v.checkIn || v.checkInTime)}</strong></div>
                        <div>Out: <strong>{(v.checkOut || v.checkOutTime) ? formatTime(v.checkOut || v.checkOutTime) : 'Inside'}</strong></div>
                        {v.durationText && <div style={{ color: '#2563eb', fontWeight: 700, fontSize: '0.71rem' }}>{v.durationText}</div>}
                      </td>
                      <td>
                        {isInside ? (
                          <span className="badge badge-success">Active</span>
                        ) : (
                          <span className="badge badge-default">Checked Out</span>
                        )}
                      </td>
                      <td className="col-action">
                        {v.badgeCode ? (
                          <Link
                            to={`/b/${v.badgeCode}`}
                            target="_blank"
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
                            <Eye size={12} /> Badge
                          </Link>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Footer Pagination (Matches Screenshot 2) ───────────── */}
        <div className="erp-pagination-bar">
          <div className="pagination-info">
            Showing 1 - {visitors.length} of {visitors.length} visitors | Current Page: {page} of 1
          </div>
          <div className="pagination-controls">
            <button className="page-btn" disabled={page <= 1} onClick={() => setPage(1)}>« First</button>
            <button className="page-btn" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>‹ Prev</button>
            <span className="page-num-active">{page}</span>
            <button className="page-btn" disabled={visitors.length < pageSize} onClick={() => setPage(p => p + 1)}>Next ›</button>
            <button className="page-btn" disabled={visitors.length < pageSize}>Last »</button>

            <span className="ml-12-secondary">Page Size:</span>
            <select className="erp-select-sm w-auto">
              <option value="20">20</option>
              <option value="50">50</option>
              <option value="100">100</option>
            </select>
          </div>
        </div>
      </div>

      {/* ── CLEAN VISITOR RECORDS CONFIRMATION MODAL ── */}
      {showCleanModal && (
        <div className="modal-overlay" onClick={() => !cleaningDb && setShowCleanModal(false)} style={{ zIndex: 1100 }}>
          <div className="modal animate-in" style={{ maxWidth: 460, width: '95%', padding: 0, overflow: 'hidden' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header" style={{ background: '#fef2f2', borderBottom: '1px solid #fecaca', padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#991b1b' }}>
                <AlertTriangle size={18} color="#dc2626" />
                <span className="modal-title" style={{ color: '#991b1b', fontWeight: 800 }}>Clean All Visitor Records</span>
              </div>
              <button type="button" onClick={() => !cleaningDb && setShowCleanModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ padding: '18px 20px' }}>
              <p style={{ margin: '0 0 10px', fontSize: '0.86rem', color: '#1e293b', lineHeight: 1.5 }}>
                This will permanently delete all <strong>Visitor Check-In/Out logs, Appointments, and Invite Links</strong> and reset counters.
              </p>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '8px 12px', fontSize: '0.78rem', color: '#166534', marginBottom: 14 }}>
                Preserved safely: <strong>Admin, Reception users, Employees, Departments &amp; Company Settings</strong>.
              </div>
              <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155' }}>
                Type <code>CLEAN</code> to confirm:
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="Type CLEAN"
                value={cleanConfirmText}
                onChange={e => setCleanConfirmText(e.target.value)}
                autoFocus
              />
            </div>
            <div className="modal-footer" style={{ padding: '12px 18px', background: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-secondary btn-sm" disabled={cleaningDb} onClick={() => setShowCleanModal(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={cleaningDb || cleanConfirmText.trim().toUpperCase() !== 'CLEAN'}
                onClick={async () => {
                  setCleaningDb(true)
                  try {
                    const res = await usersApi.cleanDatabase()
                    toast(res.data?.message || 'Visitor records cleaned successfully!', 'success')
                    setShowCleanModal(false)
                    setPage(1)
                    fetchVisitors()
                  } catch (err) {
                    toast(err.response?.data?.message || 'Failed to clean visitor records', 'error')
                  } finally {
                    setCleaningDb(false)
                  }
                }}
                style={{ background: '#dc2626', borderColor: '#dc2626', color: '#fff', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <Trash2 size={13} /> {cleaningDb ? 'Cleaning...' : 'Delete Visitor Records'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
