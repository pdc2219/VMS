import { useState, useEffect, useRef, useCallback } from 'react'
import {
  CalendarClock, User, Phone, Mail, Building2, Briefcase,
  Clock, Calendar, FileText, Users, X, AlertCircle, CheckCircle2,
  ChevronDown, Search, Sparkles, Send, Loader2, ShieldCheck, MapPin
} from 'lucide-react'
import { appointmentsApi, employeesApi, branchesApi } from '../api/client'
import { useToast } from './Toast'
import { getLocalTodayStr } from '../utils/date'
import { lookupVisitorByMobile } from '../utils/visitorLookup'

export const STANDARD_PURPOSES = [
  'Business Meeting',
  'Interview',
  'Vendor / Supplier',
  'Delivery / Courier',
  'Maintenance / Repair',
  'Client Visit',
  'Audit / Government',
  'Personal Visit',
  'Other'
]

// ── Searchable Host Employee Dropdown (All branches ordered by branch) ──
function EmployeeSelect({ value, onChange, disabled = false, defaultEmployee = null }) {
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState(defaultEmployee || null)
  const wrapperRef = useRef(null)
  const debounceRef = useRef(null)
  const initializedEmpRef = useRef(false)

  useEffect(() => {
    if (!value && !defaultEmployee) setSelected(null)
  }, [value, defaultEmployee])

  const fetchEmployees = useCallback((q) => {
    setLoading(true)
    employeesApi.getAll(q)
      .then(r => {
        const list = r.data?.employees || r.data || []
        setOptions(Array.isArray(list) ? list : [])
      })
      .catch(() => setOptions([]))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (defaultEmployee && !initializedEmpRef.current) {
      initializedEmpRef.current = true
      setSelected(defaultEmployee)
      if (defaultEmployee.id) onChange(defaultEmployee.id, defaultEmployee.name)
    }
  }, [defaultEmployee])

  useEffect(() => {
    if (open) fetchEmployees('')
  }, [open, fetchEmployees])

  useEffect(() => {
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      if (open) fetchEmployees(query)
    }, 250)
    return () => clearTimeout(debounceRef.current)
  }, [query, open, fetchEmployees])

  useEffect(() => {
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const select = (emp) => {
    setSelected(emp)
    onChange(emp.id || emp._id, emp.name)
    setQuery('')
    setOpen(false)
  }

  const clear = (e) => {
    e.stopPropagation()
    setSelected(null)
    onChange('', '')
    setQuery('')
  }

  if (disabled && selected) {
    return (
      <div className="form-input" style={{ background: '#f8fafc', color: '#1e293b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
        <User size={15} color="#059669" />
        <span>{selected.branchName ? `[${selected.branchName}] ` : ''}{selected.name} {selected.department ? `(${selected.department})` : ''}</span>
      </div>
    )
  }

  return (
    <div ref={wrapperRef} style={{ position: 'relative' }}>
      <div
        className="form-input"
        style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', userSelect: 'none' }}
        onClick={() => setOpen(o => !o)}
      >
        {selected ? (
          <>
            <span style={{ flex: 1, fontSize: '0.875rem', fontWeight: 600, color: '#0f172a' }}>
              {selected.branchName ? `[${selected.branchName}] ` : ''}{selected.name} {selected.department ? `· ${selected.department}` : ''}
            </span>
            <button
              type="button"
              onClick={clear}
              style={{ background: 'none', border: 'none', padding: 2, display: 'flex', color: '#94a3b8', cursor: 'pointer' }}
              title="Change host"
            >
              <X size={14} />
            </button>
          </>
        ) : (
          <>
            <span style={{ flex: 1, color: '#94a3b8', fontSize: '0.875rem' }}>Select host employee to meet…</span>
            <ChevronDown size={14} color="#94a3b8" />
          </>
        )}
      </div>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0,
          background: '#ffffff', border: '1px solid #cbd5e1',
          borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
          zIndex: 9999, maxHeight: 260, display: 'flex', flexDirection: 'column'
        }}>
          <div style={{ padding: '8px 10px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 8, background: '#f8fafc' }}>
            <Search size={14} color="#64748b" />
            <input
              type="text"
              autoFocus
              placeholder="Search by name, department, phone..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              style={{ border: 'none', background: 'transparent', outline: 'none', fontSize: '0.85rem', width: '100%', color: '#0f172a' }}
            />
          </div>

          <div style={{ overflowY: 'auto', flex: 1, maxHeight: 210 }}>
            {loading ? (
              <div style={{ padding: '16px', textAlign: 'center', color: '#64748b', fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <Loader2 size={14} className="animate-spin" /> Loading employees...
              </div>
            ) : options.length === 0 ? (
              <div style={{ padding: '16px', textAlign: 'center', color: '#94a3b8', fontSize: '0.8rem' }}>
                No host employees found
              </div>
            ) : (
              options.map(emp => {
                const empStatus = localStorage.getItem(`vms_emp_status_${emp.id}`) || 'available'
                const statusColor = empStatus === 'in_meeting' ? '#d97706' : empStatus === 'busy' ? '#dc2626' : empStatus === 'out_of_office' ? '#64748b' : '#059669'
                const statusLabel = empStatus === 'in_meeting' ? 'In Meeting' : empStatus === 'busy' ? 'Busy' : empStatus === 'out_of_office' ? 'Out of Office' : 'Available'

                return (
                  <div
                    key={emp.id}
                    onClick={() => select(emp)}
                    style={{
                      padding: '8px 12px',
                      cursor: 'pointer',
                      borderBottom: '1px solid #f1f5f9',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      transition: 'background 0.15s',
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = '#f0fdf4'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <div>
                      <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {emp.branchName && (
                          <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#3730a3', background: '#eef2ff', padding: '1px 6px', borderRadius: 999 }}>
                            {emp.branchName}
                          </span>
                        )}
                        <span>{emp.name}</span>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        {emp.department || 'Staff'} {emp.email ? `· ${emp.email}` : ''}
                      </div>
                    </div>
                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      color: statusColor,
                      background: `${statusColor}15`,
                      padding: '2px 8px',
                      borderRadius: 999,
                      border: `1px solid ${statusColor}30`
                    }}>
                      ● {statusLabel}
                    </span>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Accompanying Visitors Fields (Name Compulsory) ──────────────
function AccompanyingVisitorsFields({ count, list, onChange, errorMessage = null }) {
  if (count <= 1) return null
  const extraCount = count - 1

  const updateItem = (index, field, value) => {
    const next = [...list]
    while (next.length <= index) next.push({ name: '' })
    next[index] = { ...next[index], [field]: value }
    onChange(next)
  }

  return (
    <div style={{
      gridColumn: '1 / -1',
      background: '#f8fafc',
      border: errorMessage ? '1.5px solid #ef4444' : '1.5px solid #e2e8f0',
      borderRadius: 8,
      padding: '12px 14px',
      marginTop: 4
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
        flexWrap: 'wrap',
        gap: 6
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', fontWeight: 700, color: '#1e293b' }}>
          <Users size={14} color="#059669" />
          <span>Accompanying Visitors ({extraCount} {extraCount === 1 ? 'Person' : 'Persons'})</span>
        </div>
        <span style={{ fontSize: '0.72rem', color: '#dc2626', fontWeight: 700, background: '#fef2f2', border: '1px solid #fecaca', padding: '2px 8px', borderRadius: 4 }}>
          Name Compulsory *
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {Array.from({ length: extraCount }).map((_, idx) => {
          const item = list[idx] || { name: '' }
          const missing = errorMessage && !(item.name || '').trim()
          return (
            <div key={idx} style={{
              background: '#ffffff',
              border: missing ? '1px solid #ef4444' : '1px solid #cbd5e1',
              borderRadius: 6,
              padding: '8px 10px'
            }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569', marginBottom: 5 }}>
                Visitor #{idx + 2} Name <span style={{ color: '#ef4444' }}>*</span>
              </div>
              <input
                type="text"
                className={`form-input ${missing ? 'input-error' : ''}`}
                style={{ height: 34, fontSize: '0.82rem', padding: '4px 8px', width: '100%' }}
                placeholder={`Enter Visitor #${idx + 2} Full Name *`}
                value={item.name || ''}
                onChange={e => updateItem(idx, 'name', e.target.value)}
                required
              />
            </div>
          )
        })}
      </div>
      {errorMessage && (
        <div style={{ color: '#ef4444', fontSize: '0.74rem', fontWeight: 600, marginTop: 6 }}>
          {errorMessage}
        </div>
      )}
    </div>
  )
}

// ── UNIFIED NEW APPOINTMENT MODAL ─────────────────────────────
export default function NewAppointmentModal({
  isOpen,
  onClose,
  onSuccess,
  defaultEmployee = null,
  initialData = {},
  isWalkInDefault = false,
  scheduleOnly = false,
  lockedCategory = null,
  autoApprove = false,
  embedded = false,
  title = "New Appointment / Visit Request"
}) {
  const toast = useToast()
  const [submitting, setSubmitting] = useState(false)
  const [timingMode, setTimingMode] = useState(scheduleOnly ? 'later' : (isWalkInDefault ? 'now' : 'later')) // 'now' | 'later'
  const [visitorCategory, setVisitorCategory] = useState(
    String(lockedCategory || initialData?.visitorCategory || '').toLowerCase() === 'internal' ? 'Internal' : 'External'
  )
  const isInternal = visitorCategory === 'Internal'
  const [accompanying, setAccompanying] = useState([])
  const [branches, setBranches] = useState([])

  const [form, setForm] = useState({
    visitorName: '',
    mobile: '',
    email: '',
    company: '',
    branchId: defaultEmployee?.branchId ? String(defaultEmployee.branchId) : (localStorage.getItem('vms_branch_id') || ''),
    employeeId: defaultEmployee?.id || '',
    employeeName: defaultEmployee?.name || '',
    purpose: 'Business Meeting',
    customPurpose: '',
    expectedDurationMinutes: 60,
    customDurationMinutes: '90',
    scheduledDate: getLocalTodayStr(),
    scheduledTime: new Date(Date.now() + 30 * 60 * 1000).toTimeString().slice(0, 5),
    tripFromDate: getLocalTodayStr(),
    tripToDate: getLocalTodayStr(),
    tripTiming: '09:30 AM - 06:00 PM',
    totalVisitors: 1,
    notes: '',
  })

  const [formErrors, setFormErrors] = useState({})
  const [lookingUpMobile, setLookingUpMobile] = useState(false)
  const [returningVisitor, setReturningVisitor] = useState(null)
  const initializedRef = useRef(false)
  const latestMobileRef = useRef('')
  const autofilledRef = useRef({ mobile: '', visitorName: '', email: '', company: '' })

  const handleTotalChange = (val) => {
    const count = Math.max(1, parseInt(val) || 1)
    setForm(p => ({ ...p, totalVisitors: count }))
    const extraCount = Math.max(0, count - 1)
    setAccompanying(prev => {
      const next = [...prev]
      if (next.length < extraCount) {
        while (next.length < extraCount) next.push({ name: '' })
      } else {
        next.splice(extraCount)
      }
      return next
    })
  }

  useEffect(() => {
    if (!isOpen) return
    branchesApi.getAll()
      .then(r => {
        const active = (r.data || []).filter(b => b.isActive !== false)
        setBranches(active)
        if (active.length > 0) {
          const def = active.find(b => (b.name || '').trim().toLowerCase() === 'ho common') || active[0]
          setForm(p => (p.branchId ? p : { ...p, branchId: String(def.id) }))
        }
      })
      .catch(() => setBranches([]))
  }, [isOpen])

  useEffect(() => {
    if (isOpen && !initializedRef.current) {
      initializedRef.current = true
      const now = new Date()
      const futureTime = new Date(Date.now() + 30 * 60 * 1000)
      setForm({
        visitorName: initialData?.visitorName || initialData?.name || '',
        mobile: initialData?.mobile || initialData?.visitorMobile || '',
        email: initialData?.email || initialData?.visitorEmail || '',
        company: initialData?.company || initialData?.visitorCompany || '',
        branchId: defaultEmployee?.branchId
          ? String(defaultEmployee.branchId)
          : (initialData?.branchId ? String(initialData.branchId) : (localStorage.getItem('vms_branch_id') || '')),
        employeeId: defaultEmployee?.id || initialData?.employeeId || '',
        employeeName: defaultEmployee?.name || initialData?.employeeName || '',
        purpose: initialData?.purpose || 'Business Meeting',
        customPurpose: '',
        expectedDurationMinutes: initialData?.expectedDurationMinutes || 60,
        customDurationMinutes: '90',
        scheduledDate: getLocalTodayStr(),
        scheduledTime: futureTime.toTimeString().slice(0, 5),
        tripFromDate: getLocalTodayStr(),
        tripToDate: getLocalTodayStr(),
        tripTiming: '09:30 AM - 06:00 PM',
        totalVisitors: initialData?.totalVisitors || 1,
        notes: initialData?.notes || '',
      })
      setAccompanying([])
      setTimingMode(scheduleOnly ? 'later' : (isWalkInDefault ? 'now' : 'later'))
      setVisitorCategory(String(lockedCategory || initialData?.visitorCategory || '').toLowerCase() === 'internal' ? 'Internal' : 'External')
      setFormErrors({})
      setLookingUpMobile(false)
      setReturningVisitor(null)
      const initMob = String(initialData?.mobile || initialData?.visitorMobile || '').replace(/\D/g, '').slice(0, 10)
      latestMobileRef.current = initMob
      autofilledRef.current = { mobile: '', visitorName: '', email: '', company: '' }
    }
    if (!isOpen) {
      initializedRef.current = false
      latestMobileRef.current = ''
      setLookingUpMobile(false)
      setReturningVisitor(null)
    }
  }, [isOpen])

  if (!isOpen) return null

  const handleMobileChange = async (val) => {
    const cleaned = val.replace(/\D/g, '').slice(0, 10)
    latestMobileRef.current = cleaned
    if (formErrors.mobile) setFormErrors(p => ({ ...p, mobile: null }))

    if (cleaned.length < 10) {
      setLookingUpMobile(false)
      setReturningVisitor(null)
      const prevAuto = autofilledRef.current
      if (prevAuto.mobile) {
        setForm(p => ({
          ...p,
          mobile: cleaned,
          visitorName: p.visitorName === prevAuto.visitorName ? '' : p.visitorName,
          email: p.email === prevAuto.email ? '' : p.email,
          company: p.company === prevAuto.company ? '' : p.company,
        }))
        autofilledRef.current = { mobile: '', visitorName: '', email: '', company: '' }
      } else {
        setForm(p => ({ ...p, mobile: cleaned }))
      }
      return
    }

    setForm(p => ({ ...p, mobile: cleaned }))
    if (autofilledRef.current.mobile === cleaned) return

    setLookingUpMobile(true)
    setReturningVisitor(null)
    try {
      const match = await lookupVisitorByMobile(cleaned)
      if (latestMobileRef.current !== cleaned) return
      if (match?.found) {
        const prevAuto = autofilledRef.current
        setForm(p => ({
          ...p,
          mobile: cleaned,
          visitorName: (!p.visitorName || p.visitorName === prevAuto.visitorName) ? (match.visitorName || p.visitorName) : p.visitorName,
          email: (!p.email || p.email === prevAuto.email) ? (match.visitorEmail || p.email) : p.email,
          company: (!p.company || p.company === prevAuto.company) ? (match.visitorCompany || p.company) : p.company,
          branchId: (!p.branchId && !defaultEmployee?.branchId && match.branchId) ? String(match.branchId) : p.branchId,
        }))
        autofilledRef.current = {
          mobile: cleaned,
          visitorName: match.visitorName || '',
          email: match.visitorEmail || '',
          company: match.visitorCompany || '',
        }
        setReturningVisitor(match)
        if (match.visitorName) {
          setFormErrors(p => ({ ...p, visitorName: null }))
          toast(`Registered visitor "${match.visitorName}" details loaded!`, 'success')
        }
      }
    } catch {
      // Ignore lookup failures so manual entry keeps working smoothly
    } finally {
      if (latestMobileRef.current === cleaned) {
        setLookingUpMobile(false)
      }
    }
  }

  const validate = () => {
    const errs = {}
    if (!form.visitorName.trim()) errs.visitorName = 'Visitor full name is required'
    if (!form.mobile.trim() || form.mobile.trim().length !== 10) {
      errs.mobile = 'A valid 10-digit mobile number is required'
    }
    if (!isInternal && !form.employeeId) {
      errs.employeeId = 'Host employee is required to route approval'
    }
    if (!form.purpose) {
      errs.purpose = 'Purpose of visit is required'
    } else if (form.purpose === 'Other' && !form.customPurpose.trim()) {
      errs.customPurpose = 'Please specify the purpose of visit'
    }
    if (form.totalVisitors > 1) {
      const extraCount = form.totalVisitors - 1
      const missingIdx = []
      for (let i = 0; i < extraCount; i++) {
        if (!((accompanying[i]?.name || '').trim())) {
          missingIdx.push(i + 2)
        }
      }
      if (missingIdx.length > 0) {
        errs.accompanying = `Accompanying visitor name is compulsory (missing Visitor #${missingIdx.join(', #')})`
      }
    }
    if (isInternal) {
      if (timingMode === 'later') {
        if (!form.tripFromDate) errs.tripFromDate = 'From Date is required'
        if (!form.tripToDate) errs.tripToDate = 'To Date is required'
        if (form.tripFromDate && form.tripToDate && form.tripToDate < form.tripFromDate) {
          errs.tripToDate = 'To Date cannot be before From Date'
        }
        if (!form.tripTiming.trim()) errs.tripTiming = 'Trip Timing is required'
      }
    } else if (timingMode === 'later') {
      if (!form.scheduledDate) errs.scheduledDate = 'Date is required'
      if (!form.scheduledTime) errs.scheduledTime = 'Time is required'
    }
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validate()) {
      toast('Please fill in all required fields correctly', 'warning')
      return
    }

    setSubmitting(true)
    try {
      let scheduledAt = new Date()
      if (isInternal && timingMode === 'later') {
        scheduledAt = new Date(`${form.tripFromDate}T09:30`)
        if (isNaN(scheduledAt.getTime())) scheduledAt = new Date()
      } else if (timingMode === 'later') {
        scheduledAt = new Date(`${form.scheduledDate}T${form.scheduledTime}`)
        if (isNaN(scheduledAt.getTime())) scheduledAt = new Date()
      }

      const extraMembers = accompanying
        .filter(a => (a.name || '').trim())
        .map(a => (a.name || '').trim())

      let finalNotes = ''
      if (timingMode === 'now') {
        finalNotes = finalNotes ? `[Walk-In Arrival] ${finalNotes}` : '[Walk-In Arrival at Reception]'
      }
      if (extraMembers.length > 0) {
        const extraText = `Accompanying: ${extraMembers.join(', ')}`
        finalNotes = finalNotes ? `${finalNotes} | ${extraText}` : extraText
      }
      if (form.totalVisitors > 1) {
        finalNotes = `${finalNotes} [Total Visitors: ${form.totalVisitors}]`
      }

      const resolvedPurpose = form.purpose === 'Other'
        ? (form.customPurpose.trim() || 'Other')
        : form.purpose

      const resolvedDuration = form.expectedDurationMinutes === 'custom'
        ? Math.max(10, Math.min(720, parseInt(form.customDurationMinutes, 10) || 60))
        : (parseInt(form.expectedDurationMinutes, 10) || 60)

      const autoBranchId = form.branchId
        ? parseInt(form.branchId, 10)
        : (defaultEmployee?.branchId || (localStorage.getItem('vms_branch_id') ? parseInt(localStorage.getItem('vms_branch_id'), 10) : undefined))
      const payload = {
        visitorName: form.visitorName.trim(),
        visitorMobile: form.mobile.trim(),
        visitorEmail: form.email?.trim() || null,
        visitorCompany: isInternal ? null : (form.company.trim() || null),
        employeeId: (form.employeeId || defaultEmployee?.id) ? parseInt(form.employeeId || defaultEmployee.id, 10) : null,
        purpose: resolvedPurpose,
        scheduledAt: scheduledAt.toISOString(),
        notes: finalNotes || undefined,
        visitorCategory,
        branchId: autoBranchId,
        expectedDurationMinutes: resolvedDuration,
        autoApprove: Boolean(autoApprove),
        ...(returningVisitor?.photoBase64 ? { photoBase64: returningVisitor.photoBase64 } : {}),
        ...(isInternal && form.tripFromDate ? { tripFromDate: new Date(`${form.tripFromDate}T00:00:00`).toISOString() } : {}),
        ...(isInternal && form.tripToDate ? { tripToDate: new Date(`${form.tripToDate}T23:59:59`).toISOString() } : {}),
        ...(isInternal && form.tripTiming?.trim() ? { tripTiming: form.tripTiming.trim() } : {})
      }

      const res = await appointmentsApi.create(payload)
      const createdAppt = res.data?.appointment || res.data || {}

      toast(
        autoApprove
          ? 'Visit approved directly! Gate pass activated & sent.'
          : `Visit request submitted! Request sent to ${form.employeeName || 'host employee'} for approval.`,
        'success',
        6000
      )
      
      if (onSuccess) {
        onSuccess(createdAppt)
      }
      onClose()
    } catch (err) {
      console.error('Failed to create appointment:', err)
      toast(err.response?.data?.message || 'Failed to submit visit request. Please try again.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const formMarkup = (
        <form onSubmit={handleSubmit} noValidate>
          <div className="modal-body" style={{ padding: '18px 20px' }}>

            {/* Visitor Type Selector: Hidden when lockedCategory is passed (modal header already shows it) */}
            {!lockedCategory && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
              <button
                type="button"
                onClick={() => setVisitorCategory('External')}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: `2px solid ${!isInternal ? '#0f766e' : '#e2e8f0'}`,
                  background: !isInternal ? '#f0fdfa' : '#ffffff',
                  cursor: 'pointer',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: !isInternal ? '#0f766e' : '#f1f5f9',
                  color: !isInternal ? '#ffffff' : '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <Building2 size={16} />
                </div>
                <div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 800, color: !isInternal ? '#115e59' : '#334155' }}>
                    External Visitor
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Guest, Client, Vendor</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setVisitorCategory('Internal')}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: `2px solid ${isInternal ? '#4338ca' : '#e2e8f0'}`,
                  background: isInternal ? '#eef2ff' : '#ffffff',
                  cursor: 'pointer',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: isInternal ? '#4338ca' : '#f1f5f9',
                  color: isInternal ? '#ffffff' : '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <ShieldCheck size={16} />
                </div>
                <div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 800, color: isInternal ? '#312e81' : '#334155' }}>
                    Fujifilm Overseas Visitor
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Overseas / Group Staff</div>
                </div>
              </button>
            </div>
            )}

            {/* Visit Timing Pill Switcher (Hidden when scheduleOnly=true -> Schedule for Later form only) */}
            {!scheduleOnly && (
              <div style={{ marginBottom: 18, background: '#f1f5f9', padding: 4, borderRadius: 8, display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  onClick={() => setTimingMode('now')}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    padding: '8px 12px',
                    borderRadius: 6,
                    fontSize: '0.825rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: 'none',
                    background: timingMode === 'now' ? '#ffffff' : 'transparent',
                    color: timingMode === 'now' ? (isInternal ? '#4338ca' : '#0f766e') : '#64748b',
                    boxShadow: timingMode === 'now' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <Sparkles size={14} color={timingMode === 'now' ? (isInternal ? '#4338ca' : '#0f766e') : '#64748b'} />
                  Walk-In Visit (Arrived Right Now)
                </button>

                <button
                  type="button"
                  onClick={() => setTimingMode('later')}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    padding: '8px 12px',
                    borderRadius: 6,
                    fontSize: '0.825rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: 'none',
                    background: timingMode === 'later' ? '#ffffff' : 'transparent',
                    color: timingMode === 'later' ? (isInternal ? '#4338ca' : '#0f766e') : '#64748b',
                    boxShadow: timingMode === 'later' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <CalendarClock size={14} color={timingMode === 'later' ? (isInternal ? '#4338ca' : '#0f766e') : '#64748b'} />
                  Pre-Schedule for Later
                </button>
              </div>
            )}

            {branches.length > 0 && (
              <div className="form-group" style={{ marginBottom: 14 }}>
                <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><MapPin size={13} color="#4338ca" /> Branch / Location</span>
                  <span style={{ fontSize: '0.64rem', background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe', padding: '1px 7px', borderRadius: 999, fontWeight: 700 }}>DEFAULT SELECTED</span>
                </label>
                <select
                  className="form-input form-select"
                  value={form.branchId}
                  onChange={e => setForm(p => ({ ...p, branchId: e.target.value }))}
                >
                  {branches.map(b => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name} {b.code ? `(${b.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* ══ SEPARATE MODULE 1: EXTERNAL VISITOR FORM ═════════════════════════ */}
            {!isInternal ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
                {/* 1. Host Name (Hidden when logged-in Host fills the form since defaultEmployee is auto-used) */}
                {!defaultEmployee?.id && (
                  <div className="form-group" style={{ margin: 0, gridColumn: '1 / -1' }}>
                    <label className="form-label required" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                      <Briefcase size={13} color="#059669" /> Host Name
                    </label>
                    <EmployeeSelect
                      value={form.employeeId}
                      onChange={(id, name) => {
                        setForm(p => ({ ...p, employeeId: id, employeeName: name }))
                        if (formErrors.employeeId) setFormErrors(p => ({ ...p, employeeId: null }))
                      }}
                      disabled={Boolean(defaultEmployee?.id)}
                      defaultEmployee={defaultEmployee}
                    />
                    {formErrors.employeeId && <span style={{ color: '#ef4444', fontSize: '0.72rem', marginTop: 3, display: 'block' }}>{formErrors.employeeId}</span>}
                  </div>
                )}

                {/* 2. Mobile No */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label required" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <Phone size={13} color="#0f766e" /> Mobile No
                  </label>
                  <input
                    type="tel"
                    className={`form-input ${formErrors.mobile ? 'input-error' : ''}`}
                    placeholder="10-digit mobile number"
                    value={form.mobile}
                    onChange={e => handleMobileChange(e.target.value)}
                    maxLength={10}
                    required
                  />
                  {formErrors.mobile && <span style={{ color: '#ef4444', fontSize: '0.72rem', marginTop: 3, display: 'block' }}>{formErrors.mobile}</span>}
                  {lookingUpMobile && (
                    <span style={{ color: '#0f766e', fontSize: '0.72rem', marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                      <Loader2 size={11} className="animate-spin" /> Checking existing visitor records...
                    </span>
                  )}
                  {!lookingUpMobile && returningVisitor?.found && (
                    <span style={{ color: '#047857', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 6, padding: '3px 8px', fontSize: '0.72rem', marginTop: 5, display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700 }}>
                      <CheckCircle2 size={12} /> Registered visitor loaded{returningVisitor.visitorName ? `: ${returningVisitor.visitorName}` : ''}
                    </span>
                  )}
                </div>

                {/* 3. Email */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <Mail size={13} color="#64748b" /> Email <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 400 }}>(for e-pass)</span>
                  </label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="visitor@company.com"
                    value={form.email}
                    onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                  />
                </div>

                {/* 4. Name of Visitor */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label required" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <User size={13} color="#0f766e" /> Name of Visitor
                  </label>
                  <input
                    type="text"
                    className={`form-input ${formErrors.visitorName ? 'input-error' : ''}`}
                    placeholder="e.g. Ramesh Kumar"
                    value={form.visitorName}
                    onChange={e => {
                      setForm(p => ({ ...p, visitorName: e.target.value }))
                      if (formErrors.visitorName) setFormErrors(p => ({ ...p, visitorName: null }))
                    }}
                    required
                  />
                  {formErrors.visitorName && <span style={{ color: '#ef4444', fontSize: '0.72rem', marginTop: 3, display: 'block' }}>{formErrors.visitorName}</span>}
                </div>

                {/* 5. Visitor Company / Org */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <Building2 size={13} color="#64748b" /> Visitor Company / Org
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Acme Corp / Freelance"
                    value={form.company}
                    onChange={e => setForm(p => ({ ...p, company: e.target.value }))}
                  />
                </div>

                {/* 6. Schedule Date & Time */}
                {timingMode === 'later' && (
                  <>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label required" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                        <Calendar size={13} color="#0f766e" /> Schedule Date
                      </label>
                      <input
                        type="date"
                        className={`form-input ${formErrors.scheduledDate ? 'input-error' : ''}`}
                        value={form.scheduledDate}
                        min={getLocalTodayStr()}
                        onChange={e => setForm(p => ({ ...p, scheduledDate: e.target.value }))}
                        required
                      />
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label required" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                        <Clock size={13} color="#0f766e" /> Time
                      </label>
                      <input
                        type="time"
                        className={`form-input ${formErrors.scheduledTime ? 'input-error' : ''}`}
                        value={form.scheduledTime}
                        onChange={e => setForm(p => ({ ...p, scheduledTime: e.target.value }))}
                        required
                      />
                    </div>
                  </>
                )}

                {/* 7. Purpose of Visit & Meeting Duration */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label required" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <FileText size={13} color="#059669" /> Purpose of Visit
                  </label>
                  <select
                    className="form-input form-select"
                    value={form.purpose}
                    onChange={e => setForm(p => ({ ...p, purpose: e.target.value }))}
                  >
                    {STANDARD_PURPOSES.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  {form.purpose === 'Other' && (
                    <div style={{ marginTop: 8 }}>
                      <input
                        type="text"
                        className={`form-input ${formErrors.customPurpose ? 'input-error' : ''}`}
                        placeholder="Please enter custom purpose of visit *"
                        value={form.customPurpose}
                        onChange={e => {
                          setForm(p => ({ ...p, customPurpose: e.target.value }))
                          if (formErrors.customPurpose) setFormErrors(p => ({ ...p, customPurpose: null }))
                        }}
                        required
                      />
                      {formErrors.customPurpose && <span style={{ color: '#ef4444', fontSize: '0.72rem', marginTop: 3, display: 'block' }}>{formErrors.customPurpose}</span>}
                    </div>
                  )}
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <Clock size={13} color="#d97706" /> Expected Meeting Duration
                  </label>
                  <select
                    className="form-input form-select"
                    value={form.expectedDurationMinutes}
                    onChange={e => setForm(p => ({ ...p, expectedDurationMinutes: e.target.value === 'custom' ? 'custom' : Number(e.target.value) }))}
                  >
                    <option value={30}>30 Minutes</option>
                    <option value={60}>1 Hour (60 Mins)</option>
                    <option value={120}>2 Hours (120 Mins)</option>
                    <option value="custom">Custom Duration (Mins)</option>
                  </select>
                  {form.expectedDurationMinutes === 'custom' && (
                    <input
                      type="number"
                      min="10"
                      max="720"
                      className="form-input"
                      style={{ marginTop: 8 }}
                      placeholder="Duration in minutes (e.g. 90)"
                      value={form.customDurationMinutes}
                      onChange={e => setForm(p => ({ ...p, customDurationMinutes: e.target.value }))}
                    />
                  )}
                </div>

                {/* 8. Group Size */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <Users size={13} color="#64748b" /> Group Size
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    className="form-input"
                    value={form.totalVisitors}
                    onChange={e => handleTotalChange(e.target.value)}
                  />
                </div>

                {/* 9. Accompanying Visitors (Name Compulsory) */}
                {form.totalVisitors > 1 && (
                  <AccompanyingVisitorsFields
                    count={form.totalVisitors}
                    list={accompanying}
                    onChange={nextList => {
                      setAccompanying(nextList)
                      if (formErrors.accompanying) setFormErrors(p => ({ ...p, accompanying: null }))
                    }}
                    errorMessage={formErrors.accompanying}
                  />
                )}
              </div>
            ) : (
              /* ══ SEPARATE MODULE 2: INTERNAL VISITOR FORM (Mobile -> Email -> Name -> Purpose -> Duration -> Group Size -> Trip Details) ══ */
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
                {/* 1. Mobile No */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label required" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <Phone size={13} color="#4338ca" /> Mobile Number
                  </label>
                  <input
                    type="tel"
                    className={`form-input ${formErrors.mobile ? 'input-error' : ''}`}
                    placeholder="10-digit mobile number"
                    value={form.mobile}
                    onChange={e => handleMobileChange(e.target.value)}
                    maxLength={10}
                    required
                  />
                  {formErrors.mobile && <span style={{ color: '#ef4444', fontSize: '0.72rem', marginTop: 3, display: 'block' }}>{formErrors.mobile}</span>}
                  {lookingUpMobile && (
                    <span style={{ color: '#4338ca', fontSize: '0.72rem', marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                      <Loader2 size={11} className="animate-spin" /> Checking existing visitor records...
                    </span>
                  )}
                  {!lookingUpMobile && returningVisitor?.found && (
                    <span style={{ color: '#3730a3', background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 6, padding: '3px 8px', fontSize: '0.72rem', marginTop: 5, display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700 }}>
                      <CheckCircle2 size={12} /> Registered visitor loaded{returningVisitor.visitorName ? `: ${returningVisitor.visitorName}` : ''}
                    </span>
                  )}
                </div>

                {/* 2. Email */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <Mail size={13} color="#64748b" /> Work / Internal Email <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 400 }}>(for e-pass)</span>
                  </label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="colleague@company.com"
                    value={form.email}
                    onChange={e => setForm(p => ({ ...p, email: e.target.value }))}
                  />
                </div>

                {/* 3. Name */}
                <div className="form-group" style={{ margin: 0, gridColumn: '1 / -1' }}>
                  <label className="form-label required" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <User size={13} color="#4338ca" /> Fujifilm Overseas Visitor Full Name
                  </label>
                  <input
                    type="text"
                    className={`form-input ${formErrors.visitorName ? 'input-error' : ''}`}
                    placeholder="e.g. Amit Verma (Staff)"
                    value={form.visitorName}
                    onChange={e => {
                      setForm(p => ({ ...p, visitorName: e.target.value }))
                      if (formErrors.visitorName) setFormErrors(p => ({ ...p, visitorName: null }))
                    }}
                    required
                  />
                  {formErrors.visitorName && <span style={{ color: '#ef4444', fontSize: '0.72rem', marginTop: 3, display: 'block' }}>{formErrors.visitorName}</span>}
                </div>

                {/* 4. Purpose */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label required" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <FileText size={13} color="#059669" /> Purpose of Visit
                  </label>
                  <select
                    className="form-input form-select"
                    value={form.purpose}
                    onChange={e => setForm(p => ({ ...p, purpose: e.target.value }))}
                  >
                    {STANDARD_PURPOSES.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  {form.purpose === 'Other' && (
                    <div style={{ marginTop: 8 }}>
                      <input
                        type="text"
                        className={`form-input ${formErrors.customPurpose ? 'input-error' : ''}`}
                        placeholder="Please enter custom purpose of visit *"
                        value={form.customPurpose}
                        onChange={e => {
                          setForm(p => ({ ...p, customPurpose: e.target.value }))
                          if (formErrors.customPurpose) setFormErrors(p => ({ ...p, customPurpose: null }))
                        }}
                        required
                      />
                      {formErrors.customPurpose && <span style={{ color: '#ef4444', fontSize: '0.72rem', marginTop: 3, display: 'block' }}>{formErrors.customPurpose}</span>}
                    </div>
                  )}
                </div>

                {/* 5. Expected Meeting Duration */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <Clock size={13} color="#d97706" /> Expected Meeting Duration
                  </label>
                  <select
                    className="form-input form-select"
                    value={form.expectedDurationMinutes}
                    onChange={e => setForm(p => ({ ...p, expectedDurationMinutes: e.target.value === 'custom' ? 'custom' : Number(e.target.value) }))}
                  >
                    <option value={30}>30 Minutes</option>
                    <option value={60}>1 Hour (60 Mins)</option>
                    <option value={120}>2 Hours (120 Mins)</option>
                    <option value="custom">Custom Duration (Mins)</option>
                  </select>
                  {form.expectedDurationMinutes === 'custom' && (
                    <input
                      type="number"
                      min="10"
                      max="720"
                      className="form-input"
                      style={{ marginTop: 8 }}
                      placeholder="Duration in minutes (e.g. 90)"
                      value={form.customDurationMinutes}
                      onChange={e => setForm(p => ({ ...p, customDurationMinutes: e.target.value }))}
                    />
                  )}
                </div>

                {/* 6. Group Size */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                    <Users size={13} color="#64748b" /> Group Size / Total Visitors
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    className="form-input"
                    value={form.totalVisitors}
                    onChange={e => handleTotalChange(e.target.value)}
                  />
                </div>

                {form.totalVisitors > 1 && (
                  <AccompanyingVisitorsFields
                    count={form.totalVisitors}
                    list={accompanying}
                    onChange={nextList => {
                      setAccompanying(nextList)
                      if (formErrors.accompanying) setFormErrors(p => ({ ...p, accompanying: null }))
                    }}
                    errorMessage={formErrors.accompanying}
                  />
                )}

                {/* 7. Trip Details: From Date, To Date & Timing */}
                {timingMode === 'later' && (
                  <div style={{
                    gridColumn: '1 / -1',
                    background: '#eef2ff',
                    border: '1.5px solid #c7d2fe',
                    borderRadius: 10,
                    padding: '12px 14px'
                  }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#312e81', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Calendar size={14} color="#4338ca" /> Trip Period (From Date, To Date &amp; Timing)
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label required" style={{ fontSize: '0.78rem', fontWeight: 700, color: '#312e81', marginBottom: 4 }}>
                          From Date
                        </label>
                        <input
                          type="date"
                          className={`form-input ${formErrors.tripFromDate ? 'input-error' : ''}`}
                          value={form.tripFromDate}
                          min={getLocalTodayStr()}
                          onChange={e => {
                            const val = e.target.value
                            setForm(p => ({
                              ...p,
                              tripFromDate: val,
                              tripToDate: p.tripToDate < val ? val : p.tripToDate
                            }))
                            if (formErrors.tripFromDate) setFormErrors(p => ({ ...p, tripFromDate: null }))
                          }}
                          required
                        />
                        {formErrors.tripFromDate && <span style={{ color: '#ef4444', fontSize: '0.7rem' }}>{formErrors.tripFromDate}</span>}
                      </div>

                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label required" style={{ fontSize: '0.78rem', fontWeight: 700, color: '#312e81', marginBottom: 4 }}>
                          To Date
                        </label>
                        <input
                          type="date"
                          className={`form-input ${formErrors.tripToDate ? 'input-error' : ''}`}
                          value={form.tripToDate}
                          min={form.tripFromDate || getLocalTodayStr()}
                          onChange={e => {
                            setForm(p => ({ ...p, tripToDate: e.target.value }))
                            if (formErrors.tripToDate) setFormErrors(p => ({ ...p, tripToDate: null }))
                          }}
                          required
                        />
                        {formErrors.tripToDate && <span style={{ color: '#ef4444', fontSize: '0.7rem' }}>{formErrors.tripToDate}</span>}
                      </div>

                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label required" style={{ fontSize: '0.78rem', fontWeight: 700, color: '#312e81', marginBottom: 4 }}>
                          Timing
                        </label>
                        <input
                          type="text"
                          className={`form-input ${formErrors.tripTiming ? 'input-error' : ''}`}
                          placeholder="e.g. 09:30 AM - 06:00 PM"
                          value={form.tripTiming}
                          onChange={e => {
                            setForm(p => ({ ...p, tripTiming: e.target.value }))
                            if (formErrors.tripTiming) setFormErrors(p => ({ ...p, tripTiming: null }))
                          }}
                          required
                        />
                        {formErrors.tripTiming && <span style={{ color: '#ef4444', fontSize: '0.7rem' }}>{formErrors.tripTiming}</span>}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>

          {/* Modal Footer */}
          <div className="modal-footer" style={{ padding: '14px 20px', borderTop: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
              style={{ height: 38, padding: '0 16px', fontSize: '0.85rem' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              style={{
                background: isInternal ? '#4338ca' : '#0f766e',
                borderColor: isInternal ? '#4338ca' : '#0f766e',
                color: '#ffffff',
                height: 38,
                padding: '0 20px',
                fontSize: '0.85rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                borderRadius: 6
              }}
            >
              {submitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> Submitting Request...
                </>
              ) : (
                <>
                  <Send size={15} /> {isInternal ? 'Submit Fujifilm Overseas Visitor' : 'Submit External Visitor'}
                </>
              )}
            </button>
          </div>
        </form>
  )

  if (embedded) return formMarkup

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        className="modal"
        style={{ maxWidth: 620, width: '95%', maxHeight: '92vh', overflowY: 'auto', borderRadius: 12, padding: 0 }}
        onClick={e => e.stopPropagation()}
      >
        <div
          className="modal-header"
          style={{
            padding: '16px 20px',
            borderBottom: `2px solid ${isInternal ? '#c7d2fe' : '#99f6e4'}`,
            background: isInternal
              ? 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)'
              : 'linear-gradient(135deg, #f0fdfa 0%, #ccfbf1 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: isInternal ? '#4338ca' : '#0f766e',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: isInternal ? '0 3px 10px rgba(67,56,202,0.28)' : '0 3px 10px rgba(15,118,110,0.25)'
            }}>
              {isInternal ? <ShieldCheck size={20} /> : <CalendarClock size={20} />}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h3 className="modal-title" style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: '#0f172a' }}>
                  {title}
                </h3>
                <span style={{
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: 999,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  background: isInternal ? '#4338ca' : '#0f766e',
                  color: '#ffffff'
                }}>
                  {isInternal ? 'Fujifilm Overseas Visitor' : 'External Visitor'}
                </span>
              </div>
              <p style={{ margin: '2px 0 0', fontSize: '0.77rem', color: isInternal ? '#3730a3' : '#115e59' }}>
                {isInternal
                  ? 'Fujifilm overseas visitor scheduled visit with calendar invite & approval'
                  : 'External guest / client scheduled visit with approval & digital gate pass'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ color: '#64748b', background: 'rgba(255,255,255,0.7)', border: 'none', padding: 6, cursor: 'pointer', display: 'flex', borderRadius: 8 }}
            title="Close"
          >
            <X size={18} />
          </button>
        </div>
        {formMarkup}
      </div>
    </div>
  )
}
