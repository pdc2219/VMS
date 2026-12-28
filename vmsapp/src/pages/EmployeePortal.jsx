import { useState, useEffect } from 'react'
import { Link, useNavigate, Navigate } from 'react-router-dom'
import {
  User, Building2, Phone, Mail, Clock, Calendar, CheckCircle2,
  XCircle, AlertCircle, Plus, RefreshCw, Power, Check, X,
  ShieldCheck, Smartphone, Search, Users, Sparkles, Briefcase,
  Share2, FileText, Download, LogOut
} from 'lucide-react'
import { appointmentsApi, visitorsApi, employeesApi } from '../api/client'
import { useToast } from '../components/Toast'
import NewAppointmentModal from '../components/NewAppointmentModal'
import ShareInviteModal from '../components/ShareInviteModal'
import VisitorModuleModal from '../components/VisitorModuleModal'
import VisitorCategoryBadge, { normalizeVisitorCategory } from '../components/VisitorCategoryBadge'
import VisitorAvatar, { buildPhotoMapByMobile } from '../components/VisitorAvatar'
import { useBranding } from '../utils/branding'
import { appAssetUrl } from '../utils/appPath'
import { getLocalTodayStr, formatTimeIST, formatDateIST } from '../utils/date'

const AVAILABILITY_OPTIONS = [
  { id: 'available', label: 'Available', color: '#10b981', dot: '🟢', desc: 'Ready to receive visitors' },
  { id: 'in_meeting', label: 'In Meeting', color: '#f59e0b', dot: '🟡', desc: 'Occupied in a discussion' },
  { id: 'busy', label: 'Busy / DND', color: '#ef4444', dot: '🔴', desc: 'Do not disturb' },
  { id: 'out_of_office', label: 'Out of Office', color: '#64748b', dot: '⚪', desc: 'Away from desk / on leave' },
]

