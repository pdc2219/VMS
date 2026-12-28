import { useState, useEffect } from 'react'
import { Link, useNavigate, Navigate } from 'react-router-dom'
import {
  Phone, User, Building2, Calendar, Clock, CheckCircle2,
  QrCode, ArrowRight, ArrowLeft, LogOut, Plus, History,
  FileText, ShieldCheck, Sparkles, AlertCircle, RefreshCw,
  Printer, Share2, MapPin, Check, X, ExternalLink
} from 'lucide-react'
import QRCode from 'qrcode'
import { authApi, visitorsApi, employeesApi, appointmentsApi, settingsApi } from '../api/client'
import { useToast } from '../components/Toast'
import NewAppointmentModal from '../components/NewAppointmentModal'
import { getLocalTodayStr } from '../utils/date'
import { appAssetUrl } from '../utils/appPath'

const fmtDateTime = (iso) => {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  })
}

export default function VisitorPortal() {
  const navigate = useNavigate()
  const toast = useToast()
  const [showBookModal, setShowBookModal] = useState(false)

  // Visitor Session in state
  const [session, setSession] = useState(() => {
    const saved = localStorage.getItem('vms_visitor_session')
    return saved ? JSON.parse(saved) : null
  })

  // Organization settings
  const [companyName, setCompanyName] = useState('Visitor Management System')
  const [companyLogo, setCompanyLogo] = useState('')

  // Login states (Mobile + OTP)
  const [mobile, setMobile] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [otp, setOtp] = useState('')
  const [simulatedOtp, setSimulatedOtp] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Dashboard states
  const [activeTab, setActiveTab] = useState('passes') // 'passes' (default) | 'upcoming' | 'book' | 'history'
  const [activeQrUrl, setActiveQrUrl] = useState('')
  const [appointments, setAppointments] = useState([])
  const [visitorHistory, setVisitorHistory] = useState([])
  const [loadingData, setLoadingData] = useState(false)
  const [employees, setEmployees] = useState([])
  const [qrPasses, setQrPasses] = useState({})
  const [appQrCodes, setAppQrCodes] = useState({})
  const [isReturningVisitor, setIsReturningVisitor] = useState(false)

  // Booking Form State
  const [bookForm, setBookForm] = useState({
    name: '',
    company: '',
    email: '',
    employeeId: '',
    purpose: 'Business Meeting',
    visitType: 'later',
    scheduledDate: getLocalTodayStr(),
    scheduledTime: '11:00',
    notes: ''
  })
  const [submittingBook, setSubmittingBook] = useState(false)

  // Load Organization Settings
  useEffect(() => {
    settingsApi.getAll()
      .then(res => {
        const map = {}
        res.data?.forEach(s => map[s.key] = s.value || '')
        if (map.company_name) setCompanyName(map.company_name)
        if (map.company_logo) setCompanyLogo(map.company_logo)
      })
      .catch(() => {})
  }, [])

  // Load history, appointments & employees when session is active
  const fetchVisitorData = async () => {
    if (!session?.mobile) return
    setLoadingData(true)
    try {
      const [histRes, appRes, empRes] = await Promise.all([
        visitorsApi.search(session.mobile),
        appointmentsApi.getAll(),
        employeesApi.getAll()
      ])

      const list = histRes.data || []
      setVisitorHistory(list)

      const allApps = appRes.data || []
      const myApps = allApps.filter(a => a.visitorMobile === session.mobile)
      setAppointments(myApps)

      const empList = empRes.data?.employees || empRes.data || []
      setEmployees(empList)

      // Auto-detect returning visitor from visit logs or past appointments
      const pastVisit = list.find(v => v.name) || myApps.find(a => a.visitorName)
      const foundName = pastVisit?.name || pastVisit?.visitorName || session.name || ''
      const foundCompany = pastVisit?.company || pastVisit?.visitorCompany || session.company || ''

      // Auto-detect past email from appointments or session
      let foundEmail = session.email || ''
      if (!foundEmail) {
        const appWithEmail = myApps.find(a => a.visitorEmail || (a.notes && a.notes.includes('[Email:')))
        if (appWithEmail?.visitorEmail) {
          foundEmail = appWithEmail.visitorEmail
        } else if (appWithEmail?.notes) {
          const match = appWithEmail.notes.match(/\[Email:\s*([^\]]+)\]/i)
          if (match) foundEmail = match[1].trim()
        }
      }

      if (foundName || foundEmail) {
        setIsReturningVisitor(true)
        setBookForm(p => ({
          ...p,
          name: p.name || foundName,
          company: p.company || foundCompany,
          email: p.email || foundEmail
        }))
        if (!session.name || session.name !== foundName || !session.email || session.email !== foundEmail) {
          const updated = {
            ...session,
            name: foundName || session.name,
            company: foundCompany || session.company,
            email: foundEmail || session.email
          }
          setSession(updated)
          localStorage.setItem('vms_visitor_session', JSON.stringify(updated))
        }
      } else {
        setIsReturningVisitor(false)
      }

      // Generate QR codes for check-in badges
      const qrMap = {}
      for (const v of list.slice(0, 5)) {
        if (v.badgeId) {
          try {
            qrMap[v.id] = await QRCode.toDataURL(v.badgeId, { width: 160, margin: 2 })
          } catch {}
        }
      }
      setQrPasses(qrMap)

      // Generate QR codes for appointments
      const appQrMap = {}
      for (const a of myApps) {
        try {
          const passPayload = `VMS-PASS-${a.id}-${a.visitorMobile}`
          appQrMap[a.id] = await QRCode.toDataURL(passPayload, { width: 160, margin: 2 })
        } catch {}
      }
      setAppQrCodes(appQrMap)

    } catch {
      toast('Failed to load visitor passes', 'error')
    } finally {
      setLoadingData(false)
    }
  }

  useEffect(() => {
    fetchVisitorData()
  }, [session?.mobile])

  // Step 1: Send OTP to Mobile
  const handleSendOtp = async e => {
    e?.preventDefault()
    if (!mobile || !/^\d{10}$/.test(mobile.trim())) {
      setError('Please enter a valid 10-digit mobile number')
      return
    }
    setError('')
    setLoading(true)
    try {
      const res = await authApi.sendOtp(mobile.trim())
      const otpCode = res.data?.otp || ''
      setSimulatedOtp(otpCode)
      setOtpSent(true)
      toast(otpCode ? `OTP Sent: ${otpCode}` : 'OTP sent to your mobile!', 'success', 8000)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send OTP. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // Step 2: Verify OTP
  const handleVerifyOtp = async e => {
    e.preventDefault()
    if (!otp.trim()) {
      setError('Please enter the verification code')
      return
    }
    setError('')
    setLoading(true)
    try {
      await authApi.verifyOtp(mobile.trim(), otp.trim())
      const userSession = { mobile: mobile.trim(), verifiedAt: new Date().toISOString() }
      setSession(userSession)
      localStorage.setItem('vms_visitor_session', JSON.stringify(userSession))
      toast('Welcome to Visitor Portal!', 'success')
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid OTP code. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = () => {
    localStorage.removeItem('vms_visitor_session')
    setSession(null)
    setMobile('')
    setOtpSent(false)
    setOtp('')
    setVisitorHistory([])
    setAppointments([])
    toast('Logged out from Visitor Pass', 'info')
    navigate('/login')
  }

  // Handle Book New Appointment
  const handleBookSubmit = async e => {
    e.preventDefault()
    if (!bookForm.name.trim()) {
      toast('Please enter your full name', 'warning')
      return
    }

    let scheduledAt = new Date()
    if (bookForm.visitType === 'later') {
      if (!bookForm.scheduledDate || !bookForm.scheduledTime) {
        toast('Please specify date and time', 'warning')
        return
      }
      scheduledAt = new Date(`${bookForm.scheduledDate}T${bookForm.scheduledTime}`)
    }

    setSubmittingBook(true)
    try {
      await appointmentsApi.create({
        visitorName: bookForm.name.trim(),
        visitorMobile: session.mobile,
        visitorCompany: bookForm.company.trim(),
        visitorEmail: bookForm.email ? bookForm.email.trim() : null,
        employeeId: bookForm.employeeId ? parseInt(bookForm.employeeId) : null,
        purpose: bookForm.purpose,
        scheduledAt: scheduledAt.toISOString(),
        notes: bookForm.notes.trim() || 'Booked via Visitor Self-Portal'
      })

      // Update session with email
      if (bookForm.email?.trim()) {
        const updated = {
          ...session,
          email: bookForm.email.trim(),
          name: bookForm.name.trim(),
          company: bookForm.company.trim()
        }
        setSession(updated)
        localStorage.setItem('vms_visitor_session', JSON.stringify(updated))
      }

      toast('Appointment scheduled successfully!', 'success')
      setActiveTab('upcoming')
      fetchVisitorData()
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to schedule appointment', 'error')
    } finally {
      setSubmittingBook(false)
    }
  }

  // Compute active pass from visitorHistory or approved appointments
  const approvedApp = appointments.find(a => (a.status || '').toLowerCase() === 'approved' || (a.status || '').toLowerCase() === 'done')
  const activePass = visitorHistory.find(v => v.status === 'in') || visitorHistory[0] || (approvedApp ? {
    id: approvedApp.id,
    badgeId: `VMS-PASS-${String(approvedApp.id).padStart(5, '0')}`,
    name: approvedApp.visitorName,
    mobile: approvedApp.visitorMobile,
    company: approvedApp.visitorCompany,
    employeeName: approvedApp.employeeName,
    purpose: approvedApp.purpose,
    checkIn: approvedApp.scheduledAt,
    status: approvedApp.status === 'done' ? 'out' : 'in',
    isAppointmentPass: true
  } : null)

  useEffect(() => {
    if (!activePass) {
      setActiveQrUrl('')
      return
    }
    const qrPayload = JSON.stringify({
      badge_id: activePass.badgeId || activePass.badge_id || `VMS-${activePass.id}`,
      name: activePass.name || '',
      mobile: activePass.mobile || '',
      check_in: activePass.checkIn || activePass.scheduledAt || activePass.createdAt || ''
    })
    QRCode.toDataURL(qrPayload, {
      width: 140,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' }
    }).then(setActiveQrUrl).catch(() => {})
  }, [activePass?.id, activePass?.badgeId])

  // ── IF NOT LOGGED IN: REDIRECT TO DEDICATED VISITOR LOGIN ──
  if (!session) {
    return <Navigate to="/visitor/login" replace />
  }

  // ── LOGGED IN: VISITOR SELF DASHBOARD ──
  const upcomingMeetings = appointments.filter(a => a.status?.toLowerCase() !== 'cancelled')

  return (
    <div className="self-kiosk-page animate-in" style={{ maxWidth: 860, margin: '10px auto', padding: '0 14px' }}>
      
      {/* ── VISITOR TOP NAVBAR (Compact Sleek Header) ── */}
      <div className="visitor-portal-nav" style={{
        background: '#ffffff',
        borderRadius: 10,
        padding: '10px 14px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 10,
        marginBottom: 12
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img
            src={appAssetUrl('fujifilm-logo.png')}
            alt="FUJIFILM"
            style={{ height: 24, width: 'auto', objectFit: 'contain' }}
          />

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#0f172a' }}>
                {session.name || 'Registered Visitor'}
              </h3>
              <span style={{
                background: '#ecfdf5', color: '#047857',
                fontSize: '0.68rem', fontWeight: 700, padding: '1px 6px', borderRadius: 999
              }}>
                Verified Pass
              </span>
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 1 }}>
              <span>+91 {session.mobile}</span>
              {session.email && <span> · {session.email}</span>}
              {session.company && <span> · {session.company}</span>}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={fetchVisitorData}
            title="Refresh Passes"
            style={{ padding: '5px 8px', fontSize: '0.75rem' }}
          >
            <RefreshCw size={12} className={loadingData ? 'animate-spin' : ''} />
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={handleLogout}
            style={{ color: '#ef4444', padding: '5px 8px', fontSize: '0.75rem' }}
            title="Sign Out"
          >
            <LogOut size={12} /> Exit
          </button>
        </div>
      </div>

      {/* ── NAVIGATION TABS (Compact) ── */}
      <div style={{
        display: 'flex',
        gap: 6,
        marginBottom: 14,
        borderBottom: '2px solid #e2e8f0',
        paddingBottom: 2,
        overflowX: 'auto'
      }}>
        <button
          type="button"
          onClick={() => setActiveTab('upcoming')}
          style={{
            padding: '7px 12px',
            border: 'none',
            background: 'none',
            fontSize: '0.82rem',
            fontWeight: 700,
            cursor: 'pointer',
            borderBottom: activeTab === 'upcoming' ? '3px solid #2563eb' : '3px solid transparent',
            color: activeTab === 'upcoming' ? '#2563eb' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <Calendar size={15} />
          <span>Upcoming Meetings</span>
          {upcomingMeetings.length > 0 && (
            <span style={{
              background: '#2563eb', color: '#fff',
              fontSize: '0.7rem', fontWeight: 800, padding: '1px 6px', borderRadius: 999
            }}>
              {upcomingMeetings.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('passes')}
          style={{
            padding: '10px 16px',
            border: 'none',
            background: 'none',
            fontSize: '0.875rem',
            fontWeight: 700,
            cursor: 'pointer',
            borderBottom: activeTab === 'passes' ? '3px solid #2563eb' : '3px solid transparent',
            color: activeTab === 'passes' ? '#2563eb' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <QrCode size={15} />
          <span>My Digital Gate Pass</span>
        </button>

        <button
          type="button"
          onClick={() => setShowBookModal(true)}
          style={{
            padding: '10px 16px',
            border: 'none',
            background: 'none',
            fontSize: '0.875rem',
            fontWeight: 700,
            cursor: 'pointer',
            borderBottom: showBookModal ? '3px solid #2563eb' : '3px solid transparent',
            color: showBookModal ? '#2563eb' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <Plus size={15} />
          <span>Schedule Meeting</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          style={{
            padding: '10px 16px',
            border: 'none',
            background: 'none',
            fontSize: '0.875rem',
            fontWeight: 700,
            cursor: 'pointer',
            borderBottom: activeTab === 'history' ? '3px solid #2563eb' : '3px solid transparent',
            color: activeTab === 'history' ? '#2563eb' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <History size={15} />
          <span>Visit History ({visitorHistory.length})</span>
        </button>
      </div>

      {/* ══════════════════════════════════════════════════════════ */}
      {/* ── TAB 1: UPCOMING MEETINGS & APPROVAL STATUS ── */}
      {/* ══════════════════════════════════════════════════════════ */}
      {activeTab === 'upcoming' && (
        <div>
          {upcomingMeetings.length === 0 ? (
            <div style={{
              background: '#ffffff',
              borderRadius: 12,
              padding: '48px 24px',
              textAlign: 'center',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 12px rgba(0,0,0,0.03)'
            }}>
              <Calendar size={42} color="#94a3b8" style={{ margin: '0 auto 12px' }} />
              <h3 style={{ margin: '0 0 6px', color: '#0f172a', fontWeight: 800 }}>No Upcoming Meetings Scheduled</h3>
              <p style={{ margin: '0 0 20px', color: '#64748b', fontSize: '0.85rem' }}>
                You don't have any scheduled appointments. Book a new meeting below to request entry.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setActiveTab('book')}
              >
                <Plus size={14} /> Schedule Meeting Now
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {upcomingMeetings.map(meeting => {
                const st = meeting.status?.toLowerCase() || 'pending'
                const isApproved = st === 'approved' || st === 'done' || st === 'arrived'
                const isPending = st === 'pending'
                const isRejected = st === 'rejected' || st === 'declined'

                const qrImage = appQrCodes[meeting.id]

                return (
                  <div
                    key={meeting.id}
                    style={{
                      background: '#ffffff',
                      borderRadius: 14,
                      border: isApproved ? '2px solid #10b981' : isPending ? '2px solid #f59e0b' : '2px solid #ef4444',
                      boxShadow: '0 6px 18px rgba(0,0,0,0.05)',
                      padding: '20px 24px',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 20,
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    {/* Left: Meeting & Host Details */}
                    <div style={{ flex: '1 1 320px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                        {isApproved && (
                          <span style={{
                            background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0',
                            fontSize: '0.72rem', fontWeight: 800, padding: '3px 10px', borderRadius: 999
                          }}>
                            ✓ Host Approved (Gate Pass Active)
                          </span>
                        )}
                        {isPending && (
                          <span style={{
                            background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a',
                            fontSize: '0.72rem', fontWeight: 800, padding: '3px 10px', borderRadius: 999
                          }}>
                            ⏳ Pending Host Approval
                          </span>
                        )}
                        {isRejected && (
                          <span style={{
                            background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca',
                            fontSize: '0.72rem', fontWeight: 800, padding: '3px 10px', borderRadius: 999
                          }}>
                            ✕ Visit Declined by Host
                          </span>
                        )}
                      </div>

                      <h4 style={{ margin: '0 0 6px', fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
                        Meeting with {meeting.employeeName || 'Staff Member'}
                      </h4>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.85rem', color: '#475569' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Clock size={14} color="#2563eb" />
                          <strong>Scheduled:</strong> {new Date(meeting.scheduledAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Building2 size={14} color="#64748b" />
                          <span><strong>Purpose:</strong> {meeting.purpose || 'Business Meeting'}</span>
                        </div>

                        {meeting.notes && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#64748b' }}>
                            <MapPin size={14} color="#64748b" />
                            <span>Location: {meeting.notes}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right: Scannable Pass QR Code */}
                    <div style={{
                      textAlign: 'center',
                      background: '#f8fafc',
                      padding: 14,
                      borderRadius: 12,
                      border: '1px dashed #cbd5e1'
                    }}>
                      {qrImage ? (
                        <>
                          <img src={qrImage} alt="Pass QR" width={110} height={110} style={{ borderRadius: 6 }} />
                          <span style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#0f172a', marginTop: 4, fontFamily: 'monospace' }}>
                            PASS #{meeting.id}
                          </span>
                          <span style={{ fontSize: '0.65rem', color: '#64748b' }}>
                            Scan at Security Gate
                          </span>
                        </>
                      ) : (
                        <div style={{ width: 110, height: 110, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <QrCode size={40} color="#94a3b8" />
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* ── TAB 2: MY DIGITAL GATE PASS ── */}
      {/* ══════════════════════════════════════════════════════════ */}
      {activeTab === 'passes' && (
        <div style={{ maxWidth: 360, margin: '0 auto', textAlign: 'center' }}>
          {activePass ? (
            <div>
              {/* ── REALISTIC CORPORATE ID CARD / GATE PASS ── */}
              <div
                id="printable-gate-pass"
                style={{
                  width: '100%',
                  background: '#ffffff',
                  borderRadius: 18,
                  border: '1px solid #cbd5e1',
                  boxShadow: '0 20px 35px -8px rgba(0,0,0,0.18), 0 0 0 1px rgba(0,0,0,0.02)',
                  overflow: 'hidden',
                  position: 'relative',
                  margin: '0 auto',
                  textAlign: 'center'
                }}
              >
                {/* Lanyard Punch Hole Slot */}
                <div style={{
                  width: 48,
                  height: 8,
                  background: '#e2e8f0',
                  borderRadius: 999,
                  margin: '12px auto 8px',
                  boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.25)',
                  border: '1px solid #cbd5e1'
                }} />

                {/* Top Header Strip with Fujifilm logo and Company Name */}
                <div style={{
                  background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
                  color: '#ffffff',
                  padding: '12px 16px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderBottom: '2px solid #2563eb'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left' }}>
                    <div style={{ background: '#ffffff', borderRadius: 6, padding: '4px 8px', display: 'flex', alignItems: 'center' }}>
                      <img
                        src={appAssetUrl('fujifilm-logo.png')}
                        alt="FUJIFILM"
                        style={{
                          height: 18,
                          width: 'auto',
                          objectFit: 'contain'
                        }}
                      />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#f8fafc', letterSpacing: '0.02em', lineHeight: 1.2 }}>
                        {companyName || 'Visitor Management System'}
                      </div>
                      <div style={{ fontSize: '0.64rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        Official Security Gate Pass
                      </div>
                    </div>
                  </div>
                  <span style={{
                    background: ((activePass.status || '').toLowerCase() === 'out' || !!activePass.checkOut) ? '#dc2626' : (((activePass.status || '').toLowerCase() === 'in' || (activePass.status || '').toLowerCase() === 'done' || !!activePass.checkIn) ? '#059669' : '#2563eb'),
                    color: '#ffffff',
                    fontSize: '0.65rem',
                    fontWeight: 800,
                    padding: '3px 8px',
                    borderRadius: 999,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.2)'
                  }}>
                    {((activePass.status || '').toLowerCase() === 'out' || !!activePass.checkOut) ? 'CHECKED OUT' : (((activePass.status || '').toLowerCase() === 'in' || (activePass.status || '').toLowerCase() === 'done' || !!activePass.checkIn) ? 'CHECKED IN' : 'VISITOR')}
                  </span>
                </div>

                {/* Portrait Photo Frame (Passport Size) */}
                <div style={{ padding: '16px 20px 8px', position: 'relative' }}>

                  {/* Security Rubber Stamp Mark */}
                  {((activePass.status || '').toLowerCase() === 'out' || !!activePass.checkOut) ? (
                    <div style={{
                      position: 'absolute',
                      top: '52%',
                      left: '50%',
                      transform: 'translate(-50%, -50%) rotate(-12deg)',
                      border: '3px double #dc2626',
                      borderRadius: 8,
                      padding: '6px 14px',
                      color: '#dc2626',
                      fontWeight: 900,
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      fontSize: '0.82rem',
                      backgroundColor: 'rgba(254, 242, 242, 0.94)',
                      boxShadow: '0 4px 12px rgba(220, 38, 38, 0.25)',
                      zIndex: 10,
                      pointerEvents: 'none',
                      textAlign: 'center',
                      lineHeight: 1.25,
                      whiteSpace: 'nowrap'
                    }}>
                      <div>★ EXIT LOGGED ★</div>
                      <div style={{ fontSize: '0.65rem', fontWeight: 800, letterSpacing: '0.08em', marginTop: 2 }}>
                        CHECKED OUT {activePass.checkOut ? `• ${fmtDateTime(activePass.checkOut)}` : ''}
                      </div>
                      <div style={{ fontSize: '0.55rem', fontWeight: 700, color: '#991b1b', letterSpacing: '0.04em' }}>
                        VISIT COMPLETED
                      </div>
                    </div>
                  ) : (((activePass.status || '').toLowerCase() === 'in' || (activePass.status || '').toLowerCase() === 'done' || !!activePass.checkIn) && !((activePass.status || '').toLowerCase() === 'out' || !!activePass.checkOut)) ? (
                    <div style={{
                      position: 'absolute',
                      top: '52%',
                      left: '50%',
                      transform: 'translate(-50%, -50%) rotate(-10deg)',
                      border: '3px double #059669',
                      borderRadius: 8,
                      padding: '6px 14px',
                      color: '#059669',
                      fontWeight: 900,
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      fontSize: '0.82rem',
                      backgroundColor: 'rgba(240, 253, 244, 0.94)',
                      boxShadow: '0 4px 12px rgba(5, 150, 105, 0.25)',
                      zIndex: 10,
                      pointerEvents: 'none',
                      textAlign: 'center',
                      lineHeight: 1.25,
                      whiteSpace: 'nowrap'
                    }}>
                      <div>★ ENTRY VERIFIED ★</div>
                      <div style={{ fontSize: '0.65rem', fontWeight: 800, letterSpacing: '0.08em', marginTop: 2 }}>
                        CHECKED IN {activePass.checkIn ? `• ${fmtDateTime(activePass.checkIn)}` : ''}
                      </div>
                      <div style={{ fontSize: '0.55rem', fontWeight: 700, color: '#047857', letterSpacing: '0.04em' }}>
                        INSIDE PREMISE
                      </div>
                    </div>
                  ) : null}

                  <div style={{ display: 'inline-block', position: 'relative' }}>
                    {(activePass.photoBase64 || activePass.photoUrl || (activePass.mobile && localStorage.getItem(`vms_visitor_photo_${activePass.mobile}`)) || (session?.mobile && localStorage.getItem(`vms_visitor_photo_${session.mobile}`)) || (mobile && localStorage.getItem(`vms_visitor_photo_${mobile.trim()}`))) ? (
                      <img
                        src={activePass.photoBase64 || activePass.photoUrl || (activePass.mobile && localStorage.getItem(`vms_visitor_photo_${activePass.mobile}`)) || (session?.mobile && localStorage.getItem(`vms_visitor_photo_${session.mobile}`)) || (mobile && localStorage.getItem(`vms_visitor_photo_${mobile.trim()}`))}
                        alt={activePass.name}
                        style={{
                          width: 110,
                          height: 135,
                          objectFit: 'cover',
                          borderRadius: 10,
                          border: '3px solid #ffffff',
                          boxShadow: '0 6px 16px rgba(0,0,0,0.18), 0 0 0 1px #cbd5e1',
                          background: '#f1f5f9',
                          display: 'block'
                        }}
                      />
                    ) : (
                      <img
                        src={appAssetUrl('visitor-avatar.png')}
                        alt="Visitor Avatar"
                        style={{
                          width: 110,
                          height: 135,
                          objectFit: 'contain',
                          borderRadius: 10,
                          border: '3px solid #ffffff',
                          boxShadow: '0 6px 16px rgba(0,0,0,0.18), 0 0 0 1px #cbd5e1',
                          background: '#f8fafc',
                          display: 'block',
                          padding: 8
                        }}
                      />
                    )}
                    
                    {/* Verified Identity Badge Tag */}
                    <div style={{
                      position: 'absolute',
                      bottom: -6,
                      left: '50%',
                      transform: 'translateX(-50%)',
                      background: '#059669',
                      color: '#ffffff',
                      fontSize: '0.62rem',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: 999,
                      whiteSpace: 'nowrap',
                      boxShadow: '0 2px 6px rgba(5,150,105,0.4)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 3
                    }}>
                      <CheckCircle2 size={10} /> Verified Entry
                    </div>
                  </div>
                </div>

                {/* Visitor Name & Identity Block */}
                <div style={{ padding: '8px 20px 10px' }}>
                  <h2 style={{
                    fontSize: '1.25rem',
                    fontWeight: 800,
                    color: '#0f172a',
                    margin: '0 0 2px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.02em'
                  }}>
                    {activePass.name || session?.name || 'Visitor'}
                  </h2>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                    <Building2 size={13} />
                    {activePass.company || session?.company || 'Visitor / Guest'}
                  </div>
                  <div style={{ marginTop: 6 }}>
                    <span style={{
                      display: 'inline-block',
                      background: '#eff6ff',
                      color: '#1d4ed8',
                      fontFamily: 'monospace',
                      fontWeight: 800,
                      fontSize: '0.82rem',
                      padding: '3px 12px',
                      borderRadius: 6,
                      border: '1px solid #bfdbfe',
                      letterSpacing: '0.04em'
                    }}>
                      {activePass.badgeId || activePass.badge_id || `#VMS-${activePass.id}`}
                    </span>
                  </div>
                </div>

                {/* Detailed Card Table */}
                <div style={{ padding: '4px 20px 12px', textAlign: 'left' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <tbody>
                      {(activePass.mobile || session?.mobile) && (
                        <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600, width: 100 }}>Mobile No:</td>
                          <td style={{ padding: '5px 0', color: '#1e293b', fontWeight: 700, textAlign: 'right' }}>
                            +91 {activePass.mobile || session?.mobile}
                          </td>
                        </tr>
                      )}
                      <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600, width: 100 }}>
                          {activePass.checkIn ? 'Check-In Time:' : 'Scheduled Time:'}
                        </td>
                        <td style={{ padding: '5px 0', color: '#059669', fontWeight: 800, textAlign: 'right' }}>
                          <Clock size={11} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
                          {fmtDateTime(activePass.checkIn || activePass.scheduledAt || activePass.createdAt)}
                        </td>
                      </tr>
                      <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Host / Staff:</td>
                        <td style={{ padding: '5px 0', color: '#0f172a', fontWeight: 700, textAlign: 'right' }}>
                          {activePass.employeeName || activePass.employee_name || 'Staff Member'}
                        </td>
                      </tr>
                      <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Purpose:</td>
                        <td style={{ padding: '5px 0', color: '#1e293b', fontWeight: 600, textAlign: 'right' }}>
                          {activePass.purpose || 'Business Meeting'}
                        </td>
                      </tr>
                      {(activePass.totalCount > 1 || activePass.additionalNames) && (
                        <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '5px 0', color: '#64748b', fontWeight: 600 }}>Group Size:</td>
                          <td style={{ padding: '5px 0', color: '#1e293b', fontWeight: 600, textAlign: 'right' }}>
                            {activePass.totalCount || 1} Visitors
                            {activePass.additionalNames && (
                              <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 2 }}>
                                {activePass.additionalNames}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* QR Code Section */}
                {(activeQrUrl || qrPasses[activePass.id] || appQrCodes[activePass.id]) && (
                  <div style={{ padding: '6px 20px 14px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <img
                      src={activeQrUrl || qrPasses[activePass.id] || appQrCodes[activePass.id]}
                      alt="QR Code"
                      style={{ width: 110, height: 110, display: 'block', margin: '0 auto', border: '1px solid #e2e8f0', borderRadius: 8, padding: 4, background: '#ffffff' }}
                    />
                    <div style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 4 }}>
                      Scan at Security Gate to Verify &amp; Exit
                    </div>
                  </div>
                )}

                {/* Holographic / Security Strip Line */}
                <div style={{
                  height: 4,
                  background: 'linear-gradient(90deg, #2563eb, #10b981, #f59e0b, #6366f1, #ec4899)'
                }} />

                {/* Footer Disclaimer Bar */}
                <div style={{
                  background: '#f8fafc',
                  padding: '10px 14px',
                  fontSize: '0.7rem',
                  color: '#475569',
                  fontWeight: 600,
                  borderTop: '1px solid #e2e8f0'
                }}>
                  Authorized Official Visitor Pass &bull; Return badge upon exit
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  onClick={() => window.print()}
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: '#059669', borderColor: '#059669' }}
                >
                  <Printer size={15} /> Print Official Gate Pass
                </button>
              </div>
            </div>
          ) : (
            <div style={{
              background: '#ffffff', borderRadius: 14, padding: '48px 24px',
              textAlign: 'center', border: '1px solid #e2e8f0', boxShadow: '0 4px 12px rgba(0,0,0,0.03)'
            }}>
              <QrCode size={48} color="#94a3b8" style={{ margin: '0 auto 14px' }} />
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: '0 0 6px' }}>
                No Active Gate Pass
              </h3>
              <p style={{ color: '#64748b', fontSize: '0.85rem', maxWidth: 320, margin: '0 auto 20px' }}>
                You don't have an active pass right now. Schedule a meeting or check in at the reception desk to get your digital gate pass.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowBookModal(true)}
              >
                <Plus size={14} /> Schedule Meeting
              </button>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════ */}
      {/* ── TAB 3: SCHEDULE NEW MEETING ── */}
      {/* ══════════════════════════════════════════════════════════ */}
      {/* ── UNIFIED NEW APPOINTMENT MODAL ── */}
      <NewAppointmentModal
        isOpen={showBookModal || activeTab === 'book'}
        onClose={() => {
          setShowBookModal(false)
          if (activeTab === 'book') setActiveTab('upcoming')
        }}
        initialData={{
          mobile: session?.mobile || '',
          visitorName: session?.name || bookForm.name || '',
          email: session?.email || bookForm.email || '',
          company: session?.company || bookForm.company || ''
        }}
        title="Schedule Visit / Request Meeting"
        onSuccess={() => {
          setShowBookModal(false)
          setActiveTab('upcoming')
          fetchVisitorData()
        }}
      />

      {/* ══════════════════════════════════════════════════════════ */}
      {/* ── TAB 4: VISIT HISTORY ── */}
      {/* ══════════════════════════════════════════════════════════ */}
      {activeTab === 'history' && (
        <div style={{
          background: '#ffffff',
          borderRadius: 14,
          padding: '20px 24px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 4px 14px rgba(0,0,0,0.03)'
        }}>
          <h3 style={{ margin: '0 0 16px', fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
            Previous Visits Timeline
          </h3>

          {visitorHistory.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No past visits recorded.</p>
          ) : (
            <div className="table-responsive">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Badge ID</th>
                    <th>Host Person</th>
                    <th>Purpose</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visitorHistory.map(v => (
                    <tr key={v.id}>
                      <td className="font-mono font-bold">{v.badgeId || `VMS-${v.id}`}</td>
                      <td>{v.employeeName || 'Staff Member'}</td>
                      <td>{v.purpose || 'Visit'}</td>
                      <td>{v.checkIn ? new Date(v.checkIn).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '—'}</td>
                      <td>{v.checkOut ? new Date(v.checkOut).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '—'}</td>
                      <td>
                        <span style={{
                          background: v.status === 'in' ? '#ecfdf5' : '#f1f5f9',
                          color: v.status === 'in' ? '#047857' : '#64748b',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: 6
                        }}>
                          {v.status === 'in' ? 'Inside' : 'Completed'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

    </div>
  )
}
