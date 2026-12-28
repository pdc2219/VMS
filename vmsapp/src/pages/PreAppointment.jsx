import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Calendar, Clock, User, Phone, Building2, FileText,
  CheckCircle2, XCircle, LogIn, Filter,
  ChevronDown, RefreshCw, Plus, Loader2, AlertCircle,
  CalendarClock, X, Check, Share2, Printer
} from 'lucide-react'
import { appointmentsApi, employeesApi, visitorsApi } from '../api/client'
import { useToast } from '../components/Toast'
import NewAppointmentModal from '../components/NewAppointmentModal'
import VisitorCategoryBadge, { normalizeVisitorCategory } from '../components/VisitorCategoryBadge'
import VisitorAvatar, { buildPhotoMapByMobile } from '../components/VisitorAvatar'

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────
const PURPOSE_OPTIONS = [
  'Business Meeting',
  'Interview',
  'Delivery',
  'Maintenance',
  'Personal Visit',
  'Government / Audit',
  'Other',
]

const STATUS_FILTERS = ['All', 'Pending', 'Approved', 'Arrived', 'Done', 'Cancelled']

const STATUS_META = {
  pending:   { label: '⏳ Pending Host Approval', cls: 'badge-warning' },
  approved:  { label: '✅ Approved by Host',      cls: 'badge-success' },
  arrived:   { label: 'Arrived at Gate',          cls: 'badge-info'    },
  done:      { label: 'Checked In / Badge Issued', cls: 'badge-success' },
  cancelled: { label: 'Cancelled',                cls: 'badge-danger'  },
  rejected:  { label: '❌ Rejected by Host',      cls: 'badge-danger'  },
}