export default function EmployeePortal() {
  const navigate = useNavigate()
  const toast = useToast()
  const { companyName, companyLogo } = useBranding()

  // Get active employee session
  const [employee, setEmployee] = useState(() => {
    const saved = localStorage.getItem('vms_employee_session')
    return saved ? JSON.parse(saved) : null
  })

  // Live availability status
  const [availability, setAvailability] = useState(() => {
    if (!employee?.id) return 'available'
    return localStorage.getItem(`vms_emp_status_${employee.id}`) || 'available'
  })

  const [activeTab, setActiveTab] = useState('approvals') // 'approvals' | 'schedule' | 'reports'
  const [appointments, setAppointments] = useState([])
  const [visitors, setVisitors] = useState([])
  const [overdueVisitors, setOverdueVisitors] = useState([])
  const [overdueActionId, setOverdueActionId] = useState(null)
  const [loading, setLoading] = useState(false)
  const [actionLoading, setActionLoading] = useState(null)
  const [showInviteModal, setShowInviteModal] = useState(false)
  const [inviteModalCategory, setInviteModalCategory] = useState('External')
  const [categoryFilter, setCategoryFilter] = useState('All')

  // Report Filters
  const [reportFromDate, setReportFromDate] = useState('')
  const [reportToDate, setReportToDate] = useState('')
  const [reportSearch, setReportSearch] = useState('')
  const [downloadingReport, setDownloadingReport] = useState(false)

  // Share Link Modal State
  const [showShareModal, setShowShareModal] = useState(false)
  const [shareModalCategory, setShareModalCategory] = useState('External')

  // Pre-schedule Form State
  const [scheduleForm, setScheduleForm] = useState({
    visitorName: '',
    visitorMobile: '',
    visitorCompany: '',
    purpose: 'Business Meeting',
    scheduledDate: getLocalTodayStr(),
    scheduledTime: '11:00',
    notes: ''
  })
  const [submittingSchedule, setSubmittingSchedule] = useState(false)
  const [staffList, setStaffList] = useState([])
  const [loadingStaff, setLoadingStaff] = useState(false)

  // Load employee directory if not selected
  useEffect(() => {
    if (!employee?.id) {
      setLoadingStaff(true)
      employeesApi.getAll()
        .then(r => setStaffList(r.data?.employees || r.data || []))
        .catch(() => {})
        .finally(() => setLoadingStaff(false))
    }
  }, [employee?.id])

  const handleSelectEmployee = (emp) => {
    localStorage.setItem('vms_employee_session', JSON.stringify(emp))
    localStorage.setItem('vms_role', 'employee')
    localStorage.setItem('vms_username', emp.name)
    setEmployee(emp)
    toast(`Welcome ${emp.name}! Portal loaded.`, 'success')
  }

  // Refresh current employee flags (e.g. canViewAllReports) on mount
  useEffect(() => {
    if (!employee?.id) return
    employeesApi.getById(employee.id)
      .then(r => {
        if (r.data && r.data.id) {
          setEmployee(prev => {
            const merged = { ...(prev || {}), ...r.data }
            try { localStorage.setItem('vms_employee_session', JSON.stringify(merged)) } catch {}
            return merged
          })
        }
      })
      .catch(() => {})
  }, [employee?.id])

  // Fetch appointments, visitors (own or all for Special Category), and overdue alerts
  const loadData = async (targetEmp = employee) => {
    if (!targetEmp?.id && !targetEmp?.name) return
    setLoading(true)
    try {
      const canSeeAll = Boolean(targetEmp.canViewAllReports)
      const [appRes, visRes, overdueRes] = await Promise.all([
        appointmentsApi.getAll(),
        visitorsApi.getAll({
          page: 1,
          pageSize: 500,
          ...(canSeeAll ? {} : (targetEmp.id ? { employeeId: targetEmp.id } : {})),
          ...(reportFromDate ? { fromDate: reportFromDate } : {}),
          ...(reportToDate ? { toDate: reportToDate } : {})
        }),
        targetEmp.id ? visitorsApi.overdue({ employeeId: targetEmp.id }).catch(() => ({ data: [] })) : Promise.resolve({ data: [] })
      ])

      const allApps = appRes.data || []
      const myApps = allApps.filter(a =>
        (targetEmp.id && Number(a.employeeId) === Number(targetEmp.id)) ||
        (a.employeeName && targetEmp.name && a.employeeName.trim().toLowerCase() === targetEmp.name.trim().toLowerCase())
      )
      setAppointments(myApps)

      const fetchedVisitors = visRes.data || []
      const visibleVisitors = canSeeAll
        ? fetchedVisitors
        : fetchedVisitors.filter(v =>
            (targetEmp.id && Number(v.employeeId) === Number(targetEmp.id)) ||
            (v.employeeName && targetEmp.name && v.employeeName.trim().toLowerCase() === targetEmp.name.trim().toLowerCase())
          )
      setVisitors(visibleVisitors)
      setOverdueVisitors(overdueRes.data || [])
    } catch {
      toast('Failed to load meeting data', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (employee?.id || employee?.name) {
      loadData(employee)
    }
  }, [employee?.id, employee?.name, employee?.canViewAllReports, reportFromDate, reportToDate])

  // Poll overdue meetings every 30 seconds so Host gets live UI notification when time completes
  useEffect(() => {
    if (!employee?.id) return
    const timer = setInterval(() => {
      visitorsApi.overdue({ employeeId: employee.id })
        .then(r => setOverdueVisitors(r.data || []))
        .catch(() => {})
    }, 30000)
    return () => clearInterval(timer)
  }, [employee?.id])

  const handleOpenInviteModal = (cat = 'External') => {
    setInviteModalCategory(cat)
    setShowInviteModal(true)
  }

  const handleOpenShareModal = (cat = 'External') => {
    setShareModalCategory(cat)
    setShowShareModal(true)
  }

  const handleExtendMeeting = async (visitorId, mins) => {
    setOverdueActionId(visitorId)
    try {
      await visitorsApi.extend(visitorId, mins)
      toast(`Meeting extended by ${mins} minutes!`, 'success')
      loadData(employee)
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to extend meeting', 'error')
    } finally {
      setOverdueActionId(null)
    }
  }

  const handleCheckOutVisitor = async (visitorId, visitorName) => {
    setOverdueActionId(visitorId)
    try {
      await visitorsApi.checkOut(visitorId)
      toast(`Visitor ${visitorName} checked out!`, 'success')
      loadData(employee)
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to check out visitor', 'error')
    } finally {
      setOverdueActionId(null)
    }
  }

  const handleDownloadReportCsv = async () => {
    setDownloadingReport(true)
    try {
      const canSeeAll = Boolean(employee?.canViewAllReports)
      const params = {
        ...(canSeeAll ? {} : (employee?.id ? { employeeId: employee.id } : {})),
        ...(reportFromDate ? { fromDate: reportFromDate } : {}),
        ...(reportToDate ? { toDate: reportToDate } : {}),
        ...(categoryFilter !== 'All' ? { category: categoryFilter } : {})
      }
      const res = await visitorsApi.exportCsv(params)
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `visitor_report_${canSeeAll ? 'all_hosts' : `host_${employee?.id || 'me'}`}_${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast('Report exported successfully', 'success')
    } catch {
      toast('Failed to export CSV report', 'error')
    } finally {
      setDownloadingReport(false)
    }
  }

  // Handle Availability Status Change
  const handleAvailabilityChange = (statusId) => {
    setAvailability(statusId)
    if (employee?.id) {
      localStorage.setItem(`vms_emp_status_${employee.id}`, statusId)
    }
    const opt = AVAILABILITY_OPTIONS.find(o => o.id === statusId)
    toast(`Availability updated to ${opt?.label}`, 'success')
  }

  // Handle Approve or Reject
  const handleUpdateStatus = async (appointmentId, newStatus) => {
    setActionLoading(appointmentId)
    try {
      if (newStatus.toLowerCase() === 'approved') {
        await appointmentsApi.approve(appointmentId)
      } else if (newStatus.toLowerCase() === 'rejected') {
        await appointmentsApi.reject(appointmentId)
      } else {
        await appointmentsApi.updateStatus(appointmentId, newStatus)
      }
      toast(`Visit request marked as ${newStatus}!`, newStatus === 'Approved' ? 'success' : 'info')
      setAppointments(prev => prev.map(a => a.id === appointmentId ? { ...a, status: newStatus } : a))
    } catch (err) {
      console.error('Failed to update request status:', err)
      toast(err.response?.data?.message || 'Failed to update request status', 'error')
    } finally {
      setActionLoading(null)
    }
  }

  // Handle Pre-schedule Submit
  const handleScheduleSubmit = async (e) => {
    e.preventDefault()
    if (!scheduleForm.visitorName.trim() || !scheduleForm.visitorMobile.trim()) {
      toast('Please enter visitor name and mobile number', 'warning')
      return
    }

    setSubmittingSchedule(true)
    try {
      const scheduledDateTime = new Date(`${scheduleForm.scheduledDate}T${scheduleForm.scheduledTime}`)
      await appointmentsApi.create({
        visitorName: scheduleForm.visitorName.trim(),
        visitorMobile: scheduleForm.visitorMobile.trim(),
        visitorCompany: scheduleForm.visitorCompany.trim(),
        employeeId: employee.id,
        purpose: scheduleForm.purpose,
        scheduledAt: scheduledDateTime.toISOString(),
        notes: scheduleForm.notes.trim() || 'Invited via Employee Portal'
      })

      toast('Meeting scheduled successfully!', 'success')
      setScheduleForm({
        visitorName: '',
        visitorMobile: '',
        visitorCompany: '',
        purpose: 'Business Meeting',
        scheduledDate: getLocalTodayStr(),
        scheduledTime: '11:00',
        notes: ''
      })
      setActiveTab('schedule')
      loadData()
    } catch {
      toast('Failed to schedule meeting', 'error')
    } finally {
      setSubmittingSchedule(false)
    }
  }

  const handleLogout = () => {
    localStorage.clear()
    toast('Logged out successfully', 'info')
    navigate('/login')
  }

  if (!employee) {
    return <Navigate to="/login" replace />
  }

  const matchesCategory = (a) => categoryFilter === 'All' || normalizeVisitorCategory(a.visitorCategory) === categoryFilter
  const pendingAppointments = appointments.filter(a => a.status?.toLowerCase() === 'pending' && matchesCategory(a))
  const filteredAllAppointments = appointments.filter(matchesCategory)
  const currentAvail = AVAILABILITY_OPTIONS.find(o => o.id === availability) || AVAILABILITY_OPTIONS[0]

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', padding: '24px 16px 60px' }}>
      <div style={{ maxWidth: 960, margin: '0 auto', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 }}>
        
        {/* ── BRAND HEADER: FUJIFILM LOGO + VISITOR MANAGEMENT SYSTEM IN ONE ROW ── */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          marginBottom: 6,
          flexWrap: 'nowrap',
          width: '100%'
        }}>
          <img
            src={companyLogo}
            alt={companyName}
            style={{ height: 'clamp(34px, 5vw, 44px)', width: 'auto', maxWidth: 200, objectFit: 'contain' }}
            onError={e => { e.currentTarget.src = appAssetUrl('fujifilm-logo.png') }}
          />
          <div style={{ width: 2.5, height: 'clamp(24px, 4vw, 32px)', background: '#cbd5e1', borderRadius: 2 }} />
          <h1 style={{
            fontSize: 'clamp(1.15rem, 3vw, 1.45rem)',
            fontWeight: 800,
            color: '#09090b',
            margin: 0,
            letterSpacing: '-0.02em',
            whiteSpace: 'nowrap'
          }}>
            {companyName}
          </h1>
        </div>

        {/* ── EMPLOYEE PROFILE HEADER (Matching Image 1 Style) ── */}
        <div className="employee-portal-header" style={{
          background: '#ffffff',
          borderRadius: 14,
          padding: '20px 24px',
          border: '1.5px solid #e4e4e7',
          boxShadow: '0 4px 14px rgba(0,0,0,0.04)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
          width: '100%',
          boxSizing: 'border-box'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{
              width: 52,
              height: 52,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.2rem',
              fontWeight: 800,
              flexShrink: 0,
              boxShadow: '0 2px 8px rgba(37,99,235,0.25)'
            }}>
              {employee.name.split(' ').map(n => n[0]).join('').substring(0, 2)}
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#09090b' }}>
                  {employee.name}
                </h2>
                <span style={{
                  background: '#f1f5f9',
                  color: '#475569',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 999
                }}>
                  Host Employee
                </span>
              </div>

              {/* Single compact row matching user image: Department, Phone, Email */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                flexWrap: 'wrap',
                marginTop: 4,
                fontSize: '0.82rem',
                color: '#52525b'
              }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#71717a' }}>
                  <Building2 size={13} color="#71717a" style={{ flexShrink: 0 }} />
                  <span>{employee.department || 'IT & Infrastructure'}</span>
                </span>

                {employee.branchName && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.76rem', fontWeight: 700, color: '#3730a3', background: '#eef2ff', padding: '2px 8px', borderRadius: 999 }}>
                    {employee.branchName}
                  </span>
                )}

                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600, color: '#09090b' }}>
                  <Phone size={13} color="#e60012" style={{ flexShrink: 0 }} />
                  <span>{employee.mobile ? (employee.mobile.startsWith('+') ? employee.mobile : `+91 ${employee.mobile}`) : '—'}</span>
                </span>

                {employee.email && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#52525b' }}>
                    <Mail size={13} color="#ea580c" style={{ flexShrink: 0 }} />
                    <span>{employee.email}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Live Availability Switcher & Logout */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* Availability Status Menu */}
            <div style={{ position: 'relative' }}>
              <select
                value={availability}
                onChange={e => handleAvailabilityChange(e.target.value)}
                style={{
                  padding: '8px 14px',
                  borderRadius: 8,
                  border: `1.5px solid ${currentAvail.color}`,
                  background: '#ffffff',
                  color: '#0f172a',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  outline: 'none',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.03)'
                }}
              >
                {AVAILABILITY_OPTIONS.map(opt => (
                  <option key={opt.id} value={opt.id}>
                    {opt.dot} {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={loadData}
              title="Refresh Data"
              style={{ borderRadius: 8, padding: '7px 12px' }}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>

            <button
              type="button"
              onClick={handleLogout}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                background: 'rgba(239, 68, 68, 0.08)',
                color: '#dc2626',
                border: '1.5px solid #fecaca',
                borderRadius: 8,
                padding: '6px 12px',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              title="Sign Out"
            >
              <Power size={13} color="#dc2626" /> Logout
            </button>
          </div>
        </div>

        {/* ── LIVE OVERDUE MEETING COMPLETION ALERT BANNER ── */}
        {overdueVisitors.length > 0 && (
          <div style={{
            background: '#fffbeb',
            border: '2px solid #f59e0b',
            borderLeft: '6px solid #d97706',
            borderRadius: 12,
            padding: '14px 18px',
            boxShadow: '0 4px 14px rgba(217,119,6,0.14)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#92400e', fontWeight: 800, fontSize: '0.92rem' }}>
                <Clock size={18} color="#d97706" />
                <span>Meeting Time Completed — Action Required ({overdueVisitors.length})</span>
              </div>
              <span style={{ fontSize: '0.74rem', color: '#b45309', fontWeight: 600 }}>
                Please extend meeting duration or check out visitor
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {overdueVisitors.map(ov => (
                <div key={ov.id} style={{
                  background: '#ffffff',
                  border: '1px solid #fde68a',
                  borderRadius: 8,
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10
                }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0f172a' }}>
                      {ov.name} <span style={{ fontFamily: 'monospace', fontSize: '0.76rem', color: '#b45309' }}>({ov.badgeId})</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                      {ov.company || 'Guest'} &bull; Check-In: {formatTimeIST(ov.checkIn)} &bull; Scheduled End: <strong>{formatTimeIST(ov.expectedCheckOut)}</strong>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {[15, 30, 60].map(mins => (
                      <button
                        key={mins}
                        type="button"
                        disabled={overdueActionId === ov.id}
                        onClick={() => handleExtendMeeting(ov.id, mins)}
                        style={{
                          padding: '5px 10px', borderRadius: 6, border: '1px solid #2563eb',
                          background: '#eff6ff', color: '#1d4ed8', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer'
                        }}
                      >
                        Extend +{mins}m
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={overdueActionId === ov.id}
                      onClick={() => handleCheckOutVisitor(ov.id, ov.name)}
                      style={{
                        padding: '5px 12px', borderRadius: 6, border: 'none',
                        background: '#dc2626', color: '#ffffff', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer',
                        display: 'inline-flex', alignItems: 'center', gap: 4
                      }}
                    >
                      <LogOut size={12} /> Check Out
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── SINGLE-ROW TABS + VISITOR ACTIONS (Pending Approvals | Meeting Schedule | Reports | Fujifilm Overseas Visitor | External Visitor) ── */}
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'stretch',
          gap: 10,
          width: '100%',
          boxSizing: 'border-box'
        }}>
          <button
            type="button"
            onClick={() => setActiveTab('approvals')}
            style={{
              flex: '1 1 165px',
              padding: '10px 12px',
              borderRadius: 10,
              border: activeTab === 'approvals' ? '2px solid #e60012' : '1.5px solid #e4e4e7',
              background: activeTab === 'approvals' ? '#fff5f5' : '#ffffff',
              color: activeTab === 'approvals' ? '#b91c1c' : '#52525b',
              fontSize: '0.8rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              boxShadow: activeTab === 'approvals' ? '0 2px 8px rgba(230,0,18,0.1)' : 'none',
              transition: 'all 0.15s ease',
              boxSizing: 'border-box',
              whiteSpace: 'nowrap'
            }}
          >
            <CheckCircle2 size={15} color={activeTab === 'approvals' ? '#e60012' : '#71717a'} />
            <span>Pending Approvals</span>
            {pendingAppointments.length > 0 && (
              <span style={{
                background: '#e60012',
                color: '#ffffff',
                fontSize: '0.68rem',
                fontWeight: 800,
                padding: '2px 6px',
                borderRadius: 999
              }}>
                {pendingAppointments.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            style={{
              flex: '1 1 165px',
              padding: '10px 12px',
              borderRadius: 10,
              border: activeTab === 'schedule' ? '2px solid #10b981' : '1.5px solid #e4e4e7',
              background: activeTab === 'schedule' ? '#ecfdf5' : '#ffffff',
              color: activeTab === 'schedule' ? '#047857' : '#52525b',
              fontSize: '0.8rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              boxShadow: activeTab === 'schedule' ? '0 2px 8px rgba(16,185,129,0.15)' : 'none',
              transition: 'all 0.15s ease',
              boxSizing: 'border-box',
              whiteSpace: 'nowrap'
            }}
          >
            <Calendar size={15} color={activeTab === 'schedule' ? '#059669' : '#71717a'} />
            <span>Meeting Schedule ({appointments.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            style={{
              flex: '1 1 165px',
              padding: '10px 12px',
              borderRadius: 10,
              border: activeTab === 'reports' ? '2px solid #7c3aed' : '1.5px solid #e4e4e7',
              background: activeTab === 'reports' ? '#f5f3ff' : '#ffffff',
              color: activeTab === 'reports' ? '#6d28d9' : '#52525b',
              fontSize: '0.8rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              boxShadow: activeTab === 'reports' ? '0 2px 8px rgba(124,58,237,0.15)' : 'none',
              transition: 'all 0.15s ease',
              boxSizing: 'border-box',
              whiteSpace: 'nowrap'
            }}
          >
            <FileText size={15} color={activeTab === 'reports' ? '#7c3aed' : '#71717a'} />
            <span>{employee.canViewAllReports ? 'All Visitor Reports' : 'My Visitor Reports'} ({visitors.length})</span>
          </button>

          <button
            type="button"
            onClick={() => { setInviteModalCategory('Internal'); setShowInviteModal(true) }}
            style={{
              flex: '1.15 1 195px',
              background: 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)',
              border: '2px solid #818cf8',
              borderRadius: 10,
              padding: '8px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(67,56,202,0.12)',
              boxSizing: 'border-box'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', minWidth: 0 }}>
              <div style={{ width: 28, height: 28, borderRadius: 8, background: '#4338ca', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <ShieldCheck size={15} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#312e81', lineHeight: 1.15 }}>Fujifilm Overseas Visitor</div>
                <div style={{ fontSize: '0.65rem', color: '#4338ca', fontWeight: 600 }}>Form &bull; Share Link</div>
              </div>
            </div>
            <Plus size={16} color="#4338ca" style={{ flexShrink: 0 }} />
          </button>

          <button
            type="button"
            onClick={() => { setInviteModalCategory('External'); setShowInviteModal(true) }}
            style={{
              flex: '1 1 170px',
              background: 'linear-gradient(135deg, #f0fdfa 0%, #ccfbf1 100%)',
              border: '2px solid #2dd4bf',
              borderRadius: 10,
              padding: '8px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(15,118,110,0.12)',
              boxSizing: 'border-box'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', minWidth: 0 }}>
              <div style={{ width: 28, height: 28, borderRadius: 8, background: '#0f766e', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Building2 size={15} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#115e59', lineHeight: 1.15 }}>External Visitor</div>
                <div style={{ fontSize: '0.65rem', color: '#0f766e', fontWeight: 600 }}>Form &bull; Share Link</div>
              </div>
            </div>
            <Plus size={16} color="#0f766e" style={{ flexShrink: 0 }} />
          </button>
        </div>

        {/* Category Filter Strip (All / External / Fujifilm Overseas Visitor) */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#64748b' }}>Filter Visitor Type:</span>
          {['All', 'External', 'Internal'].map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              style={{
                padding: '5px 12px',
                borderRadius: 999,
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                border: categoryFilter === cat ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                background: categoryFilter === cat ? '#eff6ff' : '#ffffff',
                color: categoryFilter === cat ? '#1d4ed8' : '#475569'
              }}
            >
              {cat === 'All' ? 'All Visitors' : cat === 'Internal' ? 'Fujifilm Overseas Visitor' : 'External Visitor'}
            </button>
          ))}
        </div>

      {/* ── TAB 1: PENDING APPROVALS ── */}
      {activeTab === 'approvals' && (
        <div>
          {pendingAppointments.length === 0 ? (
            <div style={{
              background: '#ffffff',
              borderRadius: 14,
              padding: '48px 24px',
              textAlign: 'center',
              border: '1.5px solid #e4e4e7',
              borderLeft: '5px solid #10b981',
              boxShadow: '0 4px 14px rgba(0,0,0,0.04)',
              color: '#64748b'
            }}>
              <CheckCircle2 size={44} color="#10b981" style={{ margin: '0 auto 12px' }} />
              <h3 style={{ margin: '0 0 6px', color: '#09090b', fontWeight: 800 }}>No Pending Visitor Requests</h3>
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                You are all caught up! When a visitor checks in or requests a meeting, it will appear here for your one-click approval.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {pendingAppointments.map(app => (
                <div
                  key={app.id}
                  style={{
                    background: '#ffffff',
                    borderRadius: 14,
                    border: '1.5px solid #e4e4e7',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.04)',
                    padding: '18px 22px',
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 16,
                    width: '100%',
                    boxSizing: 'border-box'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                    {/* Visitor Avatar */}
                    <div style={{ position: 'relative', flexShrink: 0, marginTop: 2 }}>
                      <VisitorAvatar
                        src={app.photoBase64 || app.photoUrl}
                        mobile={app.visitorMobile}
                        photoMap={buildPhotoMapByMobile(visitors, appointments)}
                        name={app.visitorName}
                        size={50}
                        borderColor="#09090b"
                      />
                    </div>

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                        <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#09090b' }}>
                          {app.visitorName}
                        </h4>
                        <VisitorCategoryBadge category={app.visitorCategory} size="xs" />
                        <span style={{
                          background: '#fff7ed',
                          color: '#c2410c',
                          border: '1px solid #fed7aa',
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 999
                        }}>
                          PENDING APPROVAL
                        </span>
                      </div>

                      {/* Elements matching Header format (ek ke neeche ek) */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.82rem', color: '#52525b', marginTop: 4 }}>
                        {/* Phone */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: '#09090b' }}>
                          <Phone size={12} color="#e60012" style={{ flexShrink: 0 }} />
                          <span>+91 {app.visitorMobile}</span>
                        </div>

                        {/* Email */}
                        {app.visitorEmail && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#52525b' }}>
                            <Mail size={12} color="#ea580c" style={{ flexShrink: 0 }} />
                            <span>{app.visitorEmail}</span>
                          </div>
                        )}

                        {/* Company */}
                        {app.visitorCompany && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#71717a' }}>
                            <Building2 size={12} color="#71717a" style={{ flexShrink: 0 }} />
                            <span>{app.visitorCompany}</span>
                          </div>
                        )}

                        {/* Scheduled Time */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#2563eb', fontWeight: 600, fontSize: '0.8rem' }}>
                          <Clock size={12} color="#2563eb" style={{ flexShrink: 0 }} />
                          <span>Scheduled: {new Date(app.scheduledAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })} at {new Date(app.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>

                        {/* Purpose */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#334155', fontSize: '0.8rem', marginTop: 2 }}>
                          <span style={{ fontWeight: 700 }}>Purpose:</span>
                          <span>{app.purpose || 'Business Meeting'} {app.notes ? `(${app.notes})` : ''}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons: Approve / Reject (with small icons) */}
                  <div style={{ display: 'flex', gap: 10, alignSelf: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{
                        background: '#059669',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: 8,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '8px 16px',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        boxShadow: '0 2px 6px rgba(5,150,105,0.2)'
                      }}
                      disabled={actionLoading === app.id}
                      onClick={() => handleUpdateStatus(app.id, 'Approved')}
                    >
                      <Check size={13} strokeWidth={2.5} /> Approve
                    </button>

                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{
                        background: 'rgba(239, 68, 68, 0.08)',
                        color: '#dc2626',
                        border: '1.5px solid #fecaca',
                        borderRadius: 8,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '8px 16px',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                      disabled={actionLoading === app.id}
                      onClick={() => handleUpdateStatus(app.id, 'Rejected')}
                    >
                      <X size={13} strokeWidth={2.5} /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: MEETING SCHEDULE & HISTORY ── */}
      {activeTab === 'schedule' && (
        <div style={{
          background: '#ffffff',
          borderRadius: 14,
          padding: '24px',
          border: '1.5px solid #e4e4e7',
          boxShadow: '0 4px 14px rgba(0,0,0,0.04)',
          width: '100%',
          boxSizing: 'border-box'
        }}>
          <h3 style={{ margin: '0 0 16px', fontSize: '1.1rem', fontWeight: 800, color: '#09090b' }}>
            Meeting Timeline &amp; Past Visitors ({filteredAllAppointments.length})
          </h3>

          {filteredAllAppointments.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No meeting records found.</p>
          ) : (
            <div className="table-responsive">
              <table className="erp-table">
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
                  {filteredAllAppointments.map(app => {
                    const st = app.status?.toLowerCase() || 'pending'
                    const isCompleted = st === 'completed' || st === 'done' || st === 'arrived'
                    const statusColor = st === 'approved' ? '#047857' : st === 'rejected' ? '#b91c1c' : isCompleted ? '#1d4ed8' : '#c2410c'
                    const statusBg = st === 'approved' ? '#ecfdf5' : st === 'rejected' ? '#fef2f2' : isCompleted ? '#eff6ff' : '#fff7ed'
                    const statusBorder = st === 'approved' ? '#a7f3d0' : st === 'rejected' ? '#fecaca' : isCompleted ? '#bfdbfe' : '#fed7aa'

                    return (
                      <tr key={app.id}>
                        <td style={{ width: 50 }}>
                          <VisitorAvatar
                            src={app.photoBase64 || app.photoUrl}
                            mobile={app.visitorMobile}
                            photoMap={buildPhotoMapByMobile(visitors, appointments)}
                            name={app.visitorName}
                            size={34}
                          />
                        </td>
                        <td>
                          <strong style={{ color: '#0f172a' }}>{app.visitorName}</strong>
                          {app.visitorCompany && (
                            <div style={{ fontSize: '0.73rem', color: '#64748b', marginTop: 1 }}>{app.visitorCompany}</div>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-start', fontSize: '0.76rem' }}>
                            <VisitorCategoryBadge category={app.visitorCategory} size="xs" />
                            <span style={{ fontWeight: 600, color: '#09090b', fontVariantNumeric: 'tabular-nums' }}>
                              +91 {app.visitorMobile}
                            </span>
                            <span style={{ color: '#52525b' }}>
                              {app.purpose || 'Meeting'}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#0f172a' }}>
                            {app.employeeName || employee?.name || '—'}
                          </div>
                          <div style={{ fontSize: '0.71rem', color: '#3730a3', fontWeight: 600, marginTop: 1 }}>
                            {app.branchName || 'HO Common'}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontSize: '0.8rem', color: '#2563eb', fontWeight: 600 }}>
                            <Clock size={11} style={{ display: 'inline', marginRight: 4 }} />
                            {new Date(app.scheduledAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}, {new Date(app.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                          {normalizeVisitorCategory(app.visitorCategory) === 'Internal' && (app.tripFromDate || app.tripToDate || app.tripTiming) && (
                            <div style={{ fontSize: '0.72rem', color: '#4338ca', fontWeight: 700, marginTop: 2 }}>
                              Trip: {app.tripFromDate ? new Date(app.tripFromDate).toLocaleDateString([], { day: '2-digit', month: 'short' }) : ''}
                              {app.tripToDate ? ` → ${new Date(app.tripToDate).toLocaleDateString([], { day: '2-digit', month: 'short' })}` : ''}
                              {app.tripTiming ? ` (${app.tripTiming})` : ''}
                            </div>
                          )}
                        </td>
                        <td>
                          <span style={{
                            background: statusBg,
                            color: statusColor,
                            border: `1px solid ${statusBorder}`,
                            fontWeight: 800,
                            fontSize: '0.7rem',
                            padding: '3px 8px',
                            borderRadius: 6,
                            textTransform: 'uppercase'
                          }}>
                            {isCompleted ? 'Checked In' : app.status || 'Pending'}
                          </span>
                        </td>
                        <td>
                          {st === 'pending' ? (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                type="button"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  background: '#059669',
                                  color: '#ffffff',
                                  border: 'none',
                                  borderRadius: 6,
                                  padding: '4px 10px',
                                  fontSize: '0.74rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  boxShadow: '0 1px 3px rgba(5,150,105,0.2)'
                                }}
                                disabled={actionLoading === app.id}
                                onClick={() => handleUpdateStatus(app.id, 'Approved')}
                                title="Approve Visitor"
                              >
                                <Check size={11} strokeWidth={2.5} /> Approve
                              </button>
                              <button
                                type="button"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  background: '#fef2f2',
                                  color: '#dc2626',
                                  border: '1px solid #fecaca',
                                  borderRadius: 6,
                                  padding: '4px 10px',
                                  fontSize: '0.74rem',
                                  fontWeight: 700,
                                  cursor: 'pointer'
                                }}
                                disabled={actionLoading === app.id}
                                onClick={() => handleUpdateStatus(app.id, 'Rejected')}
                                title="Reject Visitor"
                              >
                                <X size={11} strokeWidth={2.5} /> Reject
                              </button>
                            </div>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '0.75rem', fontWeight: 600 }}>Completed</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: VISITOR REPORTS (OWN VISITORS OR ALL FOR SPECIAL CATEGORY) ── */}
      {activeTab === 'reports' && (() => {
        const q = reportSearch.trim().toLowerCase()
        const reportRows = visitors.filter(v => {
          if (categoryFilter !== 'All' && normalizeVisitorCategory(v.visitorCategory) !== categoryFilter) return false
          if (!q) return true
          return (v.name || '').toLowerCase().includes(q)
            || (v.mobile || '').toLowerCase().includes(q)
            || (v.badgeId || '').toLowerCase().includes(q)
            || (v.company || '').toLowerCase().includes(q)
            || (v.employeeName || '').toLowerCase().includes(q)
        })
        return (
          <div style={{ background: '#ffffff', borderRadius: 14, border: '1.5px solid #e4e4e7', padding: 18, boxShadow: '0 4px 14px rgba(0,0,0,0.04)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FileText size={18} color="#7c3aed" />
                  <span>{employee.canViewAllReports ? 'All Visitors Report (Special Category)' : 'My Visitors Report'}</span>
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: '#64748b' }}>
                  {employee.canViewAllReports
                    ? 'Special report permission enabled — viewing check-in/check-out records across all hosts.'
                    : 'Showing visitors checked in to meet you.'}
                </p>
              </div>
              <button
                type="button"
                disabled={downloadingReport}
                onClick={handleDownloadReportCsv}
                style={{
                  padding: '8px 14px', borderRadius: 8, border: 'none', background: '#7c3aed', color: '#ffffff',
                  fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6
                }}
              >
                <Download size={14} /> {downloadingReport ? 'Exporting...' : 'Export CSV'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
              <input
                type="text"
                className="form-input"
                style={{ flex: '1 1 220px', height: 36 }}
                placeholder="Search visitor, mobile, badge, host..."
                value={reportSearch}
                onChange={e => setReportSearch(e.target.value)}
              />
              <input
                type="date"
                className="form-input"
                style={{ width: 155, height: 36 }}
                value={reportFromDate}
                onChange={e => setReportFromDate(e.target.value)}
                title="From Date"
              />
              <input
                type="date"
                className="form-input"
                style={{ width: 155, height: 36 }}
                value={reportToDate}
                onChange={e => setReportToDate(e.target.value)}
                title="To Date"
              />
              {(reportFromDate || reportToDate || reportSearch) && (
                <button
                  type="button"
                  onClick={() => { setReportFromDate(''); setReportToDate(''); setReportSearch('') }}
                  style={{ height: 36, padding: '0 12px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  Clear
                </button>
              )}
            </div>

            {reportRows.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 16px', color: '#64748b' }}>
                No visitor records found for the selected filters.
              </div>
            ) : (
              <div className="erp-table-wrap">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th style={{ width: 50 }}>Photo</th>
                      <th>Name / Company</th>
                      <th>Category / Mobile / Purpose</th>
                      <th>Host / Location</th>
                      <th>Check-In &amp; Out</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportRows.map(v => (
                      <tr key={v.id}>
                        <td style={{ width: 50 }}>
                          <VisitorAvatar
                            src={v.photoBase64 || v.photoUrl || v.photo}
                            mobile={v.mobile}
                            photoMap={buildPhotoMapByMobile(visitors, appointments)}
                            name={v.name}
                            size={34}
                          />
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>{v.name}</div>
                          {v.company && <div style={{ fontSize: '0.73rem', color: '#64748b' }}>{v.company}</div>}
                          <div style={{ fontFamily: 'monospace', fontSize: '0.68rem', color: '#64748b' }}>{v.badgeId}</div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-start' }}>
                            <VisitorCategoryBadge category={v.visitorCategory} size="xs" />
                            <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#1e293b', fontVariantNumeric: 'tabular-nums' }}>{v.mobile || '—'}</span>
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{v.purpose || '—'}</span>
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, fontSize: '0.8rem', color: '#0f172a' }}>{v.employeeName || employee?.name || '—'}</div>
                          <div style={{ fontSize: '0.71rem', color: '#3730a3', fontWeight: 600 }}>{v.branchName || 'HO Common'}</div>
                        </td>
                        <td style={{ fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                          <div>In: <strong>{formatDateIST(v.checkIn)} {formatTimeIST(v.checkIn)}</strong></div>
                          <div>Out: <strong>{v.checkOut ? `${formatDateIST(v.checkOut)} ${formatTimeIST(v.checkOut)}` : 'Inside'}</strong></div>
                          {v.durationText && <div style={{ color: '#2563eb', fontWeight: 700, fontSize: '0.71rem' }}>{v.durationText}</div>}
                        </td>
                        <td>
                          <span style={{
                            padding: '2px 8px', borderRadius: 99, fontSize: '0.7rem', fontWeight: 700,
                            background: v.status === 'in' ? '#ecfdf5' : '#f1f5f9',
                            color: v.status === 'in' ? '#047857' : '#475569'
                          }}>
                            {v.status === 'in' ? 'INSIDE' : 'CHECKED OUT'}
                          </span>
                        </td>
                        <td>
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
                              Badge
                            </Link>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      })()}

      {/* ── UNIFIED 2-TAB VISITOR MODULE MODAL (FORM + SHAREABLE LINK) ── */}
      <VisitorModuleModal
        isOpen={showInviteModal || activeTab === 'book'}
        onClose={() => {
          setShowInviteModal(false)
          if (activeTab === 'book') setActiveTab('schedule')
        }}
        category={inviteModalCategory}
        defaultEmployee={employee}
        allowHostSelect={false}
        scheduleOnly={true}
        autoApprove={true}
        onAppointmentSuccess={() => {
          setShowInviteModal(false)
          setActiveTab('schedule')
          loadData()
        }}
      />

      </div>
    </div>
  )
}
