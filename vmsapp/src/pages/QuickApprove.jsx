import { useState, useEffect } from 'react'
import { Link, useSearchParams, useParams } from 'react-router-dom'
import {
  CheckCircle2, XCircle, AlertCircle, Building2, User, Phone,
  Calendar, Clock, ShieldCheck, ArrowRight, Loader2, Check, X
} from 'lucide-react'
import { appointmentsApi } from '../api/client'
import VisitorCategoryBadge from '../components/VisitorCategoryBadge'
import { useBranding } from '../utils/branding'
import { appAssetUrl } from '../utils/appPath'

export default function QuickApprove() {
  const [searchParams] = useSearchParams()
  const { code } = useParams()
  const queryId = searchParams.get('id')
  const [resolvedId, setResolvedId] = useState(queryId || null)
  const { companyName, companyLogo } = useBranding()

  const [loading, setLoading] = useState(true)
  const [submittingAction, setSubmittingAction] = useState(false)
  const [appointment, setAppointment] = useState(null)
  const [passCode, setPassCode] = useState('')
  const [actionDone, setActionDone] = useState(null) // 'approved' | 'rejected' | null
  const [message, setMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    // Support encrypted /qa/:code, masked /approval-review (via sessionStorage)
    let activeCode = code
    if (activeCode) {
      try { sessionStorage.setItem('vms_active_qa_code', activeCode) } catch {}
    } else if (!queryId) {
      try { activeCode = sessionStorage.getItem('vms_active_qa_code') } catch {}
    }

    if (!activeCode) {
      setLoading(false)
      setErrorMessage('Invalid request: Only encrypted host approval links are allowed.')
      return
    }

    window.history.replaceState({}, '', '/approval-review')
    loadEncryptedAppointment(activeCode)
  }, [code])

  const loadEncryptedAppointment = async (encCode) => {
    setLoading(true)
    setErrorMessage('')
    try {
      const res = await appointmentsApi.resolveQuickApprove(encCode)
      const data = res.data
      const apt = data?.appointment
      if (!apt) {
        setErrorMessage('Visit request was not found or link is invalid.')
        return
      }
      setResolvedId(String(data.id || apt.id))
      setPassCode(data.passCode || '')
      setAppointment(apt)
      const st = (apt.status || '').toLowerCase()
      if (st === 'approved') {
        setActionDone('approved')
        setMessage('This visit request is already Approved and Active.')
      } else if (st === 'rejected') {
        setActionDone('rejected')
        setMessage('This visit request was previously declined.')
      }
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Invalid or expired approval link.')
    } finally {
      setLoading(false)
    }
  }

  const loadAppointment = async (targetId) => {
    setLoading(true)
    setErrorMessage('')
    try {
      let apt = null
      try {
        const res = await appointmentsApi.getById(targetId)
        apt = res.data
      } catch {
        // Fallback: search in all appointments
        const allRes = await appointmentsApi.getAll()
        const list = allRes.data || []
        apt = list.find(a => String(a.id) === String(targetId))
      }

      if (!apt) {
        setErrorMessage(`Visit request #${targetId} was not found. It may have been removed or already expired.`)
        return
      }

      setAppointment(apt)

      const st = (apt.status || '').toLowerCase()
      if (st === 'approved') {
        setActionDone('approved')
        setMessage('This visit request is already Approved and Active.')
      } else if (st === 'rejected') {
        setActionDone('rejected')
        setMessage('This visit request was previously declined.')
      }
    } catch (err) {
      console.error('Failed to load appointment:', err)
      setErrorMessage(err.response?.data?.message || 'Could not load appointment details. Please check your connection or open Employee Portal.')
    } finally {
      setLoading(false)
    }
  }

  // ── HUMAN CLICK REQUIRED: APPROVE ──
  const handleApprove = async () => {
    const targetId = resolvedId || appointment?.id
    if (!targetId || submittingAction) return
    setSubmittingAction(true)
    try {
      await appointmentsApi.approve(targetId)
      setActionDone('approved')
      setMessage('Visit request approved successfully! Gate Pass is now active and emailed to the visitor.')
      // Refresh local record
      try {
        const res = await appointmentsApi.getById(targetId)
        if (res.data) setAppointment(res.data)
      } catch {}
    } catch (err) {
      console.error('Approve failed:', err)
      alert(err.response?.data?.message || 'Failed to approve request. Please try again.')
    } finally {
      setSubmittingAction(false)
    }
  }

  // ── HUMAN CLICK REQUIRED: DECLINE ──
  const handleReject = async () => {
    const targetId = resolvedId || appointment?.id
    if (!targetId || submittingAction) return
    if (!window.confirm('Are you sure you want to decline this visit request?')) return
    setSubmittingAction(true)
    try {
      await appointmentsApi.reject(targetId)
      setActionDone('rejected')
      setMessage('Visit request has been declined.')
      try {
        const res = await appointmentsApi.getById(targetId)
        if (res.data) setAppointment(res.data)
      } catch {}
    } catch (err) {
      console.error('Reject failed:', err)
      alert(err.response?.data?.message || 'Failed to decline request. Please try again.')
    } finally {
      setSubmittingAction(false)
    }
  }

  const formatDateTime = (dt) => {
    if (!dt) return '—'
    try {
      return new Date(dt).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    } catch {
      return dt
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #f0fdf4 0%, #f8fafc 50%, #eff6ff 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px 16px'
    }}>
      <div style={{
        maxWidth: 540,
        width: '100%',
        background: '#ffffff',
        borderRadius: 16,
        border: '1.5px solid #e2e8f0',
        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04)',
        padding: '30px 24px',
        textAlign: 'center',
        boxSizing: 'border-box'
      }}>
        {/* Brand Header */}
        <div style={{ marginBottom: 20 }}>
          <img
            src={companyLogo}
            alt={companyName}
            style={{ height: 38, width: 'auto', maxWidth: 200, objectFit: 'contain', margin: '0 auto 10px', display: 'block' }}
            onError={e => { e.currentTarget.src = appAssetUrl('fujifilm-logo.png') }}
          />
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>
            {companyName}
          </h2>
          <p style={{ fontSize: '0.82rem', color: '#64748b', margin: 0 }}>
            Host Employee Visit Authorization
          </p>
        </div>

        {/* 1. Loading State */}
        {loading && (
          <div style={{ padding: '36px 10px' }}>
            <Loader2 size={38} className="animate-spin" color="#2563eb" style={{ margin: '0 auto 14px' }} />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1e293b', margin: '0 0 6px' }}>
              Loading Visit Details...
            </h3>
            <p style={{ fontSize: '0.82rem', color: '#64748b', margin: 0 }}>
              Retrieving visitor information for authorization...
            </p>
          </div>
        )}

        {/* 2. Error State */}
        {!loading && errorMessage && (
          <div>
            <div style={{
              width: 58,
              height: 58,
              borderRadius: '50%',
              background: '#fee2e2',
              color: '#dc2626',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14
            }}>
              <AlertCircle size={32} />
            </div>

            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#991b1b', margin: '0 0 8px' }}>
              Notice
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#475569', lineHeight: 1.5, margin: '0 0 20px' }}>
              {errorMessage}
            </p>

            <Link
              to="/employee/portal"
              className="btn btn-secondary btn-full"
              style={{ textDecoration: 'none' }}
            >
              Open Employee Portal
            </Link>
          </div>
        )}

        {/* 3. Approved State */}
        {!loading && !errorMessage && actionDone === 'approved' && (
          <div>
            <div style={{
              width: 62,
              height: 62,
              borderRadius: '50%',
              background: '#dcfce7',
              color: '#15803d',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14
            }}>
              <CheckCircle2 size={36} />
            </div>

            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#15803d', margin: '0 0 8px' }}>
              Visit Request Approved!
            </h3>
            <p style={{ fontSize: '0.86rem', color: '#334155', lineHeight: 1.5, margin: '0 0 18px' }}>
              {message}
            </p>

            {appointment && (
              <div style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: '16px 18px',
                textAlign: 'left',
                fontSize: '0.82rem',
                marginBottom: 20
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, paddingBottom: 8, borderBottom: '1px solid #e2e8f0' }}>
                  <span style={{ fontWeight: 700, color: '#64748b' }}>Pass #{appointment.id}</span>
                  <span style={{
                    background: '#dcfce7',
                    color: '#15803d',
                    fontWeight: 800,
                    fontSize: '0.72rem',
                    padding: '2px 8px',
                    borderRadius: 999
                  }}>
                    ● APPROVED &amp; ACTIVE
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 6, color: '#1e293b' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span><strong>Visitor:</strong> {appointment.visitorName}</span>
                    <VisitorCategoryBadge category={appointment.visitorCategory} size="xs" />
                  </div>
                  <div><strong>Mobile:</strong> +91 {appointment.visitorMobile}</div>
                  {appointment.visitorCompany && <div><strong>Company:</strong> {appointment.visitorCompany}</div>}
                  <div><strong>Host:</strong> {appointment.employeeName || 'Staff Member'}</div>
                  <div><strong>Purpose:</strong> {appointment.purpose || 'Meeting'}</div>
                  <div><strong>Meeting Time:</strong> {formatDateTime(appointment.scheduledAt)}</div>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {appointment && passCode && (
                <Link
                  to={`/pass/${passCode}`}
                  className="btn btn-primary btn-full btn-lg"
                  style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontWeight: 700 }}
                >
                  <ShieldCheck size={16} /> View Active Gate Pass
                </Link>
              )}

              <Link
                to="/employee/portal"
                className="btn btn-outline btn-full"
                style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              >
                Open Employee Portal <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        )}

        {/* 4. Declined State */}
        {!loading && !errorMessage && actionDone === 'rejected' && (
          <div>
            <div style={{
              width: 62,
              height: 62,
              borderRadius: '50%',
              background: '#fee2e2',
              color: '#b91c1c',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14
            }}>
              <XCircle size={36} />
            </div>

            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#b91c1c', margin: '0 0 8px' }}>
              Visit Request Declined
            </h3>
            <p style={{ fontSize: '0.86rem', color: '#475569', lineHeight: 1.5, margin: '0 0 18px' }}>
              {message}
            </p>

            <Link
              to="/employee/portal"
              className="btn btn-secondary btn-full"
              style={{ textDecoration: 'none' }}
            >
              Open Employee Portal
            </Link>
          </div>
        )}

        {/* 5. PENDING STATE: HUMAN CONFIRMATION REQUIRED (PREVENTS EMAIL SCANNER AUTO-APPROVAL) */}
        {!loading && !errorMessage && !actionDone && appointment && (
          <div>
            <div style={{
              background: '#fefce8',
              border: '1.5px solid #fef08a',
              borderRadius: 12,
              padding: '14px 16px',
              marginBottom: 18,
              textAlign: 'left'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <span style={{
                  background: '#fef3c7',
                  color: '#b45309',
                  fontWeight: 800,
                  fontSize: '0.72rem',
                  padding: '2px 8px',
                  borderRadius: 999
                }}>
                  ● PENDING YOUR APPROVAL
                </span>
                <span style={{ fontSize: '0.78rem', color: '#854d0e', fontWeight: 700 }}>
                  Request #{appointment.id}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#713f12', lineHeight: 1.4 }}>
                Please review the visitor request below and tap <strong>Approve</strong> or <strong>Decline</strong>.
              </p>
            </div>

            {/* Visitor Details Card */}
            <div style={{
              background: '#f8fafc',
              border: '1.5px solid #e2e8f0',
              borderRadius: 12,
              padding: '18px 20px',
              textAlign: 'left',
              fontSize: '0.85rem',
              marginBottom: 22
            }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 8, color: '#1e293b' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <User size={15} color="#2563eb" style={{ flexShrink: 0 }} />
                  <span><strong>Visitor Name:</strong> {appointment.visitorName}</span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Phone size={15} color="#e60012" style={{ flexShrink: 0 }} />
                  <span><strong>Mobile:</strong> +91 {appointment.visitorMobile}</span>
                </div>

                {appointment.visitorCompany && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Building2 size={15} color="#71717a" style={{ flexShrink: 0 }} />
                    <span><strong>Company:</strong> {appointment.visitorCompany}</span>
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Calendar size={15} color="#059669" style={{ flexShrink: 0 }} />
                  <span><strong>Purpose:</strong> {appointment.purpose || 'Business Meeting'}</span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Clock size={15} color="#ea580c" style={{ flexShrink: 0 }} />
                  <span><strong>Meeting Time:</strong> {formatDateTime(appointment.scheduledAt)}</span>
                </div>
              </div>
            </div>

            {/* ACTION BUTTONS (EXPLICIT HUMAN CLICK REQUIRED) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                onClick={handleApprove}
                disabled={submittingAction}
                style={{
                  background: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 10,
                  padding: '13px 20px',
                  fontSize: '0.92rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  boxShadow: '0 4px 12px rgba(5,150,105,0.3)',
                  transition: 'all 0.15s ease'
                }}
              >
                {submittingAction ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Approving Visit...
                  </>
                ) : (
                  <>
                    <Check size={18} strokeWidth={2.5} /> Confirm &amp; Approve Visit
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleReject}
                disabled={submittingAction}
                style={{
                  background: 'rgba(239, 68, 68, 0.08)',
                  color: '#dc2626',
                  border: '1.5px solid #fecaca',
                  borderRadius: 10,
                  padding: '11px 20px',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  transition: 'all 0.15s ease'
                }}
              >
                <X size={16} strokeWidth={2.5} /> Decline Visit
              </button>
            </div>

            <p style={{ margin: '14px 0 0', fontSize: '0.75rem', color: '#94a3b8' }}>
              🛡️ Human verification active: Tapping approve immediately generates the visitor's QR Gate Pass.
            </p>
          </div>
        )}

        <div style={{ marginTop: 24, paddingTop: 14, borderTop: '1px solid #f1f5f9', fontSize: '0.75rem', color: '#94a3b8' }}>
          {companyName} &bull; Touchless Visitor Verification
        </div>
      </div>
    </div>
  )
}