const EMPTY_FORM = {
  visitor_name: '',
  mobile: '',
  company: '',
  employee_id: '',
  employee_name: '',
  purpose: '',
  scheduled_at: '',
  notes: '',
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
const fmtDateTime = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// EmployeeSearch  — debounced typeahead dropdown
// ─────────────────────────────────────────────────────────────────────────────
function EmployeeSearch({ value, onChange }) {
  const [query, setQuery]     = useState(value?.name || '')
  const [results, setResults] = useState([])
  const [open, setOpen]       = useState(false)
  const [loading, setLoading] = useState(false)
  const debounceRef           = useRef(null)
  const wrapRef               = useRef(null)

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const searchEmployees = useCallback((q) => {
    clearTimeout(debounceRef.current)
    if (!q.trim()) { setResults([]); setOpen(false); return }
    debounceRef.current = setTimeout(async () => {
      setLoading(true)
      try {
        const res  = await employeesApi.getAll(q)
        const list = res.data?.employees || res.data || []
        setResults(list)
        setOpen(true)
      } catch {
        setResults([])
      } finally {
        setLoading(false)
      }
    }, 300)
  }, [])

  const handleInput = (e) => {
    const q = e.target.value
    setQuery(q)
    if (!q) onChange({ id: '', name: '' })
    searchEmployees(q)
  }

  const select = (emp) => {
    setQuery(emp.name)
    onChange({ id: emp.id, name: emp.name })
    setOpen(false)
    setResults([])
  }

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <div className="input-icon-wrap">
        <User size={14} className="input-icon" />
        <input
          type="text"
          className="form-input"
          placeholder="Search employee\u2026"
          value={query}
          onChange={handleInput}
          onFocus={() => { if (query && results.length) setOpen(true) }}
          autoComplete="off"
        />
        {loading && <Loader2 size={14} className="input-icon-right spin" />}
      </div>

      {open && results.length > 0 && (
        <ul
          style={{
            position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50,
            background: '#fff', border: '1px solid #e5e7eb', borderRadius: 6,
            boxShadow: '0 4px 12px rgba(0,0,0,.1)', maxHeight: 200,
            overflowY: 'auto', margin: '2px 0', padding: 0, listStyle: 'none',
          }}
        >
          {results.map((emp) => {
            const empStatus = localStorage.getItem(`vms_emp_status_${emp.id}`) || 'available'
            const statusLabel = empStatus === 'in_meeting' ? '🟡 In Meeting' : empStatus === 'busy' ? '🔴 Busy' : empStatus === 'out_of_office' ? '⚪ Out of Office' : '🟢 Available'
            const statusColor = empStatus === 'in_meeting' ? '#b45309' : empStatus === 'busy' ? '#dc2626' : empStatus === 'out_of_office' ? '#64748b' : '#059669'

            return (
              <li
                key={emp.id}
                onClick={() => select(emp)}
                style={{
                  padding: '8px 12px', cursor: 'pointer', fontSize: 13, borderBottom: '1px solid #f3f4f6',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                }}
                onMouseEnter={e => (e.currentTarget.style.background = '#f9fafb')}
                onMouseLeave={e => (e.currentTarget.style.background = '')}
              >
                <div>
                  {emp.branchName && (
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#3730a3', background: '#eef2ff', padding: '1px 6px', borderRadius: 999, marginRight: 6 }}>
                      {emp.branchName}
                    </span>
                  )}
                  <span style={{ fontWeight: 600 }}>{emp.name}</span>
                  {emp.department && (
                    <span style={{ color: '#6b7280', marginLeft: 6 }}>· {emp.department}</span>
                  )}
                </div>
                <span style={{ fontSize: 11, fontWeight: 600, color: statusColor }}>
                  {statusLabel}
                </span>
              </li>
            )
          })}
        </ul>
      )}

      {open && results.length === 0 && !loading && query && (
        <div
          style={{
            position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50,
            background: '#fff', border: '1px solid #e5e7eb', borderRadius: 6,
            padding: '10px 12px', fontSize: 13, color: '#9ca3af',
            boxShadow: '0 4px 12px rgba(0,0,0,.1)',
          }}
        >
          No employees found
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// StatusBadge
// ─────────────────────────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const meta = STATUS_META[status?.toLowerCase()] || { label: status || 'Unknown', cls: '' }
  return <span className={`badge ${meta.cls}`}>{meta.label}</span>
}

// ─────────────────────────────────────────────────────────────────────────────
// PreAppointment page
// ─────────────────────────────────────────────────────────────────────────────
export default function PreAppointment() {
  const navigate = useNavigate()
  const toast = useToast()

  // ── Form state ──────────────────────────────────────────────────────────────
  const [form, setForm]             = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError]   = useState('')
  const [showModal, setShowModal]   = useState(false)

  // ── List state ──────────────────────────────────────────────────────────────
  const [appointments, setAppointments]   = useState([])
  const [recentVisitors, setRecentVisitors] = useState([])
  const [loading, setLoading]             = useState(false)
  const [statusFilter, setStatusFilter]   = useState('All')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [dateFilter, setDateFilter]       = useState('')
  const [actionLoading, setActionLoading] = useState({}) // { [id]: statusString }

  // ── Fetch appointments + recent visitors for badge reprint ────────────────
  const fetchAppointments = useCallback(async () => {
    setLoading(true)
    try {
      const params = {}
      if (statusFilter !== 'All') params.status = statusFilter.toLowerCase()
      if (dateFilter) params.date = dateFilter
      const [apptRes, visRes] = await Promise.allSettled([
        appointmentsApi.getAll(params),
        visitorsApi.getAll({ page: 1, pageSize: 200 })
      ])
      if (apptRes.status === 'fulfilled') {
        setAppointments(apptRes.value.data?.appointments || apptRes.value.data || [])
      } else {
        throw apptRes.reason
      }
      if (visRes.status === 'fulfilled') {
        setRecentVisitors(Array.isArray(visRes.value.data) ? visRes.value.data : [])
      }
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load appointments', 'error')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, dateFilter, toast])

  useEffect(() => { fetchAppointments() }, [fetchAppointments])

  // ── Form helpers ────────────────────────────────────────────────────────────
  const setField = (key, val) => setForm(prev => ({ ...prev, [key]: val }))

  const handleMobileChange = async (val) => {
    setField('mobile', val)
    const clean = val.replace(/\D/g, '')
    if (clean.length === 10) {
      try {
        const res = await visitorsApi.search(clean)
        const list = res.data || []
        if (list.length > 0) {
          const prev = list[0]
          setForm(p => ({
            ...p,
            mobile: val,
            visitor_name: p.visitor_name || prev.name || '',
            company: p.company || prev.company || '',
          }))
          toast(`Returning visitor: ${prev.name} auto-filled!`, 'info')
        }
      } catch {}
    }
  }

  const validate = () => {
    if (!form.visitor_name.trim()) return 'Visitor name is required.'
    if (!form.employee_id) return 'Host Person to meet is required.'
    if (!form.scheduled_at) return 'Scheduled date & time is required.'
    return ''
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const err = validate()
    if (err) { setFormError(err); return }
    setFormError('')
    setSubmitting(true)
    try {
      const payload = {
        visitorName:    form.visitor_name.trim(),
        visitorMobile:  form.mobile.trim(),
        visitorCompany: form.company.trim(),
        employeeId:     form.employee_id ? parseInt(form.employee_id) : null,
        purpose:        form.purpose || undefined,
        scheduledAt:    new Date(form.scheduled_at).toISOString(),
        notes:          form.notes.trim() || undefined,
      }
      await appointmentsApi.create(payload)
      toast('Appointment scheduled successfully!', 'success')
      setForm(EMPTY_FORM)
      setShowModal(false)
      fetchAppointments()
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to create appointment', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const resetForm = () => { setForm(EMPTY_FORM); setFormError('') }

  // ── Action helpers ──────────────────────────────────────────────────────────
  const updateStatus = async (id, status, label) => {
    setActionLoading(prev => ({ ...prev, [id]: status }))
    try {
      if (status.toLowerCase() === 'approved') {
        await appointmentsApi.approve(id)
      } else if (status.toLowerCase() === 'rejected') {
        await appointmentsApi.reject(id)
      } else {
        await appointmentsApi.updateStatus(id, status)
      }
      toast(`Appointment marked as ${label}.`, 'success')
      fetchAppointments()
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to update status', 'error')
    } finally {
      setActionLoading(prev => { const n = { ...prev }; delete n[id]; return n })
    }
  }

  const findMatchingVisitor = (apt, list) => {
    const mob = (apt.visitorMobile || apt.mobile || '').replace(/\D/g, '')
    const name = (apt.visitorName || apt.visitor_name || '').trim().toLowerCase()
    const empId = apt.employeeId ? String(apt.employeeId) : ''

    const candidates = (list || []).filter(v => {
      const vMob = (v.mobile || '').replace(/\D/g, '')
      const vName = (v.name || v.visitorName || '').trim().toLowerCase()
      if (mob && vMob === mob) return true
      if (!mob && name && vName === name) return true
      return false
    })
    if (candidates.length === 0) return null

    // Prefer same host employee and latest check-in
    const exactHost = candidates.filter(v => empId && String(v.employeeId || '') === empId)
    const pool = exactHost.length > 0 ? exactHost : candidates
    return pool.sort((a, b) => new Date(b.checkIn || b.createdAt || 0) - new Date(a.checkIn || a.createdAt || 0))[0]
  }

  const handlePrintBadge = async (apt) => {
    const syncMatch = findMatchingVisitor(apt, recentVisitors)
    if (syncMatch?.badgeCode) {
      window.open(`/b/${syncMatch.badgeCode}`, '_blank')
      return
    }

    setActionLoading(prev => ({ ...prev, [apt.id]: 'badge' }))
    try {
      const q = (apt.visitorMobile || apt.visitorName || '').trim()
      if (!q) {
        toast('Visitor record not found for badge printing.', 'warning')
        return
      }
      const res = await visitorsApi.search(q)
      const list = Array.isArray(res.data) ? res.data : []
      const match = findMatchingVisitor(apt, list) || list[0]
      if (match?.badgeCode) {
        const win = window.open(`/b/${match.badgeCode}`, '_blank')
        if (!win) navigate(`/b/${match.badgeCode}`)
      } else {
        toast('Checked-in badge record not found yet.', 'warning')
      }
    } catch {
      toast('Could not load visitor badge for reprinting.', 'error')
    } finally {
      setActionLoading(prev => { const n = { ...prev }; delete n[apt.id]; return n })
    }
  }

  const handleCancel = async (id) => {
    if (!window.confirm('Cancel this appointment?')) return
    setActionLoading(prev => ({ ...prev, [id]: 'cancel' }))
    try {
      await appointmentsApi.updateStatus(id, 'cancelled')
      toast('Appointment cancelled.', 'warning')
      fetchAppointments()
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to cancel', 'error')
    } finally {
      setActionLoading(prev => { const n = { ...prev }; delete n[id]; return n })
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="erp-page-container animate-in">
      {/* ── Page Header / Top Bar ── */}
      <div className="erp-page-top-bar" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 8,
            background: '#ecfdf5', color: '#059669',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: '1px solid #a7f3d0'
          }}>
            <CalendarClock size={20} />
          </div>
          <div>
            <h2 className="erp-page-heading" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>
             Appoinment's 
            </h2>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
              Pre-scheduled bookings, host approvals, and gate passes
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="erp-count-badge">{appointments.length} Total</span>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowModal(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              height: 36,
              padding: '0 14px',
              fontWeight: 800,
              fontSize: '0.82rem',
              background: '#0f766e',
              borderColor: '#0f766e',
              borderRadius: 8
            }}
          >
            <Plus size={14} /> Register Walk-In Visitor
          </button>
        </div>
      </div>

      {/* ══════════════════════ EXTERNAL VISITOR FORM ONLY (NO SHARE LINK / INTERNAL ON RECEPTION) ══════════════════════ */}
      <NewAppointmentModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        lockedCategory="External"
        scheduleOnly={true}
        title="External Visitor — Form Fillup"
        onSuccess={(createdAppt) => {
          setShowModal(false)
          const willRefetchViaEffect = statusFilter !== 'All' || Boolean(dateFilter)
          setStatusFilter('All')
          setCategoryFilter('All')
          setDateFilter('')
          if (createdAppt?.id) {
            setAppointments(prev => [createdAppt, ...prev.filter(a => a.id !== createdAppt.id)])
          }
          if (!willRefetchViaEffect) {
            fetchAppointments()
          }
        }}
      />

      {/* ══════════════════════ APPOINTMENTS TABLE ══════════════════════ */}
      <div className="card" style={{ background: '#ffffff', borderRadius: 8, border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
        <div className="card-header" style={{ padding: '14px 18px', borderBottom: '1px solid #f1f5f9' }}>
          <div className="card-title-row">
            <Calendar size={18} />
            <h2 className="card-title">All Appointments</h2>
          </div>
          <button
            className="btn btn-ghost btn-sm"
            onClick={fetchAppointments}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            Refresh
          </button>
        </div>

        {/* Filters — Single Row Layout */}
        <div className="filter-bar" style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '10px 16px',
          background: '#f8fafc',
          borderBottom: '1px solid #e2e8f0'
        }}>
          {/* Left: Status Filter Pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'nowrap' }}>
            <Filter size={14} style={{ color: '#64748b', marginRight: 4, flexShrink: 0 }} />
            {STATUS_FILTERS.map(s => (
              <button
                key={s}
                className={`filter-chip${statusFilter === s ? ' active' : ''}`}
                onClick={() => setStatusFilter(s)}
                type="button"
              >
                {s}
              </button>
            ))}
          </div>

          {/* Right: Category & Date Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <select
              className="form-select form-select-sm"
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              style={{ height: 32, fontSize: '0.78rem', width: 145 }}
              title="Filter by visitor category"
            >
              <option value="All">All Categories</option>
              <option value="External">External Visitor</option>
              <option value="Internal">Fujifilm Overseas Visitor</option>
            </select>
            <div className="input-icon-wrap" style={{ width: 165 }}>
              <Calendar size={14} className="input-icon" />
              <input
                type="date"
                className="form-input form-input-sm"
                value={dateFilter}
                onChange={e => setDateFilter(e.target.value)}
                title="Filter by date"
                style={{ height: 32, fontSize: '0.8rem' }}
              />
            </div>
            {dateFilter && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setDateFilter('')}
                type="button"
                style={{ height: 32, fontSize: '0.75rem', whiteSpace: 'nowrap', padding: '0 8px' }}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="table-wrapper">
          {loading ? (
            <div className="table-empty">
              <Loader2 size={28} className="spin" />
              <span>Loading appointments\u2026</span>
            </div>
          ) : appointments.length === 0 ? (
            <div className="table-empty">
              <Calendar size={36} style={{ opacity: 0.3 }} />
              <span>No appointments found</span>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 50 }}>Photo</th>
                  <th>Name / Company</th>
                  <th>Category / Mobile / Purpose</th>
                  <th>Host / Location</th>
                  <th>Scheduled At</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {appointments
                  .filter(apt => categoryFilter === 'All' || normalizeVisitorCategory(apt.visitorCategory) === categoryFilter)
                  .map((apt) => {
                  const busy        = actionLoading[apt.id]
                  const st          = (apt.status || 'pending').toLowerCase()
                  const isPending   = st === 'pending'
                  const isApproved  = st === 'approved'
                  const isArrived   = st === 'arrived'
                  const isDone      = st === 'done'
                  const isCancelled = st === 'cancelled'
                  const isRejected  = st === 'rejected'

                  return (
                    <tr key={apt.id}>
                      <td style={{ width: 50 }}>
                        <VisitorAvatar
                          src={apt.photoBase64 || apt.photoUrl}
                          mobile={apt.visitorMobile || apt.mobile}
                          photoMap={buildPhotoMapByMobile(recentVisitors, appointments)}
                          name={apt.visitorName || apt.visitor_name}
                          size={34}
                        />
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{apt.visitorName || apt.visitor_name}</div>
                        {(apt.visitorCompany || apt.company) && (
                          <div style={{ fontSize: 12, color: '#6b7280', marginTop: 1 }}>{apt.visitorCompany || apt.company}</div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-start' }}>
                          <VisitorCategoryBadge category={apt.visitorCategory} size="xs" />
                          <span style={{ fontSize: 12, fontWeight: 600, color: '#1e293b', fontVariantNumeric: 'tabular-nums' }}>
                            {apt.visitorMobile || apt.mobile || '—'}
                          </span>
                          <span style={{ fontSize: 11.5, color: '#64748b' }}>
                            {apt.purpose || '—'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>
                          {apt.employeeName || apt.employee_name || apt.employee?.name || '—'}
                        </div>
                        <div style={{ fontSize: 11, color: '#3730a3', fontWeight: 600, marginTop: 2 }}>
                          {apt.branchName || 'HO Common'}
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div>{fmtDateTime(apt.scheduledAt || apt.scheduled_at)}</div>
                        {normalizeVisitorCategory(apt.visitorCategory) === 'Internal' && (apt.tripFromDate || apt.tripToDate || apt.tripTiming) && (
                          <div style={{ fontSize: 11, color: '#4338ca', fontWeight: 700, marginTop: 2 }}>
                            Trip: {apt.tripFromDate ? new Date(apt.tripFromDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : ''}
                            {apt.tripToDate ? ` → ${new Date(apt.tripToDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}` : ''}
                            {apt.tripTiming ? ` • ${apt.tripTiming}` : ''}
                          </div>
                        )}
                      </td>
                      <td><StatusBadge status={apt.status} /></td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div className="action-btns" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'nowrap' }}>
                          {/* If pending: Reception CANNOT approve. Must be approved by host employee! */}
                          {isPending && (
                            <span style={{
                              fontSize: '0.7rem',
                              color: '#b45309',
                              background: '#fef3c7',
                              border: '1px solid #fde68a',
                              padding: '3px 7px',
                              borderRadius: 5,
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4
                            }} title="Waiting for Host Approval">
                              <Clock size={11} color="#d97706" /> Waiting
                            </span>
                          )}

                          {/* If approved by host: link to Check-In Desk */}
                          {isApproved && (
                            <button
                              type="button"
                              className="btn btn-xs"
                              onClick={() => navigate('/checkin')}
                              title="Go to Check-In Desk"
                              style={{
                                background: '#059669',
                                border: '1px solid #059669',
                                color: '#ffffff',
                                fontWeight: 700,
                                fontSize: '0.72rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '3px 8px',
                                borderRadius: 5,
                                lineHeight: 1.2
                              }}
                            >
                              <LogIn size={12} /> Check In
                            </button>
                          )}

                          {/* Mark Done — if arrived */}
                          {isArrived && (
                            <button
                              type="button"
                              className="btn btn-xs"
                              disabled={!!busy}
                              onClick={() => updateStatus(apt.id, 'done', 'Done')}
                              title="Mark Done"
                              style={{
                                background: '#16a34a',
                                border: '1px solid #16a34a',
                                color: '#ffffff',
                                fontWeight: 700,
                                fontSize: '0.72rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '3px 7px',
                                borderRadius: 5,
                                lineHeight: 1.2
                              }}
                            >
                              {busy === 'done'
                                ? <Loader2 size={12} className="spin" />
                                : <CheckCircle2 size={12} />}
                              Done
                            </button>
                          )}

                          {/* Reprint Badge — for already checked-in visitors */}
                          {(isArrived || isDone || st === 'completed') && (
                            <button
                              type="button"
                              className="btn btn-xs"
                              disabled={!!busy}
                              onClick={() => handlePrintBadge(apt)}
                              title="Print Visitor Badge"
                              style={{
                                background: '#2563eb',
                                border: '1px solid #2563eb',
                                color: '#ffffff',
                                fontWeight: 700,
                                fontSize: '0.72rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '3px 8px',
                                borderRadius: 5,
                                lineHeight: 1.2
                              }}
                            >
                              {busy === 'badge'
                                ? <Loader2 size={12} className="spin" />
                                : <Printer size={12} />}
                              Badge
                            </button>
                          )}

                          {/* Cancel — available for pending or approved */}
                          {!isDone && !isCancelled && !isRejected && st !== 'completed' && (
                            <button
                              type="button"
                              className="btn btn-xs"
                              disabled={!!busy}
                              onClick={() => handleCancel(apt.id)}
                              title="Cancel Appointment"
                              style={{
                                background: '#dc2626',
                                border: '1px solid #dc2626',
                                color: '#ffffff',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: 26,
                                height: 24,
                                padding: 0,
                                borderRadius: 5
                              }}
                            >
                              {busy === 'cancel'
                                ? <Loader2 size={12} className="spin" />
                                : <XCircle size={13} />}
                            </button>
                          )}

                          {(isCancelled || isRejected) && (
                            <span style={{ fontSize: 12, color: '#9ca3af' }}>—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
